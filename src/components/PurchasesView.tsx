import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { PackagePlus, Plus, Trash2, Search, Truck, ReceiptText } from "lucide-react";
import { api, type SupabaseSession } from "../lib/supabase";

type Product={id:string;name:string;code:string|null;unit:string;cost_price:number;stock:number};
type Supplier={id:string;name:string};
type Purchase={id:string;invoice_no:string|null;total:number;paid_amount:number;purchased_at:string;status:string};
type Line={product_id:string;qty:string;unit_cost:string};
type Props={session:SupabaseSession;storeId:string};
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n||0);
const emptyLine=():Line=>({product_id:"",qty:"1",unit_cost:"0"});
export default function PurchasesView({session,storeId}:Props){
 const [products,setProducts]=useState<Product[]>([]),[suppliers,setSuppliers]=useState<Supplier[]>([]),[history,setHistory]=useState<Purchase[]>([]);
 const [supplier,setSupplier]=useState(""),[invoice,setInvoice]=useState(""),[notes,setNotes]=useState(""),[paid,setPaid]=useState("0"),[method,setMethod]=useState("cash");
 const [items,setItems]=useState<Line[]>([emptyLine()]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  const [p,s,h]=await Promise.all([
   api<Product[]>("products",{token:session.access_token,query:"select=id,name,code,unit,cost_price,stock&store_id=eq."+storeId+"&is_active=eq.true&is_test_data=eq.false&order=name.asc"}),
   api<Supplier[]>("suppliers",{token:session.access_token,query:"select=id,name&store_id=eq."+storeId+"&order=name.asc"}),
   api<Purchase[]>("purchases",{token:session.access_token,query:"select=id,invoice_no,total,paid_amount,purchased_at,status&store_id=eq."+storeId+"&order=purchased_at.desc&limit=30"})
  ]);setProducts(p);setSuppliers(s);setHistory(h);
 },[session.access_token,storeId]);
 useEffect(()=>{load().catch(e=>setError(e.message));},[load]);
 const total=useMemo(()=>items.reduce((sum,line)=>sum+(Number(line.qty)||0)*(Number(line.unit_cost)||0),0),[items]);
 function change(i:number,key:keyof Line,value:string){setItems(old=>old.map((line,index)=>index===i?{...line,[key]:value}:line));}
 function choose(i:number,id:string){const p=products.find(x=>x.id===id);setItems(old=>old.map((line,index)=>index===i?{...line,product_id:id,unit_cost:p?String(p.cost_price):line.unit_cost}:line));}
 async function submit(e:FormEvent){e.preventDefault();setError("");setNotice("");
  const valid=items.filter(x=>x.product_id&&Number(x.qty)>0&&Number.isFinite(Number(x.unit_cost))&&Number(x.unit_cost)>0);
  if(!valid.length||valid.length!==items.length){setError("Lengkapi produk, jumlah, dan harga modal setiap baris. Harga modal wajib lebih dari Rp0.");return;}
  const amount=Number(paid);if(!Number.isFinite(amount)||amount<0||amount>total){setError("Pembayaran harus antara Rp0 dan total pembelian.");return;}
  setBusy(true);try{
   const result=await api<{purchase_id:string;total:number;paid_amount:number;remaining:number;item_count:number}>("receive_purchase",{rpc:true,method:"POST",token:session.access_token,body:{p_store_id:storeId,p_supplier_id:supplier||null,p_invoice_no:invoice,p_items:valid.map(x=>({product_id:x.product_id,qty:Number(x.qty),unit_cost:Number(x.unit_cost)})),p_paid_amount:amount,p_payment_method:method,p_notes:notes}});
   setNotice("Pembelian diterima. Total "+money(result.total)+", sisa utang "+money(result.remaining)+". Stok bertambah otomatis dan riwayat stok tercatat.");
   setSupplier("");setInvoice("");setNotes("");setPaid("0");setItems([emptyLine()]);await load();
  }catch(e){setError(e instanceof Error?e.message:"Transaksi pembelian gagal.");}finally{setBusy(false);}
 }
 return <section>
  <div className="mb-6"><div className="text-[10px] font-extrabold tracking-[.18em] text-[#8a978d]">PENGADAAN & PERSEDIAAN</div><h1 className="mt-1 text-[27px] font-black text-[#26352b] sm:text-[32px]">Pembelian barang</h1><p className="mt-1 text-xs text-[#929d93]">Penerimaan stok dari pemasok. Stok dan kartu pergerakan diperbarui dalam satu transaksi database.</p></div>
  <form onSubmit={submit} className="mih-panel mb-5 p-4 sm:p-6">
   <div className="mb-5 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#eaf1eb] text-[#477451]"><PackagePlus size={19}/></div><div><h2 className="text-sm font-extrabold text-[#2d3a31]">Catat penerimaan pembelian</h2><p className="mt-1 text-[10px] text-[#9aa49b]">Gunakan hanya barang dan harga sesuai faktur pemasok.</p></div></div>
   <div className="grid gap-3 sm:grid-cols-2"><label className="mih-label">Pemasok<select className="field mt-2" value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Tanpa pemasok terdaftar</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="mih-label">Nomor faktur<input className="field mt-2" value={invoice} onChange={e=>setInvoice(e.target.value)} placeholder="Opsional"/></label></div>
   <div className="mt-6 flex items-center justify-between"><h3 className="text-xs font-extrabold text-[#39473c]">Barang yang diterima</h3><button type="button" onClick={()=>setItems(x=>[...x,emptyLine()])} className="inline-flex items-center gap-1 rounded-lg border border-[#dfe8df] px-3 py-2 text-[10px] font-bold text-[#477451]"><Plus size={13}/>Tambah baris</button></div>
   <div className="mt-3 space-y-3">{items.map((line,i)=><div key={i} className="grid gap-2 rounded-xl border border-[#edf0e9] bg-[#fafbf8] p-3 sm:grid-cols-[minmax(0,2fr)_minmax(90px,.7fr)_minmax(120px,1fr)_auto] sm:items-end"><label className="mih-label">Produk<select required className="field mt-2" value={line.product_id} onChange={e=>choose(i,e.target.value)}><option value="">Pilih produk...</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · stok {p.stock} {p.unit}</option>)}</select></label><label className="mih-label">Jumlah<input required min="0.001" step="any" type="number" className="field mt-2" value={line.qty} onChange={e=>change(i,"qty",e.target.value)}/></label><label className="mih-label">Harga modal / unit<input required min="1" type="number" className="field mt-2" value={line.unit_cost} onChange={e=>change(i,"unit_cost",e.target.value)}/></label><button type="button" disabled={items.length===1} onClick={()=>setItems(x=>x.filter((_,j)=>j!==i))} className="grid h-10 w-10 place-items-center rounded-lg text-[#a34f47] hover:bg-[#fff0ed] disabled:opacity-30" title="Hapus baris"><Trash2 size={16}/></button></div>)}</div>
   <div className="mt-5 grid gap-3 sm:grid-cols-2"><label className="mih-label">Dibayar sekarang (Rp)<input min="0" max={total} type="number" className="field mt-2" value={paid} onChange={e=>setPaid(e.target.value)}/></label><label className="mih-label">Metode pembayaran<select className="field mt-2" value={method} onChange={e=>setMethod(e.target.value)}><option value="cash">Tunai</option><option value="qris">QRIS</option><option value="transfer">Transfer</option></select></label><label className="mih-label sm:col-span-2">Catatan<textarea className="field mt-2 min-h-16" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Catatan faktur / kondisi barang"/></label></div>
   <div className="mt-5 rounded-2xl bg-[#f3f7f1] p-4"><div className="flex justify-between text-xs text-[#78857a]"><span>Total pembelian</span><strong className="text-[#26352b]">{money(total)}</strong></div><div className="mt-2 flex justify-between text-xs text-[#78857a]"><span>Sisa utang pemasok</span><strong className="text-[#a34f47]">{money(Math.max(0,total-(Number(paid)||0)))}</strong></div></div>
   <button disabled={busy||products.length===0} className="mt-4 w-full rounded-xl bg-[#234d35] px-5 py-3.5 text-xs font-extrabold text-white disabled:opacity-50">{busy?"Memproses transaksi...":"Simpan pembelian & tambah stok"}</button>
  </form>
  <div className="mih-panel overflow-hidden"><div className="border-b p-4"><h2 className="text-sm font-extrabold text-[#2d3a31]">Riwayat pembelian</h2><p className="mt-1 text-[10px] text-[#9aa49b]">{history.length} transaksi terakhir</p></div>{history.length?<div className="divide-y">{history.map(p=><article key={p.id} className="flex items-center justify-between gap-3 p-4"><div className="flex min-w-0 items-center gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#eaf1eb] text-[#477451]"><ReceiptText size={18}/></div><div className="min-w-0"><div className="text-xs font-extrabold text-[#39473c]">{p.invoice_no||"Pembelian tanpa nomor faktur"}</div><div className="mt-1 text-[10px] text-[#929d93]">{new Date(p.purchased_at).toLocaleString("id-ID")} · {p.status}</div></div></div><div className="shrink-0 text-right"><div className="text-xs font-black text-[#39473c]">{money(Number(p.total))}</div><div className="mt-1 text-[10px] text-[#929d93]">Dibayar {money(Number(p.paid_amount))}</div></div></article>)}</div>:<div className="px-5 py-12 text-center text-xs text-[#89978a]"><Truck size={24} className="mx-auto mb-3"/>Belum ada pembelian tercatat.</div>}</div>
  {error&&<div className="mt-4 rounded-xl border border-[#f0d4d0] bg-[#fff4f2] p-3 text-xs text-[#a34f47]">{error}</div>}
  {notice&&<div className="mt-4 rounded-xl border border-[#d8eadb] bg-[#f1f8f1] p-3 text-xs font-semibold text-[#477451]">{notice}</div>}
 </section>;
}