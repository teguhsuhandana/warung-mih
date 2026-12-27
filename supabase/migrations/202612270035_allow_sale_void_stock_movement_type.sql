alter table public.stock_movements
  drop constraint if exists stock_movements_movement_type_check;
alter table public.stock_movements
  add constraint stock_movements_movement_type_check
  check (movement_type = any (array[
    'opening'::text,
    'purchase'::text,
    'sale'::text,
    'sale_return'::text,
    'sale_void'::text,
    'purchase_return'::text,
    'opname'::text,
    'damaged'::text,
    'expired'::text,
    'adjustment'::text
  ]));
