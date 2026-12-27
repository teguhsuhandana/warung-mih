-- Cashier-facing catalog view intentionally omits cost_price and all margin data.
create or replace view public.cashier_products
with (security_barrier = true)
as
select id,store_id,code,name,unit,category,sell_price,stock,min_stock,is_active,is_test_data
from public.products
where is_test_data = false
  and private.has_store_access(store_id, array['owner','cashier']::text[]);
revoke all on public.cashier_products from public, anon;
grant select on public.cashier_products to authenticated;

drop policy if exists "members read products" on public.products;
create policy "owners read products" on public.products for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read sales" on public.sales;
create policy "owners and cashiers read permitted sales" on public.sales for select to authenticated
using (
 private.has_store_access(store_id, array['owner']::text[])
 or (private.has_store_access(store_id, array['cashier']::text[]) and cashier_id=(select auth.uid()))
);

drop policy if exists "members read sale_items" on public.sale_items;
create policy "owners and cashiers read permitted sale items" on public.sale_items for select to authenticated
using (
 private.has_store_access(store_id, array['owner']::text[])
 or (
  private.has_store_access(store_id, array['cashier']::text[])
  and exists (
   select 1 from public.sales s
   where s.id=sale_items.sale_id and s.store_id=sale_items.store_id and s.cashier_id=(select auth.uid())
  )
 )
);

drop policy if exists "members read cash_movements" on public.cash_movements;
create policy "owners read cash_movements" on public.cash_movements for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read cash_sessions" on public.cash_sessions;
create policy "owners read cash_sessions" on public.cash_sessions for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read debt_payments" on public.debt_payments;
create policy "owners read debt_payments" on public.debt_payments for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read expenses" on public.expenses;
create policy "owners read expenses" on public.expenses for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read purchases" on public.purchases;
create policy "owners read purchases" on public.purchases for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read purchase_items" on public.purchase_items;
create policy "owners read purchase_items" on public.purchase_items for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read sale_returns" on public.sale_returns;
create policy "owners read sale_returns" on public.sale_returns for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read sale_return_items" on public.sale_return_items;
create policy "owners read sale_return_items" on public.sale_return_items for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read stock_movements" on public.stock_movements;
create policy "owners read stock_movements" on public.stock_movements for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));
drop policy if exists "staff insert stock movements" on public.stock_movements;

drop policy if exists "members read suppliers" on public.suppliers;
create policy "owners read suppliers" on public.suppliers for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));

drop policy if exists "members read supplier_payments" on public.supplier_payments;
create policy "owners read supplier_payments" on public.supplier_payments for select to authenticated
using (private.has_store_access(store_id, array['owner']::text[]));
