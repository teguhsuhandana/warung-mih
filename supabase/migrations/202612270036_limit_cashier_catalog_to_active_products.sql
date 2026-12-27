create or replace function private.get_cashier_products(p_store_id uuid)
returns table(id uuid,store_id uuid,code text,name text,unit text,category text,sell_price numeric,stock numeric,min_stock numeric,is_active boolean,is_test_data boolean)
language plpgsql security definer set search_path=pg_catalog,public,auth,private as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 if not private.has_store_access(p_store_id,array['owner','cashier']::text[]) then raise exception 'STORE_ACCESS_DENIED'; end if;
 return query select p.id,p.store_id,p.code,p.name,p.unit,p.category,p.sell_price,p.stock,p.min_stock,p.is_active,p.is_test_data
 from public.products p where p.store_id=p_store_id and p.is_test_data=false and p.is_active=true order by p.name;
end; $$;
