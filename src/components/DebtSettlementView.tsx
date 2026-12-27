import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, RefreshCw, Search, Wallet } from "lucide-react";
import { api, type SupabaseSession } from "../lib/supabase";

type Props = { session: SupabaseSession; storeId: string };
type Sale = { id:string; receipt_no:string; total:number; paid_amount:number; sold_at:string; customers:{name:string}|null };
type Purchase = { id:string; invoice_no:string|null; total:number; paid_amount:number; purchased_at:string; suppliers:{name:string}|null };
type Payment = { sale_id?:string; purchase_id?:string; amount:number };
type Item = { id:string; ref:string; party:string; total:number; paid:number; due:number; date:string; kind:"customer"|"supplier" };
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n||0);
async function fetchAll<T>(table:string,query:string,token:string):Promise<T[]>{
 const all:T[]=[];
 for(let offset=0;;offset+=1000){
  const page=await api<T[]>(table,{token,query:query+"&limit=1000&offset="+offset});
  all.push(...page);
  if(page.length<1000)return all;
 }
}


export default function DebtSettlementView({session,storeId}:Props){
 const [mode,setMode]=useState<"customer"|"supplier">("customer");
 const [items,setItems]=useState<Item[]>([]);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [search,setSearch]=useState("");
 const [selected,setSelected]=useState<Item|null>(null);
 const [amount,setAmount]=useState("");
 const [method,setMethod]=useState("cash");
 const [notes,setNotes]=useState("");
 const token=session.access_token;

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const [sales,purchases,customerPayments,supplierPayments]=await Promise.all([
    fetchAll<Sale>("sales","select=id,receipt_no,total,paid_amount,sold_at,customers(name)&store_id=eq."+storeId+"&is_test_data=eq.false&payment_method=eq.credit&status=eq.completed&order=sold_at.desc",token),
    fetchAll<Purchase>("purchases","select=id,invoice_no,total,paid_amount,purchased_at,suppliers(name)&store_id=eq."+storeId+"&status=eq.received&order=purchased_at.desc",token),
    fetchAll<Payment>("debt_payments","select=sale_id,amount&store_id=eq."+storeId,token),
    fetchAll<Payment>("supplier_payments","select=purchase_id,amount&store_id=eq."+storeId,token)
   ]);
   const cp=new Map<string,number>(); customerPayments.forEach(p=>{if(p.sale_id)cp.set(p.sale_id,(cp.get(p.sale_id)||0)+Number(p.amount));});
   const sp=new Map<string,number>(); supplierPayments.forEach(p=>{if(p.purchase_id)sp.set(p.purchase_id,(sp.get(p.purchase_id)||0)+Number(p.amount));});
   const customerItems=sales.map(s=>{const paid=cp.get(s.id)||0;return{id:s.id,ref:s.receipt_no,party:s.customers?.name||"Pelanggan umum",total:Number(s.total),paid,due:Math.max(0,Number(s.total)-paid),date:s.sold_at,kind:"customer" as const};}).filter(x=>x.due>0);
   const supplierItems=purchases.map(p=>{const paid=sp.get(p.id)||0;return{id:p.id,ref:p.invoice_no||("PB-"+p.id.slice(0,8).toUpperCase()),party:p.suppliers?.name||"Pemasok tidak dipilih",total:Number(p.total),paid,due:Math.max(0,Number(p.total)-paid),date:p.purchased_at,kind:"supplier" as const};}).filter(x=>x.due>0);
   setItems([...customerItems,...supplierItems]);
  }catch(e){setError(e instanceof Error?e.message:"Gagal memuat daftar piutang dan utang.");}
  finally{setLoading(false);}
 },[token,storeId]);
 useEffect(()=>{load();},[load]);

 const visible=useMemo(()=>items.filter(x=>x.kind===mode&&[x.party,x.ref].join(" ").toLowerCase().includes(search.toLowerCase())),[items,mode,search]);
 const dueTotal=useMemo(()=>items.filter(x=>x.kind===mode).reduce((n,x)=>n+x.due,0),[items,mode]);
 const submit=async(e:React.FormEvent)=>{
  e.preventDefault();if(!selected)return;
  const n=Number(amount);if(!Number.isFinite(n)||n<=0||n>selected.due){setError("Nominal harus lebih dari nol dan tidak boleh melebihi sisa tagihan.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const rpc=mode==="customer"?"record_customer_debt_payment":"record_supplier_debt_payment";
   const args=mode==="customer"?{p_store_id:storeId,p_sale_id:selected.id,p_amount:n,p_payment_method:method,p_notes:notes||null}:{p_store_id:storeId,p_purchase_id:selected.id,p_amount:n,p_payment_method:method,p_notes:notes||null};
   await api(rpc,{rpc:true,method:"POST",token,body:args});
   setNotice("Pembayaran berhasil disimpan. Saldo buku kas hanya berubah untuk pembayaran tunai.");setSelected(null);setAmount("");setNotes("");await load();
  }catch(e){setError(e instanceof Error?e.message:"Pembayaran gagal dicatat.");}
  finally{setBusy(false);}
 };

 return <section>
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><div className="text-[10px] font-extrabold tracking-[.18em] text-[#8a978d]">KONTROL TAGIHAN TOKO</div><h1 className="mt-1 text-[27px] font-black text-[#26352b] sm:text-[32px]">Piutang & utang</h1><p className="mt-1 text-xs text-[#929d93]">Pantau sisa kasbon pelanggan dan kewajiban pembayaran pemasok.</p></div><button onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-[#e4e9e2] bg-white px-4 py-3 text-xs font-bold text-[#526456]"><RefreshCw size={15}/>Muat ulang</button></div>
  <div className="mb-5 grid gap-3 sm:grid-cols-2"><button onClick={()=>{setMode("customer");setSelected(null);}} className={"mih-panel p-4 text-left transition "+(mode==="customer"?"border-[#91b99a] ring-2 ring-[#e2efe4]":"")}><div className="flex items-center justify-between"><span className="text-[11px] font-bold text-[#7d8b80]">Piutang pelanggan</span><ArrowDownLeft size={18} className="text-[#438255]"/></div><div className="mt-2 text-xl font-black text-[#26352b]">{money(items.filter(x=>x.kind==="customer").reduce((n,x)=>n+x.due,0))}</div><div className="mt-1 text-[10px] text-[#9aa49b]">{items.filter(x=>x.kind==="customer").length} transaksi belum lunas</div></button><button onClick={()=>{setMode("supplier");setSelected(null);}} className={"mih-panel p-4 text-left transition "+(mode==="supplier"?"border-[#91b99a] ring-2 ring-[#e2efe4]":"")}><div className="flex items-center justify-between"><span className="text-[11px] font-bold text-[#7d8b80]">Utang pemasok</span><ArrowUpRight size={18} className="text-[#b45b4d]"/></div><div className="mt-2 text-xl font-black text-[#26352b]">{money(items.filter(x=>x.kind==="supplier").reduce((n,x)=>n+x.due,0))}</div><div className="mt-1 text-[10px] text-[#9aa49b]">{items.filter(x=>x.kind==="supplier").length} pembelian belum lunas</div></button></div>
  <div className="mih-panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div><h2 className="text-sm font-extrabold">{mode==="customer"?"Daftar piutang pelanggan":"Daftar utang pemasok"}</h2><p className="mt-1 text-[10px] text-[#9aa49b]">Sisa tagihan aktif: {money(dueTotal)}</p></div><div className="relative w-full sm:max-w-[280px]"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9ba69c]"/><input className="field pl-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama atau nomor..."/></div></div>
  {loading?<div className="p-12 text-center text-xs text-[#89978a]">Memuat data tagihan...</div>:visible.length?<div className="divide-y">{visible.map(x=><article key={x.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><div className="text-xs font-extrabold text-[#39473c]">{x.party}</div><div className="mt-1 text-[10px] text-[#929d93]">{x.ref} · {new Date(x.date).toLocaleDateString("id-ID")}</div><div className="mt-2 flex flex-wrap gap-3 text-[10px]"><span className="text-[#8c978d]">Total {money(x.total)}</span><span className="text-[#438255]">Terbayar {money(x.paid)}</span></div></div><div className="flex items-center gap-3"><div className="text-right"><div className="text-[9px] text-[#9aa49b]">Sisa</div><div className="text-sm font-black text-[#b45b4d]">{money(x.due)}</div></div><button onClick={()=>{setSelected(x);setAmount(String(x.due));setError("");}} className="rounded-xl bg-[#234d35] px-3 py-2.5 text-[10px] font-extrabold text-white">{mode==="customer"?"Terima bayar":"Bayar utang"}</button></div></article>)}</div>:<div className="px-5 py-14 text-center"><Wallet size={25} className="mx-auto text-[#89978a]"/><div className="mt-3 text-xs font-bold text-[#536157]">{search?"Tagihan tidak ditemukan":"Tidak ada tagihan tersisa"}</div><p className="mt-1 text-[10px] text-[#9aa49b]">{search?"Ubah kata pencarian.":"Tagihan yang belum lunas akan muncul di sini."}</p></div>}</div>
  {selected&&<form onSubmit={submit} className="mih-panel mt-5 p-5"><div className="flex items-start justify-between gap-3"><div><div className="text-[10px] font-extrabold tracking-[.16em] text-[#8c998e]">{mode==="customer"?"PENERIMAAN PIUTANG":"PEMBAYARAN UTANG"}</div><h2 className="mt-1 text-base font-black text-[#2b392f]">{selected.party}</h2><p className="mt-1 text-[11px] text-[#929d93]">{selected.ref} · Sisa {money(selected.due)}</p></div><button type="button" onClick={()=>setSelected(null)} className="text-xs font-bold text-[#89978a]">Tutup</button></div><div className="mt-4 grid gap-3 sm:grid-cols-3"><label className="mih-label">Nominal (Rp)<input required min="1" max={selected.due} type="number" className="field mt-2" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label className="mih-label">Metode pembayaran<select className="field mt-2" value={method} onChange={e=>setMethod(e.target.value)}><option value="cash">Tunai</option><option value="qris">QRIS</option><option value="transfer">Transfer</option></select></label><label className="mih-label">Catatan (opsional)<input className="field mt-2" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Catatan pembayaran"/></label></div><div className="mt-4 flex gap-2"><button disabled={busy} className="rounded-xl bg-[#234d35] px-5 py-3 text-xs font-extrabold text-white">{busy?"Menyimpan...":"Simpan pembayaran"}</button><button type="button" onClick={()=>setSelected(null)} className="rounded-xl border px-5 py-3 text-xs font-bold">Batal</button></div></form>}
  {error&&<div className="mt-4 rounded-xl border border-[#f0d4d0] bg-[#fff4f2] p-3 text-xs text-[#a34f47]">{error}</div>}{notice&&<div className="mt-4 rounded-xl border border-[#d8eadb] bg-[#f1f8f1] p-3 text-xs font-semibold text-[#477451]">{notice}</div>}
 </section>;
}
