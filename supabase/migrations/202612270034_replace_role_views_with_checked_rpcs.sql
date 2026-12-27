drop view if exists public.cashier_products;
drop view if exists public.cashier_open_session_status;

create or replace function private.get_cashier_products(p_store_id uuid)
returns table(id uuid,store_id uuid,code text,name text,unit text,category text,sell_price numeric,stock numeric,min_stock numeric,is_active boolean,is_test_data boolean)
language plpgsql security definer set search_path=pg_catalog,public,auth,private as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 if not private.has_store_access(p_store_id,array['owner','cashier']::text[]) then raise exception 'STORE_ACCESS_DENIED'; end if;
 return query select p.id,p.store_id,p.code,p.name,p.unit,p.category,p.sell_price,p.stock,p.min_stock,p.is_active,p.is_test_data
 from public.products p where p.store_id=p_store_id and p.is_test_data=false order by p.name;
end; $$;

create or replace function public.cashier_products(p_store_id uuid)
returns table(id uuid,store_id uuid,code text,name text,unit text,category text,sell_price numeric,stock numeric,min_stock numeric,is_active boolean,is_test_data boolean)
language sql security invoker set search_path=pg_catalog,private
as $$ select * from private.get_cashier_products(p_store_id); $$;

create or replace function private.get_cashier_open_session_status(p_store_id uuid)
returns table(id uuid,store_id uuid,status text,opened_at timestamptz)
language plpgsql security definer set search_path=pg_catalog,public,auth,private as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 if not private.has_store_access(p_store_id,array['owner','cashier']::text[]) then raise exception 'STORE_ACCESS_DENIED'; end if;
 return query select cs.id,cs.store_id,cs.status,cs.opened_at from public.cash_sessions cs
 where cs.store_id=p_store_id and cs.status='open' order by cs.opened_at desc limit 1;
end; $$;

create or replace function public.cashier_open_session_status(p_store_id uuid)
returns table(id uuid,store_id uuid,status text,opened_at timestamptz)
language sql security invoker set search_path=pg_catalog,private
as $$ select * from private.get_cashier_open_session_status(p_store_id); $$;

create or replace function private.get_owner_products(p_store_id uuid)
returns setof public.products
language plpgsql security definer set search_path=pg_catalog,public,auth,private as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'OWNER_REQUIRED'; end if;
 return query select p.* from public.products p where p.store_id=p_store_id and p.is_test_data=false order by p.name;
end; $$;

create or replace function public.owner_products(p_store_id uuid)
returns setof public.products
language sql security invoker set search_path=pg_catalog,private
as $$ select * from private.get_owner_products(p_store_id); $$;

create or replace function private.get_owner_cash_sessions(p_store_id uuid)
returns setof public.cash_sessions
language plpgsql security definer set search_path=pg_catalog,public,auth,private as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'OWNER_REQUIRED'; end if;
 return query select cs.* from public.cash_sessions cs where cs.store_id=p_store_id
 order by coalesce(cs.closed_at,cs.opened_at) desc;
end; $$;

create or replace function public.owner_cash_sessions(p_store_id uuid)
returns setof public.cash_sessions
language sql security invoker set search_path=pg_catalog,private
as $$ select * from private.get_owner_cash_sessions(p_store_id); $$;

grant usage on schema private to authenticated;
revoke all on function private.get_cashier_products(uuid) from public,anon,authenticated;
revoke all on function private.get_cashier_open_session_status(uuid) from public,anon,authenticated;
revoke all on function private.get_owner_products(uuid) from public,anon,authenticated;
revoke all on function private.get_owner_cash_sessions(uuid) from public,anon,authenticated;
grant execute on function private.get_cashier_products(uuid) to authenticated;
grant execute on function private.get_cashier_open_session_status(uuid) to authenticated;
grant execute on function private.get_owner_products(uuid) to authenticated;
grant execute on function private.get_owner_cash_sessions(uuid) to authenticated;
revoke all on function public.cashier_products(uuid) from public,anon;
revoke all on function public.cashier_open_session_status(uuid) from public,anon;
revoke all on function public.owner_products(uuid) from public,anon;
revoke all on function public.owner_cash_sessions(uuid) from public,anon;
grant execute on function public.cashier_products(uuid) to authenticated;
grant execute on function public.cashier_open_session_status(uuid) to authenticated;
grant execute on function public.owner_products(uuid) to authenticated;
grant execute on function public.owner_cash_sessions(uuid) to authenticated;
