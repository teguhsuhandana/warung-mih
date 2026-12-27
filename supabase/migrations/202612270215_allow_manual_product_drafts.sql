create or replace function private.create_store_product(
  p_store_id uuid, p_code text, p_name text, p_unit text, p_category text,
  p_sell_price numeric, p_cost_price numeric, p_stock numeric, p_min_stock numeric
) returns jsonb
language plpgsql
security definer
set search_path = public, private
as $function$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_stock numeric := coalesce(p_stock,0);
  v_sell numeric := nullif(p_sell_price,0);
  v_cost numeric := nullif(p_cost_price,0);
  v_active boolean := coalesce(p_sell_price,0)>0 and coalesce(p_cost_price,0)>0;
begin
  if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
  if not private.has_store_access(p_store_id,array['owner']::text[]) then
    raise exception 'Hanya owner yang dapat menambah produk.';
  end if;
  if nullif(trim(p_name),'') is null then raise exception 'Nama produk wajib diisi.'; end if;
  if (coalesce(p_sell_price,0)>0) <> (coalesce(p_cost_price,0)>0) then
    raise exception 'Isi harga beli dan harga jual sekaligus, atau biarkan keduanya kosong untuk draft.';
  end if;
  if v_stock>0 and not v_active then
    raise exception 'Isi harga beli dan harga jual sebelum memasukkan stok.';
  end if;
  if coalesce(p_sell_price,0)<0 or coalesce(p_cost_price,0)<0 then
    raise exception 'Harga tidak boleh negatif.';
  end if;
  if v_stock<0 or coalesce(p_min_stock,-1)<0 then raise exception 'Jumlah stok tidak boleh negatif.'; end if;
  insert into products(store_id,code,name,unit,category,sell_price,cost_price,stock,min_stock,is_active,is_test_data)
  values(p_store_id,nullif(trim(p_code),''),trim(p_name),coalesce(nullif(trim(p_unit),''),'pcs'),
    coalesce(nullif(trim(p_category),''),'Lainnya'),v_sell,v_cost,v_stock,coalesce(p_min_stock,0),v_active,false)
  returning id into v_id;
  if v_stock>0 then
    insert into stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reason,created_by)
    values(p_store_id,v_id,'opening',v_stock,0,v_stock,'product','Stok awal saat produk dibuat',v_user);
  end if;
  return jsonb_build_object('product_id',v_id,'opening_stock',v_stock,'is_active',v_active);
end;
$function$;