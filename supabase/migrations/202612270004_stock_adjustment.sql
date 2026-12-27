create or replace function public.adjust_store_stock(
 p_store_id uuid,p_product_id uuid,p_movement_type text,p_quantity numeric,p_reason text default null
) returns jsonb
language plpgsql security definer set search_path=public,private
as $$
declare
 v_user uuid:=auth.uid(); v_before numeric; v_after numeric; v_delta numeric; v_name text;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner yang dapat melakukan koreksi stok.'; end if;
 if p_movement_type not in ('opname','damaged','expired','adjustment') then raise exception 'Jenis mutasi stok tidak valid.'; end if;
 if p_quantity is null then raise exception 'Jumlah stok wajib diisi.'; end if;
 if p_movement_type in ('damaged','expired') and p_quantity<=0 then raise exception 'Jumlah barang rusak/kedaluwarsa harus lebih dari nol.'; end if;
 select stock,name into v_before,v_name from products where id=p_product_id and store_id=p_store_id and is_active=true for update;
 if not found then raise exception 'Produk tidak ditemukan atau tidak aktif.'; end if;
 if p_movement_type='opname' then v_after:=p_quantity; v_delta:=v_after-v_before;
 elsif p_movement_type in ('damaged','expired') then v_delta:=-p_quantity; v_after:=v_before+v_delta;
 else v_delta:=p_quantity; v_after:=v_before+v_delta; end if;
 if v_after<0 then raise exception 'Stok akhir tidak boleh negatif.'; end if;
 update products set stock=v_after,updated_at=now() where id=p_product_id and store_id=p_store_id;
 insert into stock_movements(store_id,product_id,movement_type,qty_delta,stock_before,stock_after,reference_type,reason,created_by)
 values(p_store_id,p_product_id,p_movement_type,v_delta,v_before,v_after,'manual',coalesce(nullif(trim(p_reason),''),'Koreksi stok'),v_user);
 return jsonb_build_object('product_id',p_product_id,'product_name',v_name,'stock_before',v_before,'stock_after',v_after,'qty_delta',v_delta);
end;
$$;
revoke all on function public.adjust_store_stock(uuid,uuid,text,numeric,text) from public,anon;
grant execute on function public.adjust_store_stock(uuid,uuid,text,numeric,text) to authenticated;