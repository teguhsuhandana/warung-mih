create or replace view public.cashier_open_session_status
with (security_barrier = true)
as
select id,store_id,status,opened_at
from public.cash_sessions
where status='open'
  and private.has_store_access(store_id,array['owner','cashier']::text[]);
revoke all on public.cashier_open_session_status from public,anon;
grant select on public.cashier_open_session_status to authenticated;
