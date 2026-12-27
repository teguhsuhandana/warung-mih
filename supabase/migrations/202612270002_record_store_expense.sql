create or replace function public.record_store_expense(
 p_store_id uuid,p_label text,p_category text,p_amount numeric,p_expense_at timestamptz default now(),p_notes text default null
) returns uuid
language plpgsql security definer set search_path=public,private
as $$
declare v_user uuid:=auth.uid(); v_id uuid;
begin
 if v_user is null then raise exception 'Sesi login tidak valid.'; end if;
 if not private.has_store_access(p_store_id,array['owner']::text[]) then raise exception 'Hanya owner toko yang dapat mencatat pengeluaran.'; end if;
 if nullif(trim(p_label),'') is null or p_amount is null or p_amount<=0 then raise exception 'Nama dan nominal pengeluaran wajib valid.'; end if;
 insert into expenses(store_id,label,category,amount,expense_at,notes,created_by)
 values(p_store_id,trim(p_label),coalesce(nullif(trim(p_category),''),'operasional'),p_amount,coalesce(p_expense_at,now()),nullif(trim(p_notes),''),v_user)
 returning id into v_id;
 insert into cash_movements(store_id,direction,category,amount,description,reference_type,reference_id,created_by)
 values(p_store_id,'out','expense',p_amount,trim(p_label),'expense',v_id,v_user);
 return v_id;
end;
$$;
revoke all on function public.record_store_expense(uuid,text,text,numeric,timestamptz,text) from public,anon;
grant execute on function public.record_store_expense(uuid,text,text,numeric,timestamptz,text) to authenticated;