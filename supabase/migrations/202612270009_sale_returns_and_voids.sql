alter table public.sale_return_items add column if not exists sale_item_id uuid references public.sale_items(id);
alter table public.sale_return_items add column if not exists restocked boolean not null default true;
create index if not exists sale_return_items_sale_item_idx on public.sale_return_items(sale_item_id);
create or replace function private.process_sale_return(p_store_id uuid,p_sale_id uuid,p_items jsonb,p_reason text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth,private as $$
declare v_user uuid:=auth.uid(); v_sale public.sales%rowtype; v_line record; v_return_id uuid:=gen_random_uuid(); v_returned numeric; v_refund numeric:=0; v_before numeric; v_after numeric; v_full boolean;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat memproses retur.'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Pilih barang yang akan diretur.'; end if;
 if (select count(*) from jsonb_to_recordset(p_items) x(sale_item_id uuid,qty numeric,restock boolean))<>(select count(distinct x.sale_item_id) from jsonb_to_recordset(p_items) x(sale_item_id uuid,qty numeric,restock boolean)) then raise exception 'Item retur tidak boleh duplikat.'; end if;
 select * into v_sale from public.sales where id=p_sale_id and store_id=p_store_id for update;
 if not found or v_sale.status<>'completed' then raise exception 'Penjualan tidak aktif atau sudah dibatalkan/diretur.'; end if;
 if v_sale.payment_method='credit' then raise exception 'Retur penjualan kasbon perlu penyelesaian saldo piutang terlebih dahulu; gunakan pembatalan penuh jika belum ada cicilan.'; end if;
 insert into public.sale_returns(id,store_id,sale_id,reason,restock,refund_amount,created_by) values(v_return_id,p_store_id,p_sale_id,nullif(trim(p_reason),''),false,0,v_user);
 for v_line in select x.sale_item_id,x.qty,coalesce(x.restock,true) restock,si.product_id,si.product_name,si.unit_price,si.qty sold_qty from jsonb_to_recordset(p_items) x(sale_item_id uuid,qty numeric,restock boolean) join public.sale_items si on si.id=x.sale_item_id and si.sale_id=p_sale_id and si.store_id=p_store_id order by si.id loop
  if v_line.qty is null or v_line.qty<=0 then raise exception 'Jumlah retur harus lebih dari nol.'; end if;
  select coalesce(sum(qty),0) into v_returned from public.sale_return_items where sale_item_id=v_line.sale_item_id;
  if v_returned+v_line.qty>v_line.sold_qty then raise exception 'Jumlah retur melebihi jumlah yang dibeli untuk %.',v_line.product_name; end if;
  v_refund:=v_refund+round(v_line.qty*v_line.unit_price*(case when v_sale.subtotal>0 then (v_sale.total/v_sale.subtotal) else 1 end),2);
  insert into public.sale_return_items(store_id,return_id,sale_item_id,product_id,product_name,qty,unit_price,restocked) values(p_store_id,v_return_id,v_line.sale_item_id,v_line.product_id,v_line.product_name,v_line.qty,v_line.unit_price,v_line.restock);
  if v_line.restock and v_line.product_id is not null then
   select stock into v_before from public.products where id=v_line.product_id and store_id=p_store_id for update;
   if found then v_after:=v_before+v_line.qty; update public.products set stock=v_after,updated_at=now() where id=v_line.product_id and store_id=p_store_id;
    insert into public.stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reference_id,reason,created_by) values(p_store_id,v_line.product_id,'sale_return',v_line.qty,v_before,v_after,'sale_return',v_return_id,'Retur penjualan '||v_sale.receipt_no,v_user);
   end if;
  end if;
 end loop;
 if v_refund>(v_sale.paid_amount-coalesce((select sum(refund_amount) from public.sale_returns where sale_id=p_sale_id and id<>v_return_id),0)) then raise exception 'Nilai pengembalian melebihi pembayaran yang diterima.'; end if;
 update public.sale_returns set refund_amount=v_refund,restock=exists(select 1 from jsonb_to_recordset(p_items) x(sale_item_id uuid,qty numeric,restock boolean) where coalesce(x.restock,true)) where id=v_return_id;
 insert into public.cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by) values(p_store_id,'out','sale_return',v_refund,'Pengembalian dana retur '||v_sale.receipt_no,'sale_return',v_return_id,v_user);
 select not exists(select 1 from public.sale_items si where si.sale_id=p_sale_id and si.qty>coalesce((select sum(sri.qty) from public.sale_return_items sri where sri.sale_item_id=si.id),0)) into v_full;
 if v_full then update public.sales set status='returned' where id=p_sale_id and store_id=p_store_id; end if;
 return jsonb_build_object('return_id',v_return_id,'refund_amount',v_refund,'fully_returned',v_full);
