-- Link every new cash movement to the currently open drawer session.
-- Historical rows remain unassigned: their correct session cannot be inferred safely.
create or replace function private.attach_open_cash_session()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
begin
  if new.session_id is null then
    select cs.id into new.session_id
    from public.cash_sessions cs
    where cs.store_id = new.store_id and cs.status = 'open'
    order by cs.opened_at desc limit 1;
  end if;
  return new;
end;
$function$;

drop trigger if exists cash_movements_attach_open_session on public.cash_movements;
create trigger cash_movements_attach_open_session
before insert on public.cash_movements
for each row execute function private.attach_open_cash_session();

create or replace function public.close_cash_session(p_session_id uuid, p_counted_cash numeric)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_user uuid := auth.uid();
  v_s public.cash_sessions%rowtype;
  v_in numeric(14,2);
  v_out numeric(14,2);
  v_expected numeric(14,2);
  v_diff numeric(14,2);
begin
  if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
  if p_counted_cash is null or p_counted_cash < 0 then raise exception 'Uang fisik tidak boleh negatif.'; end if;
  select * into v_s from public.cash_sessions where id = p_session_id for update;
  if not found then raise exception 'Sesi kasir tidak ditemukan.'; end if;
  if not private.has_store_access(v_s.store_id, array['owner']::text[]) then raise exception 'Hanya owner yang dapat menutup sesi kasir.'; end if;
  if v_s.status <> 'open' then raise exception 'Sesi kasir sudah ditutup.'; end if;
  select coalesce(sum(amount) filter (where direction='in'),0),
         coalesce(sum(amount) filter (where direction='out'),0)
    into v_in,v_out
  from public.cash_movements
  where store_id=v_s.store_id and session_id=v_s.id
    and category not in ('noncash_sale_qris','noncash_sale_transfer');
  v_expected:=v_s.opening_cash+v_in-v_out;
  v_diff:=p_counted_cash-v_expected;
  update public.cash_sessions
  set closed_by=v_user,closed_at=now(),expected_cash=v_expected,
      counted_cash=p_counted_cash,difference=v_diff,status='closed'
  where id=p_session_id;
  return jsonb_build_object('session_id',p_session_id,'expected_cash',v_expected,
    'counted_cash',p_counted_cash,'difference',v_diff,'status','closed');
end;
$function$;

revoke all on function private.attach_open_cash_session() from public, anon, authenticated;
