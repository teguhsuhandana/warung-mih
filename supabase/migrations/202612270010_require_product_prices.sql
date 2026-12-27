-- Require both purchase and selling prices before a product can enter the catalog.
-- Keep this rule in the database as well as the web form so direct RPC calls cannot bypass it.

create or replace function private.create_store_product(
 p_store_id uuid,p_code text,p_name text,p_unit text,p_category text,
 p_sell_price numeric,p_cost_price numeric,p_stock numeric,p_min_stock numeric
) returns jsonb language plpgsql security definer
set search_path to 'public','private'
as $function$
declare v_user uuid:=auth.uid(); v_id uuid; v_stock numeric:=coalesce(p_stock,0);
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat menambah produk.'; end if;
 if nullif(trim(p_name),'') is null then raise exception 'Nama produk wajib diisi.'; end if;
 if coalesce(p_sell_price,0)<=0 or coalesce(p_cost_price,0)<=0 then
   raise exception 'Harga beli/modal dan harga jual wajib lebih dari Rp0 sebelum produk dapat masuk katalog dan stok.';
 end if;
 if v_stock<0 or coalesce(p_min_stock,-1)<0 then raise exception 'Jumlah stok tidak boleh negatif.'; end if;
 insert into products(store_id,code,name,unit,category,sell_price,cost_price,stock,min_stock)
 values(p_store_id,nullif(trim(p_code),''),trim(p_name),coalesce(nullif(trim(p_unit),''),'pcs'),coalesce(nullif(trim(p_category),''),'Lainnya'),p_sell_price,p_cost_price,v_stock,coalesce(p_min_stock,0))
 returning id into v_id;
 if v_stock>0 then
  insert into stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reason,created_by)
  values(p_store_id,v_id,'opening',v_stock,0,v_stock,'product','Stok awal saat produk dibuat',v_user);
 end if;
 return jsonb_build_object('product_id',v_id,'opening_stock',v_stock);
end;
$function$;

create or replace function private.import_store_products(p_store_id uuid,p_items jsonb)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog','public','auth','private'
as $function$
declare
 v_item jsonb; v_name text; v_code text; v_unit text; v_category text;
 v_sell numeric; v_cost numeric; v_stock numeric; v_min numeric;
 v_id uuid; v_count integer:=0; v_user uuid:=auth.uid();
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
   v_sell:=coalesce(nullif(v_item->>'sell_price','')::numeric,0);
   v_cost:=coalesce(nullif(v_item->>'cost_price','')::numeric,0);
   v_stock:=coalesce(nullif(v_item->>'stock','')::numeric,0);
   v_min:=coalesce(nullif(v_item->>'min_stock','')::numeric,0);
  exception when others then raise exception 'Harga atau jumlah tidak valid untuk produk %.',v_name; end;
  if v_sell<=0 or v_cost<=0 then
   raise exception 'Harga beli/modal dan harga jual wajib lebih dari Rp0 untuk produk %.',v_name;
  end if;
  if v_stock<0 or v_min<0 then raise exception 'Stok tidak boleh negatif untuk produk %.',v_name; end if;
  insert into public.products(store_id,code,name,unit,category,sell_price,cost_price,stock,min_stock,is_active)
  values(p_store_id,v_code,v_name,v_unit,v_category,v_sell,v_cost,v_stock,v_min,true)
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
