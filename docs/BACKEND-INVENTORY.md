# Backend inventory

Verified against Supabase project `yjytbryyqxkuwjqlzgdn` on 2026-12-27.

## Public tables
`stores`, `store_members`, `products`, `customers`, `suppliers`, `sales`, `sale_items`, `debt_payments`, `sale_returns`, `sale_return_items`, `expenses`, `purchases`, `purchase_items`, `supplier_payments`, `stock_movements`, `cash_sessions`, `cash_movements`.

All 17 tables have Row Level Security enabled. Table row counts were zero at verification time.

## Checkout
Public RPC: `public.checkout_sale(p_store_id uuid, p_payment_method text, p_items jsonb, p_discount numeric, p_paid_amount numeric, p_customer_id uuid, p_notes text)`.

The public wrapper is SECURITY INVOKER. It calls a private SECURITY DEFINER implementation. The implementation checks authenticated user/store membership and performs sale + items + stock movement as one transaction.

## Explicitly not yet verified
- Successful checkout by a real owner/cashier account.
- Product create/update from the web UI.
- Browser build and deployment.
- Android APK build/install.
- Full end-to-end role and RLS tests.

## Direct project links
- Dashboard: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn
- Table editor: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn/editor
- SQL editor: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn/sql/new