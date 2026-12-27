create or replace function private.checkout_sale(
 p_store_id uuid, p_payment_method text, p_items jsonb,
 p_discount numeric default 0, p_paid_amount numeric default 0,
 p_customer_id uuid default null, p_notes text default null
) returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,public,auth,private
as $$
declare
 v_user_id uuid:=auth.uid();
 v_role text;
 v_sale_id uuid:=gen_random_uuid();
 v_receipt_no text;
 v_subtotal numeric(14,2):=0;
 v_total numeric(14,2);
 v_discount numeric(14,2):=coalesce(p_discount,0);
 v_paid numeric(14,2):=coalesce(p_paid_amount,0);
 v_change numeric(14,2):=0;
 v_item record;
 v_lock record;
 v_before numeric(14,3);
 v_after numeric(14,3);
 v_count integer;
begin
 if v_user_id is null then raise exception 'AUTH_REQUIRED'; end if;
 if p_store_id is null then raise exception 'STORE_REQUIRED'; end if;
 select role into v_role from public.store_members where store_id=p_store_id and user_id=v_user_id;
 if v_role is null then raise exception 'STORE_ACCESS_DENIED'; end if;
 if p_payment_method not in ('cash','qris','transfer','credit') then raise exception 'INVALID_PAYMENT_METHOD'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'CART_EMPTY'; end if;
 if v_discount<0 or v_paid<0 then raise exception 'INVALID_AMOUNT'; end if;
 if p_customer_id is not null and not exists(select 1 from public.customers where id=p_customer_id and store_id=p_store_id) then raise exception 'CUSTOMER_NOT_FOUND'; end if;
 if exists(
  select 1 from jsonb_to_recordset(p_items) as x(product_id uuid,qty numeric)
  left join public.products p on p.id=x.product_id and p.store_id=p_store_id and p.is_active
  where p.id is null or x.qty is null or x.qty<=0
 ) then raise exception 'INVALID_CART_ITEM'; end if;

 for v_lock in
  select p.id from public.products p
  join (select product_id from jsonb_to_recordset(p_items) as x(product_id uuid,qty numeric) group by product_id) x on x.product_id=p.id
  where p.store_id=p_store_id and p.is_active order by p.id for update of p
 loop null; end loop;

 for v_item in
  select p.id,p.name,p.code,p.unit,p.sell_price,p.cost_price,p.stock,sum(x.qty)::numeric(14,3) as qty
  from jsonb_to_recordset(p_items) as x(product_id uuid,qty numeric)
  join public.products p on p.id=x.product_id and p.store_id=p_store_id and p.is_active
  group by p.id,p.name,p.code,p.unit,p.sell_price,p.cost_price,p.stock order by p.id
 loop
  if v_item.qty>v_item.stock then raise exception 'INSUFFICIENT_STOCK:%',v_item.name; end if;
  v_subtotal:=v_subtotal+(v_item.qty*v_item.sell_price);
 end loop;
 select count(distinct x.product_id) into v_count from jsonb_to_recordset(p_items) as x(product_id uuid,qty numeric);
 if coalesce(v_count,0)=0 then raise exception 'CART_EMPTY'; end if;
 if v_discount>v_subtotal then raise exception 'DISCOUNT_EXCEEDS_SUBTOTAL'; end if;
 v_total:=v_subtotal-v_discount;
 if p_payment_method='credit' then
  if p_customer_id is null then raise exception 'CUSTOMER_REQUIRED_FOR_CREDIT'; end if;
  if v_paid>v_total then raise exception 'PAID_EXCEEDS_TOTAL'; end if;
 else
  if v_paid<v_total then raise exception 'PAYMENT_INSUFFICIENT'; end if;
  v_change:=v_paid-v_total;
 end if;

 v_receipt_no:='WM-'||to_char(clock_timestamp(),'YYMMDD-HH24MISS')||'-'||upper(substr(replace(v_sale_id::text,'-',''),1,6));
 insert into public.sales(id,store_id,receipt_no,customer_id,cashier_id,status,payment_method,subtotal,discount,total,paid_amount,change_amount,notes)
 values(v_sale_id,p_store_id,v_receipt_no,p_customer_id,v_user_id,'completed',p_payment_method,v_subtotal,v_discount,v_total,v_paid,v_change,nullif(trim(p_notes),''));

 for v_item in
  select p.id,p.name,p.code,p.unit,p.sell_price,p.cost_price,p.stock,sum(x.qty)::numeric(14,3) as qty
  from jsonb_to_recordset(p_items) as x(product_id uuid,qty numeric)
  join public.products p on p.id=x.product_id and p.store_id=p_store_id and p.is_active
  group by p.id,p.name,p.code,p.unit,p.sell_price,p.cost_price,p.stock order by p.id
 loop
  v_before:=v_item.stock; v_after:=v_before-v_item.qty;
  insert into public.sale_items(store_id,sale_id,product_id,product_name,product_code,qty,unit,unit_price,unit_cost,line_total)
  values(p_store_id,v_sale_id,v_item.id,v_item.name,v_item.code,v_item.qty,v_item.unit,v_item.sell_price,v_item.cost_price,v_item.qty*v_item.sell_price);
  update public.products set stock=v_after,updated_at=now() where id=v_item.id and store_id=p_store_id;
  insert into public.stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reference_id,reason,created_by)
  values(p_store_id,v_item.id,'sale',-v_item.qty,v_before,v_after,'sale',v_sale_id,'Penjualan '||v_receipt_no,v_user_id);
 end loop;

 if p_payment_method='credit' then
  if v_paid>0 then
   insert into public.debt_payments(store_id,sale_id,amount,payment_method,notes)
   values(p_store_id,v_sale_id,v_paid,'cash','Pembayaran awal '||v_receipt_no);
   insert into public.cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by)
   values(p_store_id,'in','debt_payment',v_paid,'Pembayaran awal piutang '||v_receipt_no,'sale',v_sale_id,v_user_id);
  end if;
 elsif p_payment_method='cash' then
  insert into public.cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by)
  values(p_store_id,'in','sale_cash',v_total,'Penjualan '||v_receipt_no,'sale',v_sale_id,v_user_id);
 end if;

 return jsonb_build_object('sale_id',v_sale_id,'receipt_no',v_receipt_no,'subtotal',v_subtotal,
  'discount',v_discount,'total',v_total,'paid_amount',v_paid,'change_amount',v_change);
end;
$$;

-- Preserve historical QRIS/transfer sale records, but reclassify them so
-- they are no longer counted as physical cash receipts.
update public.cash_movements cm
set category=case cm.category
 when 'sale_qris' then 'noncash_sale_qris'
 when 'sale_transfer' then 'noncash_sale_transfer'
 else cm.category end
where cm.category in ('sale_qris','sale_transfer')
 and cm.reference_type='sale'
 and exists(select 1 from public.sales s where s.id=cm.reference_id and s.store_id=cm.store_id and s.payment_method in ('qris','transfer'));

revoke all on function private.checkout_sale(uuid,text,jsonb,numeric,numeric,uuid,text) from public,anon;
grant execute on function private.checkout_sale(uuid,text,jsonb,numeric,numeric,uuid,text) to authenticated;