end; $$;
create or replace function public.process_sale_return(p_store_id uuid,p_sale_id uuid,p_items jsonb,p_reason text default null)
returns jsonb language sql security invoker set search_path=pg_catalog,private as $$ select private.process_sale_return(p_store_id,p_sale_id,p_items,p_reason); $$;
create or replace function private.void_sale(p_store_id uuid,p_sale_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth,private as $$
declare v_user uuid:=auth.uid(); v_sale public.sales%rowtype; v_line record; v_before numeric; v_after numeric; v_refund numeric:=0;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat membatalkan transaksi.'; end if;
 if nullif(trim(p_reason),'') is null then raise exception 'Alasan pembatalan wajib diisi.'; end if;
 select * into v_sale from public.sales where id=p_sale_id and store_id=p_store_id for update;
 if not found or v_sale.status<>'completed' then raise exception 'Transaksi tidak aktif atau sudah dibatalkan.'; end if;
 if exists(select 1 from public.sale_returns where sale_id=p_sale_id) then raise exception 'Transaksi sudah memiliki retur; tidak dapat dibatalkan penuh.'; end if;
 if exists(select 1 from public.debt_payments where sale_id=p_sale_id) then raise exception 'Transaksi memiliki pembayaran piutang; selesaikan penyesuaian piutang secara manual sebelum pembatalan.'; end if;
 for v_line in select product_id,product_name,qty from public.sale_items where sale_id=p_sale_id and store_id=p_store_id order by product_id loop
  if v_line.product_id is not null then select stock into v_before from public.products where id=v_line.product_id and store_id=p_store_id for update;
   if found then v_after:=v_before+v_line.qty; update public.products set stock=v_after,updated_at=now() where id=v_line.product_id and store_id=p_store_id;
    insert into public.stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reference_id,reason,created_by) values(p_store_id,v_line.product_id,'sale_void',v_line.qty,v_before,v_after,'sale_void',p_sale_id,'Pembatalan '||v_sale.receipt_no||': '||trim(p_reason),v_user);
   end if;
  end if;
 end loop;
 select coalesce(sum(amount),0) into v_refund from public.cash_movements where store_id=p_store_id and reference_type='sale' and reference_id=p_sale_id and direction='in';
 if v_refund>0 then insert into public.cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by) values(p_store_id,'out','sale_void',v_refund,'Pengembalian dana pembatalan '||v_sale.receipt_no,'sale_void',p_sale_id,v_user); end if;
 update public.sales set status='voided',void_reason=trim(p_reason) where id=p_sale_id and store_id=p_store_id;
 return jsonb_build_object('sale_id',p_sale_id,'reversed_cash',v_refund,'status','voided');
end; $$;
create or replace function public.void_sale(p_store_id uuid,p_sale_id uuid,p_reason text)
returns jsonb language sql security invoker set search_path=pg_catalog,private as $$ select private.void_sale(p_store_id,p_sale_id,p_reason); $$;
revoke all on function private.process_sale_return(uuid,uuid,jsonb,text) from public,anon;
revoke all on function private.void_sale(uuid,uuid,text) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.process_sale_return(uuid,uuid,jsonb,text) to authenticated;
grant execute on function private.void_sale(uuid,uuid,text) to authenticated;
revoke all on function public.process_sale_return(uuid,uuid,jsonb,text) from public,anon;
revoke all on function public.void_sale(uuid,uuid,text) from public,anon;
grant execute on function public.process_sale_return(uuid,uuid,jsonb,text) to authenticated;
grant execute on function public.void_sale(uuid,uuid,text) to authenticated;