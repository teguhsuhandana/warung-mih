-- Require every new physical cash movement to belong to the store's open drawer session.
-- Existing historical movements remain unchanged and unassigned.
create or replace function private.attach_open_cash_session()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $function$
declare
  v_open_session uuid;
begin
  select cs.id into v_open_session
  from public.cash_sessions cs
  where cs.store_id = new.store_id and cs.status = 'open'
  order by cs.opened_at desc limit 1;

  if v_open_session is null then
    raise exception 'SESI_KASIR_BELUM_DIBUKA: Buka sesi kasir sebelum mencatat transaksi yang memengaruhi uang tunai.';
  end if;

  if new.session_id is not null and new.session_id <> v_open_session then
    raise exception 'SESI_KASIR_TIDAK_VALID: Mutasi kas hanya boleh ditautkan ke sesi aktif toko ini.';
  end if;

  new.session_id := v_open_session;
  return new;
end;
$function$;

drop trigger if exists cash_movements_attach_open_session on public.cash_movements;
create trigger cash_movements_attach_open_session
before insert on public.cash_movements
for each row execute function private.attach_open_cash_session();

revoke all on function private.attach_open_cash_session() from public, anon, authenticated;
