create or replace function private.record_customer_debt_payment(
 p_store_id uuid,p_sale_id uuid,p_amount numeric,
 p_payment_method text default 'cash',p_notes text default null
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,auth,private as $$
declare v_user uuid:=auth.uid(); v_sale public.sales%rowtype; v_paid numeric;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat mencatat pelunasan piutang.'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'Nominal pembayaran harus lebih dari nol.'; end if;
 if p_payment_method not in ('cash','qris','transfer') then raise exception 'Metode pembayaran tidak valid.'; end if;
 select * into v_sale from public.sales where id=p_sale_id and store_id=p_store_id for update;
 if not found or v_sale.status<>'completed' or v_sale.payment_method<>'credit' then raise exception 'Transaksi piutang tidak ditemukan atau tidak aktif.'; end if;
 select coalesce(sum(amount),0) into v_paid from public.debt_payments where sale_id=p_sale_id and store_id=p_store_id;
 if p_amount>v_sale.total-v_paid then raise exception 'Pembayaran melebihi sisa piutang.'; end if;
 insert into public.debt_payments(store_id,sale_id,amount,payment_method,notes)
 values(p_store_id,p_sale_id,p_amount,p_payment_method,nullif(trim(p_notes),''));
 v_paid:=v_paid+p_amount;
 update public.sales set paid_amount=v_paid where id=p_sale_id and store_id=p_store_id;
 if p_payment_method='cash' then
  insert into public.cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by)
  values(p_store_id,'in','debt_payment',p_amount,'Pelunasan piutang tunai '||v_sale.receipt_no,'sale',p_sale_id,v_user);
 end if;
 return jsonb_build_object('sale_id',p_sale_id,'paid_total',v_paid,'remaining',v_sale.total-v_paid,'payment_method',p_payment_method);
end; $$;

create or replace function private.record_supplier_debt_payment(
 p_store_id uuid,p_purchase_id uuid,p_amount numeric,
 p_payment_method text default 'cash',p_notes text default null
) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,auth,private as $$
declare v_user uuid:=auth.uid(); v_purchase public.purchases%rowtype; v_paid numeric;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat mencatat pembayaran utang pemasok.'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'Nominal pembayaran harus lebih dari nol.'; end if;
 if p_payment_method not in ('cash','qris','transfer') then raise exception 'Metode pembayaran tidak valid.'; end if;
 select * into v_purchase from public.purchases where id=p_purchase_id and store_id=p_store_id for update;
 if not found or v_purchase.status<>'received' then raise exception 'Pembelian tidak ditemukan atau tidak aktif.'; end if;
 select coalesce(sum(amount),0) into v_paid from public.supplier_payments where purchase_id=p_purchase_id and store_id=p_store_id;
 if p_amount>v_purchase.total-v_paid then raise exception 'Pembayaran melebihi sisa utang pemasok.'; end if;
 insert into public.supplier_payments(store_id,supplier_id,purchase_id,amount,payment_method,notes)
 values(p_store_id,v_purchase.supplier_id,p_purchase_id,p_amount,p_payment_method,nullif(trim(p_notes),''));
 v_paid:=v_paid+p_amount;
 update public.purchases set paid_amount=v_paid where id=p_purchase_id and store_id=p_store_id;
 if p_payment_method='cash' then
  insert into public.cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by)
  values(p_store_id,'out','supplier_payment',p_amount,'Pembayaran utang pemasok tunai','purchase',p_purchase_id,v_user);
 end if;
 return jsonb_build_object('purchase_id',p_purchase_id,'paid_total',v_paid,'remaining',v_purchase.total-v_paid,'payment_method',p_payment_method);
end; $$;

create or replace function public.record_customer_debt_payment(p_store_id uuid,p_sale_id uuid,p_amount numeric,p_payment_method text default 'cash',p_notes text default null)
returns jsonb language sql security invoker set search_path=pg_catalog,private as $$
 select private.record_customer_debt_payment(p_store_id,p_sale_id,p_amount,p_payment_method,p_notes); $$;
create or replace function public.record_supplier_debt_payment(p_store_id uuid,p_purchase_id uuid,p_amount numeric,p_payment_method text default 'cash',p_notes text default null)
returns jsonb language sql security invoker set search_path=pg_catalog,private as $$
 select private.record_supplier_debt_payment(p_store_id,p_purchase_id,p_amount,p_payment_method,p_notes); $$;
revoke all on function private.record_customer_debt_payment(uuid,uuid,numeric,text,text) from public,anon;
revoke all on function private.record_supplier_debt_payment(uuid,uuid,numeric,text,text) from public,anon;
grant execute on function private.record_customer_debt_payment(uuid,uuid,numeric,text,text) to authenticated;
grant execute on function private.record_supplier_debt_payment(uuid,uuid,numeric,text,text) to authenticated;
revoke all on function public.record_customer_debt_payment(uuid,uuid,numeric,text,text) from public,anon;
revoke all on function public.record_supplier_debt_payment(uuid,uuid,numeric,text,text) from public,anon;
grant execute on function public.record_customer_debt_payment(uuid,uuid,numeric,text,text) to authenticated;
grant execute on function public.record_supplier_debt_payment(uuid,uuid,numeric,text,text) to authenticated;
