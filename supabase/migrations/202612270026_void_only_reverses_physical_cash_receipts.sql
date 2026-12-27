create or replace function private.void_sale(p_store_id uuid,p_sale_id uuid,p_reason text)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,private
as $$
declare
 v_user uuid:=auth.uid();
 v_sale public.sales%rowtype;
 v_line record;
 v_before numeric;
 v_after numeric;
 v_refund numeric:=0;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then
  raise exception 'Hanya owner yang dapat membatalkan transaksi.';
 end if;
 if nullif(trim(p_reason),'') is null then raise exception 'Alasan pembatalan wajib diisi.'; end if;
 select * into v_sale from public.sales where id=p_sale_id and store_id=p_store_id for update;
 if not found or v_sale.status<>'completed' then raise exception 'Transaksi tidak aktif atau sudah dibatalkan.'; end if;
 if exists(select 1 from public.sale_returns where sale_id=p_sale_id) then
  raise exception 'Transaksi sudah memiliki retur; tidak dapat dibatalkan penuh.';
 end if;
 if exists(select 1 from public.debt_payments where sale_id=p_sale_id) then
  raise exception 'Transaksi memiliki pembayaran piutang; selesaikan penyesuaian piutang secara manual sebelum pembatalan.';
 end if;
 for v_line in
  select product_id,product_name,qty from public.sale_items
  where sale_id=p_sale_id and store_id=p_store_id order by product_id
 loop
  if v_line.product_id is not null then
   select stock into v_before from public.products where id=v_line.product_id and store_id=p_store_id for update;
   if found then
    v_after:=v_before+v_line.qty;
    update public.products set stock=v_after,updated_at=now() where id=v_line.product_id and store_id=p_store_id;
    insert into public.stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reference_id,reason,created_by)
    values(p_store_id,v_line.product_id,'sale_void',v_line.qty,v_before,v_after,'sale_void',p_sale_id,'Pembatalan '||v_sale.receipt_no||': '||trim(p_reason),v_user);
   end if;
  end if;
 end loop;
 -- Only reverse actual cash-drawer receipts, never QRIS or bank transfers.
 select coalesce(sum(amount),0) into v_refund
 from public.cash_movements
 where store_id=p_store_id and reference_type='sale' and reference_id=p_sale_id
  and direction='in' and category in ('sale_cash','debt_payment');
 if v_refund>0 then
  insert into public.cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by)
  values(p_store_id,'out','sale_void',v_refund,'Pengembalian dana pembatalan '||v_sale.receipt_no,'sale_void',p_sale_id,v_user);
 end if;
 update public.sales set status='voided',void_reason=trim(p_reason) where id=p_sale_id and store_id=p_store_id;
 return jsonb_build_object('sale_id',p_sale_id,'reversed_cash',v_refund,'status','voided');
end;
$$;

revoke all on function private.void_sale(uuid,uuid,text) from public,anon;
grant execute on function private.void_sale(uuid,uuid,text) to authenticated;