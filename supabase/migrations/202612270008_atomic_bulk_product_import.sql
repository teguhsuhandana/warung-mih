create or replace function private.import_store_products(p_store_id uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth,private as $$
declare v_item jsonb; v_name text; v_code text; v_unit text; v_category text; v_sell numeric; v_cost numeric; v_stock numeric; v_min numeric; v_id uuid; v_count integer:=0; v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat mengimpor produk.'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'File tidak berisi baris produk yang dapat diimpor.'; end if;
 if jsonb_array_length(p_items)>5000 then raise exception 'Maksimal 5.000 produk per proses impor.'; end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_name:=nullif(trim(v_item->>'name'),''); v_code:=nullif(trim(v_item->>'code'),''); v_unit:=coalesce(nullif(trim(v_item->>'unit'),''),'pcs'); v_category:=coalesce(nullif(trim(v_item->>'category'),''),'sembako');
  if v_name is null then raise exception 'Ada baris tanpa nama produk.'; end if;
  begin v_sell:=coalesce(nullif(v_item->>'sell_price','')::numeric,0);v_cost:=coalesce(nullif(v_item->>'cost_price','')::numeric,0);v_stock:=coalesce(nullif(v_item->>'stock','')::numeric,0);v_min:=coalesce(nullif(v_item->>'min_stock','')::numeric,0);
  exception when others then raise exception 'Harga atau jumlah tidak valid untuk produk %.',v_name; end;
  if v_sell<0 or v_cost<0 or v_stock<0 or v_min<0 then raise exception 'Nilai negatif tidak diizinkan untuk produk %.',v_name; end if;
  insert into public.products(store_id,code,name,unit,category,sell_price,cost_price,stock,min_stock,is_active) values(p_store_id,v_code,v_name,v_unit,v_category,v_sell,v_cost,v_stock,v_min,true) returning id into v_id;
  if v_stock>0 then insert into public.stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reference_id,reason,created_by) values(p_store_id,v_id,'opening',v_stock,0,v_stock,'product_import',v_id,'Impor katalog produk',v_user); end if;
  v_count:=v_count+1;
 end loop;
 return jsonb_build_object('inserted',v_count);
end; $$;
create or replace function public.import_store_products(p_store_id uuid,p_items jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog,private as $$ select private.import_store_products(p_store_id,p_items); $$;
revoke all on function private.import_store_products(uuid,jsonb) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.import_store_products(uuid,jsonb) to authenticated;
revoke all on function public.import_store_products(uuid,jsonb) from public,anon;
grant execute on function public.import_store_products(uuid,jsonb) to authenticated;