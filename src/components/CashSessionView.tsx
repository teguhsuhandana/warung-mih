import { useCallback,useEffect,useState } from "react";
import { Clock3,LockKeyhole,UnlockKeyhole,RefreshCw } from "lucide-react";
import { api,type SupabaseSession } from "../lib/supabase";
type SessionRow={id:string;opening_cash:number;expected_cash:number|null;counted_cash:number|null;difference:number|null;status:"open"|"closed";opened_at:string;closed_at:string|null};
type Movement={direction:"in"|"out";amount:number};
type Props={session:SupabaseSession;storeId:string;role:string};
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n||0);
export default function CashSessionView({session,storeId,role}:Props){
 const [active,setActive]=useState<SessionRow|null>(null),[history,setHistory]=useState<SessionRow[]>([]),[opening,setOpening]=useState(""),[counted,setCounted]=useState(""),[expected,setExpected]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  const [open,old]=await Promise.all([
   api<SessionRow[]>("cash_sessions",{token:session.access_token,query:"select=id,opening_cash,expected_cash,counted_cash,difference,status,opened_at,closed_at&store_id=eq."+storeId+"&status=eq.open&order=opened_at.desc&limit=1"}),
   api<SessionRow[]>("cash_sessions",{token:session.access_token,query:"select=id,opening_cash,expected_cash,counted_cash,difference,status,opened_at,closed_at&store_id=eq."+storeId+"&status=eq.closed&order=closed_at.desc&limit=20"})
  ]);
  const current=open[0]??null;setActive(current);setHistory(old);
  if(current){
   const rows:Movement[]=[];for(let offset=0;;offset+=1000){const page=await api<Movement[]>("cash_movements",{token:session.access_token,query:"select=direction,amount&store_id=eq."+storeId+"&created_at=gte."+encodeURIComponent(current.opened_at)+"&category=not.in.(noncash_sale_qris,noncash_sale_transfer)&limit=1000&offset="+offset});rows.push(...page);if(page.length<1000)break;}
   const ins=rows.filter(x=>x.direction==="in").reduce((a,x)=>a+Number(x.amount),0);
   const outs=rows.filter(x=>x.direction==="out").reduce((a,x)=>a+Number(x.amount),0);
   setExpected(Number(current.opening_cash)+ins-outs);
  }else setExpected(0);
 },[session.access_token,storeId]);
 useEffect(()=>{load().catch(e=>setError(e.message));},[load]);
 async function openSession(){
  const n=Number(opening);if(!Number.isFinite(n)||n<0){setError("Modal awal harus nol atau lebih.");return;}
  setBusy(true);setError("");setNotice("");
  try{await api("open_cash_session",{rpc:true,method:"POST",token:session.access_token,body:{p_store_id:storeId,p_opening_cash:n}});setOpening("");setNotice("Sesi kasir berhasil dibuka.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Sesi gagal dibuka.");}finally{setBusy(false);}
 }
 async function closeSession(){
  const n=Number(counted);if(!active||!Number.isFinite(n)||n<0){setError("Masukkan uang fisik hasil penghitungan.");return;}
  if(!window.confirm("Tutup sesi kasir sekarang? Pastikan seluruh transaksi hari ini sudah dicatat."))return;
  setBusy(true);setError("");setNotice("");
  try{const result=await api<{expected_cash:number;counted_cash:number;difference:number}>("close_cash_session",{rpc:true,method:"POST",token:session.access_token,body:{p_session_id:active.id,p_counted_cash:n}});
   setNotice("Sesi ditutup. Saldo seharusnya "+money(result.expected_cash)+", uang fisik "+money(result.counted_cash)+", selisih "+money(result.difference)+".");setCounted("");await load();}
  catch(e){setError(e instanceof Error?e.message:"Sesi gagal ditutup.");}finally{setBusy(false);}
 }
 return <section>
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><div className="text-[10px] font-extrabold tracking-[.18em] text-[#8a978d]">PENGENDALIAN LACI UANG</div><h1 className="mt-1 text-[27px] font-black text-[#26352b] sm:text-[32px]">Sesi kasir</h1><p className="mt-1 text-xs text-[#929d93]">Catat modal awal, pantau kas tunai, lalu cocokkan uang fisik saat tutup.</p></div><button onClick={()=>load().catch(e=>setError(e.message))} className="inline-flex items-center gap-2 rounded-xl border border-[#e4e9e2] bg-white px-3 py-2 text-xs font-bold"><RefreshCw size={14}/>Perbarui</button></div>
  {active?<div className="mih-panel p-5 sm:p-6"><div className="flex items-center gap-2 text-xs font-extrabold text-[#2e9660]"><UnlockKeyhole size={17}/>SESI SEDANG TERBUKA</div><div className="mt-2 text-[10px] text-[#929d93]">Dibuka {new Date(active.opened_at).toLocaleString("id-ID")}</div><div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-[#f5f7f3] p-4"><div className="text-[10px] text-[#829084]">Modal awal</div><div className="mt-2 text-xl font-black text-[#26352b]">{money(Number(active.opening_cash))}</div></div><div className="rounded-xl bg-[#edf5ee] p-4"><div className="text-[10px] text-[#66836d]">Perkiraan kas saat ini</div><div className="mt-2 text-xl font-black text-[#2e7545]">{money(expected)}</div></div></div>
   {role==="owner"?<div className="mt-5 border-t border-[#eff2ed] pt-5"><label className="mih-label">Uang fisik hasil hitung (Rp)<input type="number" min="0" value={counted} onChange={e=>setCounted(e.target.value)} className="field mt-2" placeholder="Hitung uang di laci kas"/></label><p className="mt-2 text-[10px] leading-5 text-[#929d93]">Sistem menghitung modal awal ditambah kas masuk dikurangi kas keluar sejak sesi dibuka. QRIS dan transfer tidak masuk hitungan kas fisik.</p><button disabled={busy||counted===""} onClick={closeSession} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#a64f43] px-5 py-3 text-xs font-extrabold text-white disabled:opacity-50"><LockKeyhole size={15}/>{busy?"Memproses...":"Tutup sesi & hitung selisih"}</button></div>:<p className="mt-5 text-xs text-[#8b968d]">Hanya owner yang dapat menutup sesi kasir.</p>}
  </div>:<div className="mih-panel p-5 sm:p-6"><div className="flex items-center gap-2 text-xs font-extrabold text-[#78857a]"><Clock3 size={17}/>BELUM ADA SESI TERBUKA</div><p className="mt-2 text-xs leading-5 text-[#929d93]">Buka sesi sebelum mulai transaksi agar modal awal dan selisih kas bisa diperiksa.</p>{role==="owner"?<div className="mt-5 max-w-md"><label className="mih-label">Modal awal laci kas (Rp)<input type="number" min="0" value={opening} onChange={e=>setOpening(e.target.value)} className="field mt-2" placeholder="Contoh: 200000"/></label><button disabled={busy||opening===""} onClick={openSession} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#234d35] px-5 py-3 text-xs font-extrabold text-white disabled:opacity-50"><UnlockKeyhole size={15}/>{busy?"Memproses...":"Buka sesi kasir"}</button></div>:<p className="mt-4 text-xs text-[#9a6d36]">Minta owner membuka sesi kasir terlebih dahulu.</p>}</div>}
  {history.length>0&&<div className="mih-panel mt-5 overflow-hidden"><div className="border-b border-[#eff2ed] p-4"><h2 className="text-sm font-extrabold">Riwayat sesi terakhir</h2></div><div className="divide-y">{history.map(x=><article key={x.id} className="grid gap-2 p-4 text-xs sm:grid-cols-4"><div><div className="text-[10px] text-[#9aa49b]">Dibuka</div><strong>{new Date(x.opened_at).toLocaleString("id-ID")}</strong></div><div><div className="text-[10px] text-[#9aa49b]">Saldo seharusnya</div><strong>{money(Number(x.expected_cash||0))}</strong></div><div><div className="text-[10px] text-[#9aa49b]">Uang dihitung</div><strong>{money(Number(x.counted_cash||0))}</strong></div><div><div className="text-[10px] text-[#9aa49b]">Selisih</div><strong className={Number(x.difference)===0?"text-[#2e9660]":"text-[#b45b4d]"}>{money(Number(x.difference||0))}</strong></div></article>)}</div></div>}
  {error&&<div className="mt-4 rounded-xl border border-[#f0d4d0] bg-[#fff4f2] p-3 text-xs text-[#a34f47]">{error}</div>}{notice&&<div className="mt-4 rounded-xl border border-[#d8eadb] bg-[#f1f8f1] p-3 text-xs text-[#477451]">{notice}</div>}
 </section>;
}