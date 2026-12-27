-- Keep test catalog and transactions in the database for auditability,
-- but mark them explicitly so operational screens and cash reconciliation can exclude them.
alter table public.products add column if not exists is_test_data boolean not null default false;
alter table public.sales add column if not exists is_test_data boolean not null default false;
alter table public.sale_returns add column if not exists is_test_data boolean not null default false;
alter table public.cash_movements add column if not exists is_test_data boolean not null default false;
alter table public.stock_movements add column if not exists is_test_data boolean not null default false;

update public.products set is_test_data = true
where code like 'UJI-%' and is_test_data is distinct from true;

update public.sales s set is_test_data = true
where exists (
  select 1 from public.sale_items si
  left join public.products p on p.id=si.product_id and p.store_id=si.store_id
  where si.sale_id=s.id and si.store_id=s.store_id
    and (coalesce(si.product_code,'') like 'UJI-%' or coalesce(p.is_test_data,false))
);

update public.sale_returns r set is_test_data = true
where exists (select 1 from public.sales s where s.id=r.sale_id and s.store_id=r.store_id and s.is_test_data);

update public.cash_movements cm set is_test_data = true
where
 (cm.reference_type in ('sale','sale_void') and exists (
  select 1 from public.sales s where s.id=cm.reference_id and s.store_id=cm.store_id and s.is_test_data
 ))
 or
 (cm.reference_type='sale_return' and exists (
  select 1 from public.sale_returns r where r.id=cm.reference_id and r.store_id=cm.store_id and r.is_test_data
 ));

update public.stock_movements sm set is_test_data = true
where exists (select 1 from public.products p where p.id=sm.product_id and p.store_id=sm.store_id and p.is_test_data);

create index if not exists products_store_operational_idx on public.products(store_id,name) where is_test_data=false;
create index if not exists sales_store_operational_sold_at_idx on public.sales(store_id,sold_at desc) where is_test_data=false;
create index if not exists cash_movements_session_operational_idx on public.cash_movements(store_id,session_id,created_at) where is_test_data=false;

create or replace function private.flag_test_product()
returns trigger language plpgsql set search_path=pg_catalog,public,private as $$
begin
 new.is_test_data := coalesce(new.is_test_data,false) or coalesce(new.code,'') like 'UJI-%';
 return new;
end; $$;
drop trigger if exists products_flag_test_data on public.products;
create trigger products_flag_test_data before insert or update of code,is_test_data on public.products
for each row execute function private.flag_test_product();

create or replace function private.flag_test_sale_item()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin
 if coalesce(new.product_code,'') like 'UJI-%' or exists (
  select 1 from public.products p where p.id=new.product_id and p.store_id=new.store_id and p.is_test_data
 ) then
  update public.sales set is_test_data=true where id=new.sale_id and store_id=new.store_id;
 end if;
 return new;
end; $$;
drop trigger if exists sale_items_flag_test_data on public.sale_items;
create trigger sale_items_flag_test_data after insert on public.sale_items
for each row execute function private.flag_test_sale_item();

create or replace function private.flag_test_sale_return()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin
 new.is_test_data := coalesce(new.is_test_data,false) or exists (
  select 1 from public.sales s where s.id=new.sale_id and s.store_id=new.store_id and s.is_test_data
 );
 return new;
end; $$;
drop trigger if exists sale_returns_flag_test_data on public.sale_returns;
create trigger sale_returns_flag_test_data before insert or update of sale_id,is_test_data on public.sale_returns
for each row execute function private.flag_test_sale_return();

create or replace function private.flag_test_cash_movement()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin
 if new.reference_type in ('sale','sale_void') then
  new.is_test_data := coalesce(new.is_test_data,false) or exists (
   select 1 from public.sales s where s.id=new.reference_id and s.store_id=new.store_id and s.is_test_data
  );
 elsif new.reference_type='sale_return' then
  new.is_test_data := coalesce(new.is_test_data,false) or exists (
   select 1 from public.sale_returns r where r.id=new.reference_id and r.store_id=new.store_id and r.is_test_data
  );
 end if;
 return new;
end; $$;
drop trigger if exists cash_movements_flag_test_data on public.cash_movements;
create trigger cash_movements_flag_test_data before insert on public.cash_movements
for each row execute function private.flag_test_cash_movement();

