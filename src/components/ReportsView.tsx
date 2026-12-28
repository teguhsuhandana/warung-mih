import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, TrendingUp, ReceiptText, Wallet, PackageSearch, RotateCcw, ShoppingBag } from "lucide-react";
import { api, type SupabaseSession } from "../lib/supabase";

type Sale = { id: string; receipt_no:string; total: number; subtotal: number; discount:number; paid_amount:number; payment_method:string; status:string; sold_at: string; customers:{name:string}|null };
type Item = { sale_id: string; product_id: string | null; product_name: string; product_code: string | null; unit: string; qty: number; unit_price: number; unit_cost: number; line_total: number };
type Product = { id: string; code: string | null; name: string; category: string; unit: string; stock: number; sell_price: number; cost_price: number; is_active: boolean };
type Expense = { id:string; label:string; category:string; amount: number; expense_at:string; notes:string|null };
type LedgerLine={id:string;product_name:string;qty:number;unit:string;unit_price:number;unit_cost:number;line_total:number};
type SaleReturn = { id: string; refund_amount: number; returned_at: string };
type ReturnedLine = { product_id: string | null; product_name: string; qty: number; unit_price: number; restocked: boolean; sale_items: { unit_cost: number; sale_id: string; sales: { total: number; subtotal: number } | null } | null };
type Props = { session: SupabaseSession; storeId: string };
type Period = "today" | "7days" | "month";
type ProductFilter = "best_selling" | "most_profitable" | "rarely_sold" | "not_sold" | "returned";
type ProductMetric = { id: string; name: string; code: string; category: string; unit: string; stock: number; active: boolean; qty: number; transactions: number; revenue: number; cogs: number; profit: number; returnQty: number; returnValue: number };
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);

function range(period: Period) {
 const now = new Date(), start = new Date(now);
 start.setHours(0, 0, 0, 0);
 if (period === "7days") start.setDate(start.getDate() - 6);
 if (period === "month") start.setDate(1);
 const end = new Date(start);
 if (period === "today") end.setDate(end.getDate() + 1);
 else if (period === "7days") end.setDate(end.getDate() + 7);
 else end.setMonth(end.getMonth() + 1);
 return { start: start.toISOString(), end: end.toISOString() };
}

async function fetchAll<T>(table: string, query: string, token: string): Promise<T[]> {
 const all: T[] = [];
 for (let offset = 0; ; offset += 1000) {
  const page = await api<T[]>(table, { token, query: query + "&limit=1000&offset=" + offset });
  all.push(...page);
  if (page.length < 1000) return all;
 }
}
async function fetchByIds<T>(table: string, select: string, column: string, ids: string[], storeId: string, token: string): Promise<T[]> {
 if (ids.length === 0) return [];
 const all: T[] = [];
 for (let i = 0; i < ids.length; i += 100) {
  const batch = ids.slice(i, i + 100);
  all.push(...await fetchAll<T>(table, "select=" + select + "&store_id=eq." + storeId + "&" + column + "=in.(" + batch.join(",") + ")", token));
 }
 return all;
}

const filters: { id: ProductFilter; label: string; hint: string }[] = [
 { id: "best_selling", label: "Paling laris", hint: "Diurutkan dari unit terjual terbanyak." },
 { id: "most_profitable", label: "Paling menguntungkan", hint: "Diurutkan dari laba produk terbesar setelah koreksi retur." },
 { id: "rarely_sold", label: "Jarang terjual", hint: "Terjual hanya dalam 1–2 transaksi pada periode ini." },
 { id: "not_sold", label: "Tidak terjual", hint: "Produk tanpa transaksi penjualan pada periode ini." },
 { id: "returned", label: "Produk retur", hint: "Produk yang pernah dikembalikan pada periode ini." }
];

