alter function public.open_cash_session(uuid,numeric) security invoker;
alter function public.close_cash_session(uuid,numeric) security invoker;
revoke all on function public.open_cash_session(uuid,numeric) from public,anon;
revoke all on function public.close_cash_session(uuid,numeric) from public,anon;
grant execute on function public.open_cash_session(uuid,numeric) to authenticated;
grant execute on function public.close_cash_session(uuid,numeric) to authenticated;