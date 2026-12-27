alter table public.products add constraint products_prices_positive_check check (sell_price > 0 and cost_price > 0);
