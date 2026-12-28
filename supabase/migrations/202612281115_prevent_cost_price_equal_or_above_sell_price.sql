alter table public.products
  add constraint products_cost_below_sell_check
  check (
    cost_price is null
    or sell_price is null
    or cost_price < sell_price
  ) not valid;
