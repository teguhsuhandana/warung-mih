-- Permit name-only catalog drafts. Draft products remain inactive until both prices are set.
alter table public.products
  alter column sell_price drop not null,
  alter column cost_price drop not null;
alter table public.products drop constraint if exists products_prices_positive_check;
alter table public.products drop constraint if exists products_sell_price_check;
alter table public.products drop constraint if exists products_cost_price_check;
alter table public.products
  add constraint products_prices_nonnegative_check
  check ((sell_price is null or sell_price >= 0) and (cost_price is null or cost_price >= 0)),
  add constraint products_active_prices_required_check
  check (not is_active or (sell_price > 0 and cost_price > 0));

create or replace function private.import_store_products(p_store_id uuid,p_items jsonb)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','auth','private'
as $function$
declare
 v_item jsonb; v_name text; v_code text; v_unit text; v_category text;
 v_sell numeric; v_cost numeric; v_stock numeric; v_min numeric;
 v_id uuid; v_count integer:=0; v_user uuid:=auth.uid(); v_active boolean;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat mengimpor produk.'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'File tidak berisi baris produk yang dapat diimpor.'; end if;
 if jsonb_array_length(p_items)>5000 then raise exception 'Maksimal 5.000 produk per proses impor.'; end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_name:=nullif(trim(v_item->>'name'),''); v_code:=nullif(trim(v_item->>'code'),'');
  v_unit:=coalesce(nullif(trim(v_item->>'unit'),''),'pcs');
  v_category:=coalesce(nullif(trim(v_item->>'category'),''),'Lainnya');
  if v_name is null then raise exception 'Ada baris tanpa nama produk.'; end if;
  begin
   v_sell:=nullif(v_item->>'sell_price','')::numeric;
   v_cost:=nullif(v_item->>'cost_price','')::numeric;
   v_stock:=coalesce(nullif(v_item->>'stock','')::numeric,0);
   v_min:=coalesce(nullif(v_item->>'min_stock','')::numeric,0);
  exception when others then raise exception 'Harga atau jumlah tidak valid untuk produk %.',v_name; end;
  if v_sell<0 or v_cost<0 then raise exception 'Harga tidak boleh negatif untuk produk %.',v_name; end if;
  if v_stock<0 or v_min<0 then raise exception 'Stok tidak boleh negatif untuk produk %.',v_name; end if;
  v_active:=coalesce(v_sell,0)>0 and coalesce(v_cost,0)>0;
  insert into public.products(store_id,code,name,unit,category,sell_price,cost_price,stock,min_stock,is_active)
  values(p_store_id,v_code,v_name,v_unit,v_category,v_sell,v_cost,v_stock,v_min,v_active)
  returning id into v_id;
  if v_stock>0 then
   insert into public.stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reference_id,reason,created_by)
   values(p_store_id,v_id,'opening',v_stock,0,v_stock,'product_import',v_id,'Impor katalog produk',v_user);
  end if;
  v_count:=v_count+1;
 end loop;
 return jsonb_build_object('inserted',v_count);
end;
$function$;

create or replace function public.import_store_products(p_store_id uuid,p_items jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,private
as $$ select private.import_store_products(p_store_id,p_items); $$;
revoke all on function private.import_store_products(uuid,jsonb) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.import_store_products(uuid,jsonb) to authenticated;
revoke all on function public.import_store_products(uuid,jsonb) from public,anon;
grant execute on function public.import_store_products(uuid,jsonb) to authenticated;