export default function ReportsView({ session, storeId }: Props) {
 const [period, setPeriod] = useState<Period>("today");
 const [productFilter, setProductFilter] = useState<ProductFilter>("best_selling");
 const [categoryFilter, setCategoryFilter] = useState("Semua kategori");
 const [sales, setSales] = useState<Sale[]>([]);
 const [items, setItems] = useState<Item[]>([]);
 const [products, setProducts] = useState<Product[]>([]);
 const [expenses, setExpenses] = useState<Expense[]>([]);
 const [returns, setReturns] = useState<SaleReturn[]>([]);
 const [returnedLines, setReturnedLines] = useState<ReturnedLine[]>([]);
 const [selectedSale,setSelectedSale]=useState<Sale|null>(null),[selectedLines,setSelectedLines]=useState<LedgerLine[]>([]),[detailError,setDetailError]=useState("");
 const [busy, setBusy] = useState(false), [error, setError] = useState("");

 const load = useCallback(async () => {
  setBusy(true); setError("");
  try {
   const r = range(period);
   const [s, e, ret, p] = await Promise.all([
    fetchAll<Sale>("sales", "select=id,receipt_no,total,subtotal,discount,paid_amount,payment_method,status,sold_at,customers(name)&store_id=eq." + storeId + "&is_test_data=eq.false&status=in.(completed,returned)&sold_at=gte." + r.start + "&sold_at=lt." + r.end + "&order=sold_at.desc", session.access_token),
    fetchAll<Expense>("expenses", "select=id,label,category,amount,expense_at,notes&store_id=eq." + storeId + "&expense_at=gte." + r.start + "&expense_at=lt." + r.end, session.access_token),
    fetchAll<SaleReturn>("sale_returns", "select=id,refund_amount,returned_at&store_id=eq." + storeId + "&is_test_data=eq.false&returned_at=gte." + r.start + "&returned_at=lt." + r.end, session.access_token),
    api<Product[]>("owner_products", { rpc: true, method: "POST", token: session.access_token, body: { p_store_id: storeId } })
   ]);
   const [lines, returnLines] = await Promise.all([
    fetchByIds<Item>("sale_items", "sale_id,product_id,product_name,product_code,unit,qty,unit_price,unit_cost,line_total", "sale_id", s.map(x => x.id), storeId, session.access_token),
    fetchByIds<ReturnedLine>("sale_return_items", "product_id,product_name,qty,unit_price,restocked,sale_items(unit_cost,sale_id,sales(total,subtotal))", "return_id", ret.map(x => x.id), storeId, session.access_token)
   ]);
   setSales(s); setExpenses(e); setReturns(ret); setItems(lines); setReturnedLines(returnLines); setProducts(p);
  } catch (e) {
   setError(e instanceof Error ? e.message : "Laporan gagal dimuat.");
  } finally {
   setBusy(false);
  }
 }, [period, session.access_token, storeId]);

 useEffect(() => { load(); }, [load]);

 async function openReportSale(s:Sale){
  setSelectedSale(s);setSelectedLines([]);setDetailError("");
  try{const rows=await fetchByIds<LedgerLine>("sale_items","id,product_name,qty,unit,unit_price,unit_cost,line_total","sale_id",[s.id],storeId,session.access_token);setSelectedLines(rows);}
  catch(e){setDetailError(e instanceof Error?e.message:"Detail transaksi gagal dimuat.");}
 }
 const ledger=useMemo(()=>[
  ...sales.map(s=>({id:s.id,kind:"Penjualan",label:s.receipt_no,sub:s.customers?.name||"Pelanggan umum",amount:Number(s.total),date:s.sold_at,sale:s})),
  ...expenses.map(e=>({id:e.id,kind:"Pengeluaran",label:e.label,sub:e.category,amount:-Number(e.amount),date:e.expense_at,sale:null as Sale|null}))
 ].sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()),[sales,expenses]);
 const returnedRevenue = returns.reduce((a, x) => a + Number(x.refund_amount), 0);
 const returnedCogs = returnedLines.filter(x => x.restocked).reduce((a, x) => a + Number(x.qty) * Number(x.sale_items?.unit_cost || 0), 0);
 const grossSales = sales.reduce((a, x) => a + Number(x.total), 0);
 const revenue = grossSales - returnedRevenue;
 const cogs = items.reduce((a, x) => a + Number(x.qty) * Number(x.unit_cost), 0) - returnedCogs;
 const gross = revenue - cogs;
 const expense = expenses.reduce((a, x) => a + Number(x.amount), 0);
 const net = gross - expense;
 const average = sales.length ? revenue / sales.length : 0;
 const periodLabel = period === "today" ? "Hari ini" : period === "7days" ? "7 hari terakhir" : "Bulan ini";

 const metrics = useMemo(() => {
  const map = new Map<string, ProductMetric>();
  for (const p of products) map.set(p.id, { id:p.id, name:p.name, code:p.code || "—", category:p.category || "Lainnya", unit:p.unit || "pcs", stock:Number(p.stock)||0, active:p.is_active, qty:0, transactions:0, revenue:0, cogs:0, profit:0, returnQty:0, returnValue:0 });
  const saleRatios = new Map(sales.map(s => [s.id, Number(s.subtotal) > 0 ? Number(s.total) / Number(s.subtotal) : 1]));
  const transactionSets = new Map<string, Set<string>>();
  for (const line of items) {
   const key = line.product_id || "legacy:" + line.product_name;
   let m = map.get(key);
   if (!m) { m={id:key,name:line.product_name,code:line.product_code||"—",category:"Produk historis",unit:line.unit||"pcs",stock:0,active:false,qty:0,transactions:0,revenue:0,cogs:0,profit:0,returnQty:0,returnValue:0}; map.set(key,m); }
   m.qty += Number(line.qty)||0;
   if (!transactionSets.has(key)) transactionSets.set(key,new Set());
   transactionSets.get(key)!.add(line.sale_id);
   m.revenue += (Number(line.line_total)||Number(line.qty)*Number(line.unit_price)) * (saleRatios.get(line.sale_id) ?? 1);
   m.cogs += Number(line.qty)*Number(line.unit_cost);
  }
  for (const line of returnedLines) {
   const key=line.product_id || "legacy:" + line.product_name;
   let m=map.get(key);
   if (!m) { m={id:key,name:line.product_name,code:"—",category:"Produk historis",unit:"pcs",stock:0,active:false,qty:0,transactions:0,revenue:0,cogs:0,profit:0,returnQty:0,returnValue:0};map.set(key,m); }
   const qty=Number(line.qty)||0;
   const originalSale=line.sale_items?.sales;
   const ratio=originalSale && Number(originalSale.subtotal)>0 ? Number(originalSale.total)/Number(originalSale.subtotal) : line.sale_items?.sale_id ? (saleRatios.get(line.sale_items.sale_id) ?? 1) : 1;
   m.returnQty+=qty; m.returnValue+=qty*(Number(line.unit_price)||0)*ratio;
   m.revenue-=qty*(Number(line.unit_price)||0)*ratio;
   if(line.restocked) m.cogs-=qty*Number(line.sale_items?.unit_cost||0);
  }
  for (const m of map.values()) { m.transactions=transactionSets.get(m.id)?.size ?? 0; m.profit=m.revenue-m.cogs; }
  return [...map.values()];
 }, [products,items,returnedLines]);

 const categories = useMemo(() => [...new Set(metrics.map(x=>x.category))].sort((a,b)=>a.localeCompare(b,"id")),[metrics]);
 const filteredMetrics = useMemo(() => {
  let rows=metrics.filter(x=>categoryFilter==="Semua kategori"||x.category===categoryFilter);
  if(productFilter==="best_selling") rows=rows.filter(x=>x.qty>0).sort((a,b)=>b.qty-a.qty||b.revenue-a.revenue);
  if(productFilter==="most_profitable") rows=rows.filter(x=>x.qty>0).sort((a,b)=>b.profit-a.profit);
  if(productFilter==="rarely_sold") rows=rows.filter(x=>x.qty>0&&x.transactions<=2).sort((a,b)=>a.transactions-b.transactions||a.qty-b.qty);
  if(productFilter==="not_sold") rows=rows.filter(x=>x.active&&x.qty===0).sort((a,b)=>a.name.localeCompare(b.name,"id"));
  if(productFilter==="returned") rows=rows.filter(x=>x.returnQty>0).sort((a,b)=>b.returnQty-a.returnQty||b.returnValue-a.returnValue);
  return rows;
 },[metrics,productFilter,categoryFilter]);
 const totalUnits=metrics.reduce((a,x)=>a+x.qty,0);
 const returnedUnits=metrics.reduce((a,x)=>a+x.returnQty,0);
 const totalProductProfit=metrics.reduce((a,x)=>a+x.profit,0);
 const filterHint=filters.find(x=>x.id===productFilter)?.hint;

 return <section>
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
   <div><div className="text-[10px] font-extrabold tracking-[.18em] text-[#8a978d]">ANALISIS KINERJA TOKO</div><h1 className="mt-1 text-[27px] font-black text-[#26352b] sm:text-[32px]">Laporan usaha</h1><p className="mt-1 text-xs text-[#929d93]">Perhitungan dari transaksi penjualan, retur, dan biaya aktual di database.</p></div>
   <div className="flex rounded-xl border border-[#e4e9e2] bg-white p-1">{([{ id: "today", label: "Hari ini" }, { id: "7days", label: "7 hari" }, { id: "month", label: "Bulan ini" }] as const).map(x => <button key={x.id} onClick={() => setPeriod(x.id)} className={"rounded-lg px-3 py-2 text-[10px] font-bold " + (period === x.id ? "bg-[#234d35] text-white" : "text-[#78857a]")}>{x.label}</button>)}</div>
  </div>
  <div className="mb-4 flex items-center justify-between"><span className="text-[11px] font-bold text-[#7d8b80]">{periodLabel}</span><button onClick={load} disabled={busy} className="text-[11px] font-bold text-[#477451]">{busy ? "Memuat..." : "Perbarui laporan"}</button></div>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   <div className="mih-stat-card"><div className="flex items-center justify-between text-[11px] font-bold text-[#7d8b80]">Penjualan bersih<TrendingUp size={17}/></div><div className="mt-3 text-xl font-black text-[#26352b]">{money(revenue)}</div><p className="mt-1 text-[10px] text-[#9aa49b]">{sales.length} transaksi · bruto {money(grossSales)}</p></div>
   <div className="mih-stat-card"><div className="flex items-center justify-between text-[11px] font-bold text-[#7d8b80]">Harga pokok penjualan<ReceiptText size={17}/></div><div className="mt-3 text-xl font-black text-[#26352b]">{money(cogs)}</div><p className="mt-1 text-[10px] text-[#9aa49b]">Modal barang terjual setelah koreksi stok retur</p></div>
   <div className="mih-stat-card"><div className="flex items-center justify-between text-[11px] font-bold text-[#7d8b80]">Laba kotor<BarChart3 size={17}/></div><div className="mt-3 text-xl font-black text-[#2e9660]">{money(gross)}</div><p className="mt-1 text-[10px] text-[#9aa49b]">Penjualan bersih dikurangi HPP</p></div>
   <div className="mih-stat-card"><div className="flex items-center justify-between text-[11px] font-bold text-[#7d8b80]">Pengeluaran<Wallet size={17}/></div><div className="mt-3 text-xl font-black text-[#b45b4d]">{money(expense)}</div><p className="mt-1 text-[10px] text-[#9aa49b]">Biaya operasional tercatat</p></div>
  </div>
  <div className="mih-panel mt-4 p-5 sm:p-6">
   <div className="text-[10px] font-extrabold tracking-[.15em] text-[#8a978d]">RINGKASAN PERIODE</div>
   <div className="mt-2 flex flex-wrap items-end justify-between gap-3"><div><div className="text-xs text-[#78857a]">Laba setelah retur dan pengeluaran operasional</div><div className={"mt-2 text-3xl font-black " + (net >= 0 ? "text-[#2e9660]" : "text-[#b45b4d]")}>{money(net)}</div></div><div className="text-right"><div className="text-[10px] text-[#9aa49b]">Rata-rata bersih per transaksi</div><div className="mt-1 text-sm font-extrabold text-[#39473c]">{money(average)}</div></div></div>
   <div className="mt-4 grid gap-2 border-t border-[#eff2ed] pt-3 text-[11px] sm:grid-cols-2"><div className="flex justify-between gap-3"><span className="text-[#78857a]">Nilai retur periode ini</span><strong className="text-[#b45b4d]">{money(returnedRevenue)}</strong></div><div className="flex justify-between gap-3"><span className="text-[#78857a]">HPP barang retur layak jual</span><strong>{money(returnedCogs)}</strong></div></div>
  </div>

  <div className="mih-panel mt-4 overflow-hidden">
   <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eff2ed] p-5 sm:p-6">
    <div><div className="flex items-center gap-2 text-[#477451]"><PackageSearch size={18}/><span className="text-[10px] font-extrabold tracking-[.15em]">ANALISIS PRODUK</span></div><h2 className="mt-2 text-lg font-black text-[#29382e]">Fast moving & slow moving</h2><p className="mt-1 text-[10px] text-[#929d93]">Berdasarkan barang yang terjual dan retur pada periode laporan.</p></div>
    <div className="grid grid-cols-3 gap-2 text-center"><div className="rounded-xl bg-[#f5f8f3] px-3 py-2"><div className="text-lg font-black text-[#2d5037]">{products.filter(x=>x.is_active).length}</div><div className="text-[9px] text-[#879388]">Produk aktif</div></div><div className="rounded-xl bg-[#f5f8f3] px-3 py-2"><div className="text-lg font-black text-[#2d5037]">{totalUnits}</div><div className="text-[9px] text-[#879388]">Unit terjual</div></div><div className="rounded-xl bg-[#fff5f2] px-3 py-2"><div className="text-lg font-black text-[#a85449]">{returnedUnits}</div><div className="text-[9px] text-[#a18b85]">Unit retur</div></div></div>
   </div>
   <div className="border-b border-[#eff2ed] p-4 sm:p-5">
    <div className="flex flex-wrap gap-2">{filters.map(f=><button key={f.id} onClick={()=>setProductFilter(f.id)} className={"rounded-xl px-3 py-2.5 text-[10px] font-extrabold transition "+(productFilter===f.id?"bg-[#234d35] text-white shadow-sm":"border border-[#e7ece5] bg-white text-[#6f7d71] hover:bg-[#f6f8f4]")}>{f.label}</button>)}</div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] text-[#8d998f]">{filterHint}</p><select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} className="field min-w-[180px] text-[11px]"><option>Semua kategori</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
   </div>
   <div className="overflow-x-auto">
    <table className="w-full min-w-[850px] text-left">
     <thead className="bg-[#fafbf8] text-[9px] font-extrabold uppercase tracking-[.12em] text-[#929d93]"><tr><th className="px-5 py-3">Produk</th><th className="px-3 py-3 text-right">Terjual</th><th className="px-3 py-3 text-right">Transaksi</th><th className="px-3 py-3 text-right">Omzet bersih</th><th className="px-3 py-3 text-right">Laba kotor</th><th className="px-3 py-3 text-right">Retur</th><th className="px-5 py-3 text-right">Stok kini</th></tr></thead>
     <tbody>{filteredMetrics.map((m,i)=><tr key={m.id} className="border-t border-[#f0f2ed] hover:bg-[#fbfcf9]"><td className="px-5 py-3"><div className="text-[11px] font-extrabold text-[#3b493e]">{i+1}. {m.name}</div><div className="mt-1 text-[9px] text-[#9aa49b]">{m.code} · {m.category}</div></td><td className="px-3 py-3 text-right text-[11px] font-bold text-[#3e4d40]">{m.qty.toLocaleString("id-ID")} {m.unit}</td><td className="px-3 py-3 text-right text-[11px] text-[#718073]">{m.transactions}</td><td className="px-3 py-3 text-right text-[11px] font-bold text-[#3e4d40]">{money(m.revenue)}</td><td className={"px-3 py-3 text-right text-[11px] font-extrabold "+(m.profit<0?"text-[#b45b4d]":"text-[#2e9660]")}>{money(m.profit)}</td><td className="px-3 py-3 text-right text-[11px] text-[#b45b4d]">{m.returnQty>0?m.returnQty.toLocaleString("id-ID")+" · "+money(m.returnValue):"—"}</td><td className="px-5 py-3 text-right text-[11px] font-bold text-[#68766b]">{m.stock} {m.unit}</td></tr>)}</tbody>
    </table>
    {filteredMetrics.length===0&&<div className="px-5 py-12 text-center"><ShoppingBag className="mx-auto text-[#a2ada3]" size={24}/><p className="mt-2 text-xs font-bold text-[#58665a]">Tidak ada produk pada filter ini</p><p className="mt-1 text-[10px] text-[#9aa49b]">Coba ubah periode atau kategori.</p></div>}
   </div>
   <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eff2ed] bg-[#fcfdfb] px-5 py-3 text-[10px] text-[#8d998f]"><span>{filteredMetrics.length} produk ditampilkan · laba produk {money(totalProductProfit)}</span><span className="inline-flex items-center gap-1"><RotateCcw size={12}/> Retur mengurangi omzet; HPP dikoreksi jika barang masuk stok lagi.</span></div>
  </div>
  <div className="mih-panel mt-4 overflow-hidden"><div className="border-b border-[#eff2ed] p-5"><div className="text-[10px] font-extrabold tracking-[.15em] text-[#8a978d]">JEJAK TRANSAKSI</div><h2 className="mt-1 text-lg font-black text-[#29382e]">Rincian keuangan {periodLabel.toLowerCase()}</h2><p className="mt-1 text-[10px] text-[#929d93]">Setiap penjualan terhubung ke nomor struk dan detail barang. Pengeluaran tercatat terpisah.</p></div><div className="divide-y">{ledger.map(row=><button key={row.id} onClick={()=>row.sale&&openReportSale(row.sale)} disabled={!row.sale} className={"flex w-full items-center justify-between gap-3 p-4 text-left transition "+(row.sale?"hover:bg-[#f7faf5]":"cursor-default")}><div className="min-w-0"><div className="text-[10px] font-extrabold text-[#8b978d]">{row.kind}</div><div className="mt-1 truncate text-xs font-extrabold text-[#39473c]">{row.label}</div><div className="mt-1 text-[10px] text-[#929d93]">{row.sub} · {new Date(row.date).toLocaleString("id-ID")}</div></div><div className={"shrink-0 text-xs font-black "+(row.amount>=0?"text-[#2e9660]":"text-[#b45b4d]")}>{row.amount>=0?"+":"−"}{money(Math.abs(row.amount))}{row.sale&&<div className="mt-1 text-right text-[9px] text-[#477451]">Buka detail →</div>}</div></button>)}{ledger.length===0&&<div className="p-10 text-center text-xs text-[#89978a]">Belum ada transaksi pada periode ini.</div>}</div><div className="grid gap-2 border-t bg-[#fafbf8] p-5 text-xs sm:grid-cols-2"><div className="flex justify-between"><span>Penjualan bruto</span><b>{money(grossSales)}</b></div><div className="flex justify-between"><span>Retur penjualan</span><b className="text-[#b45b4d]">−{money(returnedRevenue)}</b></div><div className="flex justify-between"><span>HPP bersih</span><b>{money(cogs)}</b></div><div className="flex justify-between"><span>Biaya operasional</span><b className="text-[#b45b4d]">−{money(expense)}</b></div><div className="flex justify-between border-t pt-2 sm:col-span-2"><span className="font-extrabold">Laba bersih periode</span><b className={net>=0?"text-[#2e9660]":"text-[#b45b4d]"}>{money(net)}</b></div></div></div>
  {selectedSale&&<div className="mih-panel mt-4 overflow-hidden"><div className="flex items-start justify-between gap-3 border-b p-5"><div><div className="text-[10px] font-extrabold tracking-[.15em] text-[#8a978d]">DETAIL STRUK</div><h3 className="mt-1 text-base font-black text-[#29382e]">{selectedSale.receipt_no}</h3><p className="mt-1 text-[10px] text-[#929d93]">{selectedSale.customers?.name||"Pelanggan umum"} · {selectedSale.payment_method.toUpperCase()} · {new Date(selectedSale.sold_at).toLocaleString("id-ID")}</p></div><button onClick={()=>setSelectedSale(null)} className="rounded-lg border px-3 py-2 text-xs font-bold">Tutup</button></div><div className="divide-y">{selectedLines.map(x=><div key={x.id} className="flex items-center justify-between gap-3 p-4"><div><div className="text-xs font-bold">{x.product_name}</div><div className="mt-1 text-[10px] text-[#929d93]">{x.qty} {x.unit} × {money(Number(x.unit_price))} · Modal {money(Number(x.unit_cost))}</div></div><b className="text-xs">{money(Number(x.line_total))}</b></div>)}</div><div className="grid gap-2 bg-[#fafbf8] p-5 text-xs sm:grid-cols-2"><div className="flex justify-between"><span>Subtotal</span><b>{money(Number(selectedSale.subtotal))}</b></div><div className="flex justify-between"><span>Diskon</span><b>{money(Number(selectedSale.discount))}</b></div><div className="flex justify-between"><span>Dibayar</span><b>{money(Number(selectedSale.paid_amount))}</b></div><div className="flex justify-between"><span>Total</span><b className="text-[#2e9660]">{money(Number(selectedSale.total))}</b></div></div></div>}
  {detailError&&<div className="mt-4 rounded-xl border border-[#f0d4d0] bg-[#fff4f2] p-3 text-xs text-[#a34f47]">{detailError}</div>}
  {error && <div className="mt-4 rounded-xl border border-[#f0d4d0] bg-[#fff4f2] p-3 text-xs text-[#a34f47]">{error}</div>}
  <p className="mt-3 text-[10px] leading-5 text-[#929d93]">Catatan analisis: “Jarang terjual” ditetapkan sebagai produk yang hanya muncul dalam 1–2 baris transaksi pada periode terpilih. “Tidak terjual” berarti produk aktif tanpa baris penjualan pada periode tersebut. Produk yang sudah nonaktif tetap dapat muncul pada laporan historis jika pernah terjual atau diretur.</p>
 </section>;
}
