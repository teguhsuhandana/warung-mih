drop policy if exists "owners insert customers" on public.customers;

create policy "owners and cashiers insert customers"
on public.customers
for insert
to authenticated
with check (
  private.has_store_access(store_id, ARRAY['owner'::text, 'cashier'::text])
);