create or replace function private.flag_test_stock_movement()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin
 new.is_test_data := coalesce(new.is_test_data,false) or exists (
  select 1 from public.products p where p.id=new.product_id and p.store_id=new.store_id and p.is_test_data
 );
 return new;
end; $$;
drop trigger if exists stock_movements_flag_test_data on public.stock_movements;
create trigger stock_movements_flag_test_data before insert on public.stock_movements
for each row execute function private.flag_test_stock_movement();

-- Cap cumulative refunds at net payment received after change was returned.
create or replace function private.validate_sale_return_refund_cap()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare
 v_sale public.sales%rowtype;
 v_other_refunds numeric(14,2);
 v_net_received numeric(14,2);
begin
 select * into v_sale from public.sales where id=new.sale_id and store_id=new.store_id for update;
 if not found then raise exception 'Transaksi penjualan tidak ditemukan.'; end if;
 select coalesce(sum(refund_amount),0) into v_other_refunds
 from public.sale_returns where sale_id=new.sale_id and store_id=new.store_id and id is distinct from new.id;
 v_net_received := greatest(0,coalesce(v_sale.paid_amount,0)-coalesce(v_sale.change_amount,0));
 if coalesce(new.refund_amount,0)<0 or coalesce(new.refund_amount,0)+v_other_refunds>v_net_received then
  raise exception 'Total pengembalian melebihi pembayaran bersih yang benar-benar diterima.';
 end if;
 return new;
end; $$;
drop trigger if exists sale_returns_validate_refund_cap on public.sale_returns;
create trigger sale_returns_validate_refund_cap before insert or update of refund_amount,sale_id on public.sale_returns
for each row execute function private.validate_sale_return_refund_cap();

-- Only validated RPCs may write these transaction ledgers.
drop policy if exists "staff insert sales" on public.sales;
drop policy if exists "staff insert sale items" on public.sale_items;
drop policy if exists "staff insert returns" on public.sale_returns;
drop policy if exists "staff insert return items" on public.sale_return_items;
drop policy if exists "staff insert debt payments" on public.debt_payments;

create or replace function public.close_cash_session(p_session_id uuid,p_counted_cash numeric)
returns jsonb language plpgsql set search_path=pg_catalog,public,auth,private as $$
declare
 v_user uuid:=auth.uid();
 v_s public.cash_sessions%rowtype;
 v_in numeric(14,2);
 v_out numeric(14,2);
 v_expected numeric(14,2);
 v_diff numeric(14,2);
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if p_counted_cash is null or p_counted_cash<0 then raise exception 'Uang fisik tidak boleh negatif.'; end if;
 select * into v_s from public.cash_sessions where id=p_session_id for update;
 if not found then raise exception 'Sesi kasir tidak ditemukan.'; end if;
 if not private.has_store_access(v_s.store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat menutup sesi kasir.'; end if;
 if v_s.status<>'open' then raise exception 'Sesi kasir sudah ditutup.'; end if;
 select coalesce(sum(amount) filter(where direction='in'),0),
        coalesce(sum(amount) filter(where direction='out'),0)
 into v_in,v_out
 from public.cash_movements
 where store_id=v_s.store_id and session_id=v_s.id and is_test_data=false
   and category not in ('noncash_sale_qris','noncash_sale_transfer');
 v_expected:=v_s.opening_cash+v_in-v_out;
 v_diff:=p_counted_cash-v_expected;
 update public.cash_sessions set closed_by=v_user,closed_at=now(),expected_cash=v_expected,
  counted_cash=p_counted_cash,difference=v_diff,status='closed' where id=p_session_id;
 return jsonb_build_object('session_id',p_session_id,'expected_cash',v_expected,
  'counted_cash',p_counted_cash,'difference',v_diff,'status','closed');
end; $$;

revoke all on function private.flag_test_product() from public,anon,authenticated;
revoke all on function private.flag_test_sale_item() from public,anon,authenticated;
revoke all on function private.flag_test_sale_return() from public,anon,authenticated;
revoke all on function private.flag_test_cash_movement() from public,anon,authenticated;
revoke all on function private.flag_test_stock_movement() from public,anon,authenticated;
revoke all on function private.validate_sale_return_refund_cap() from public,anon,authenticated;
