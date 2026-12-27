-- Enforce positive purchase cost at the database boundary as well as in the UI.
-- A failed item validation aborts the whole function transaction, so no partial stock is received.
create or replace function private.receive_purchase(
 p_store_id uuid,p_supplier_id uuid,p_invoice_no text,p_items jsonb,p_paid_amount numeric,
 p_payment_method text default 'cash',p_notes text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public','private'
as $function$
declare
 v_user uuid:=auth.uid(); v_purchase_id uuid; v_total numeric:=0; v_paid numeric:=coalesce(p_paid_amount,0);
 v_item jsonb; v_product_id uuid; v_qty numeric; v_cost numeric; v_before numeric;
 v_line numeric; v_name text; v_code text; v_unit text; v_count integer:=0;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then
  raise exception 'Hanya owner toko yang dapat mencatat pembelian.';
 end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
  raise exception 'Daftar barang pembelian masih kosong.';
 end if;
 if v_paid<0 then raise exception 'Pembayaran tidak boleh negatif.'; end if;
 if p_payment_method not in ('cash','qris','transfer') then raise exception 'Metode pembayaran tidak valid.'; end if;
 if p_supplier_id is not null and not exists(select 1 from suppliers where id=p_supplier_id and store_id=p_store_id) then
  raise exception 'Pemasok tidak ditemukan pada toko ini.';
 end if;
 insert into purchases(store_id,supplier_id,invoice_no,status,subtotal,paid_amount,total,notes,created_by)
 values(p_store_id,p_supplier_id,nullif(trim(p_invoice_no),''),'received',0,0,0,nullif(trim(p_notes),''),v_user)
 returning id into v_purchase_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(v_item)<>'object' then raise exception 'Format barang pembelian tidak valid.'; end if;
  v_product_id:=nullif(v_item->>'product_id','')::uuid;
  v_qty:=nullif(v_item->>'qty','')::numeric;
  v_cost:=nullif(v_item->>'unit_cost','')::numeric;
  if v_product_id is null or v_qty is null or v_qty<=0 or v_cost is null or v_cost<=0 then
   raise exception 'Barang, jumlah, dan harga modal wajib valid serta lebih dari nol.';
  end if;
  select name,code,unit,stock into v_name,v_code,v_unit,v_before
  from products where id=v_product_id and store_id=p_store_id and is_active=true for update;
  if not found then raise exception 'Produk tidak ditemukan atau tidak aktif.'; end if;
  v_line:=v_qty*v_cost; v_total:=v_total+v_line; v_count:=v_count+1;
  update products set stock=stock+v_qty,cost_price=v_cost,updated_at=now()
  where id=v_product_id and store_id=p_store_id;
  insert into purchase_items(store_id,purchase_id,product_id,product_name,qty,unit_cost,line_total)
  values(p_store_id,v_purchase_id,v_product_id,v_name,v_qty,v_cost,v_line);
  insert into stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reference_id,reason,created_by)
  values(p_store_id,v_product_id,'purchase',v_qty,v_before,v_before+v_qty,'purchase',v_purchase_id,'Penerimaan pembelian',v_user);
 end loop;
 if v_count=0 then raise exception 'Tidak ada barang pembelian yang valid.'; end if;
 if v_paid>v_total then raise exception 'Pembayaran melebihi total pembelian.'; end if;
 update purchases set subtotal=v_total,total=v_total,paid_amount=v_paid where id=v_purchase_id;
 if v_paid>0 then
  insert into supplier_payments(store_id,supplier_id,purchase_id,amount,payment_method,notes)
  values(p_store_id,p_supplier_id,v_purchase_id,v_paid,p_payment_method,'Pembayaran pembelian');
  if p_payment_method='cash' then
   insert into cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by)
   values(p_store_id,'out','purchase_payment',v_paid,'Pembayaran pembelian','purchase',v_purchase_id,v_user);
  end if;
 end if;
 return jsonb_build_object('purchase_id',v_purchase_id,'total',v_total,'paid_amount',v_paid,'remaining',v_total-v_paid,'item_count',v_count);
end;
$function$;
