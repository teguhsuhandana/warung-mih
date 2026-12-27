create unique index if not exists cash_sessions_one_open_per_store
on public.cash_sessions(store_id) where status='open';

create or replace function public.open_cash_session(p_store_id uuid,p_opening_cash numeric default 0)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $$
declare v_id uuid; v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat membuka sesi kasir.'; end if;
 if p_opening_cash is null or p_opening_cash<0 then raise exception 'Modal awal tidak boleh negatif.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_store_id::text,0));
 if exists(select 1 from public.cash_sessions where store_id=p_store_id and status='open') then raise exception 'Masih ada sesi kasir yang terbuka.'; end if;
 insert into public.cash_sessions(store_id,opened_by,opening_cash,status,opened_at)
 values(p_store_id,v_user,p_opening_cash,'open',now()) returning id into v_id;
 return jsonb_build_object('session_id',v_id,'opening_cash',p_opening_cash,'status','open');
end $$;

create or replace function public.close_cash_session(p_session_id uuid,p_counted_cash numeric)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $$
declare
 v_user uuid:=auth.uid(); v_s public.cash_sessions%rowtype;
 v_in numeric(14,2); v_out numeric(14,2); v_expected numeric(14,2); v_diff numeric(14,2);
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
 where store_id=v_s.store_id and created_at>=v_s.opened_at
 and category not in ('noncash_sale_qris','noncash_sale_transfer');
 v_expected:=v_s.opening_cash+v_in-v_out;
 v_diff:=p_counted_cash-v_expected;
 update public.cash_sessions set closed_by=v_user,closed_at=now(),expected_cash=v_expected,
 counted_cash=p_counted_cash,difference=v_diff,status='closed'
 where id=p_session_id;
 return jsonb_build_object('session_id',p_session_id,'expected_cash',v_expected,'counted_cash',p_counted_cash,'difference',v_diff,'status','closed');
end $$;

revoke all on function public.open_cash_session(uuid,numeric) from public,anon;
revoke all on function public.close_cash_session(uuid,numeric) from public,anon;
grant execute on function public.open_cash_session(uuid,numeric) to authenticated;
grant execute on function public.close_cash_session(uuid,numeric) to authenticated;