import { useCallback, useEffect, useState } from "react";
import { BarChart3, TrendingUp, ReceiptText, Wallet } from "lucide-react";
import { api, type SupabaseSession } from "../lib/supabase";

type Sale = { id: string; total: number; sold_at: string };
type Item = { sale_id: string; qty: number; unit_cost: number };
type Expense = { amount: number };
type SaleReturn = { id: string; refund_amount: number; returned_at: string };
type ReturnedLine = { qty: number; restocked: boolean; sale_items: { unit_cost: number } | null };
type Props = { session: SupabaseSession; storeId: string };
const money = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);
type Period = "today" | "7days" | "month";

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

// PostgREST commonly returns at most 1,000 rows per request. Page through
// every matching row so financial totals never silently omit older records.
async function fetchAll<T>(table: string, query: string, token: string): Promise<T[]> {
 const all: T[] = [];
 for (let offset = 0; ; offset += 1000) {
  const page = await api<T[]>(table, { token, query: query + "&limit=1000&offset=" + offset });
  all.push(...page);
  if (page.length < 1000) return all;
 }
}

async function fetchByIds<T>(table: string, select: string, column: string, ids: string[], storeId: string, token: string): Promise<T[]> {
 const all: T[] = [];
 for (let i = 0; i < ids.length; i += 100) {
  const batch = ids.slice(i, i + 100);
  all.push(...await fetchAll<T>(table, "select=" + select + "&store_id=eq." + storeId + "&" + column + "=in.(" + batch.join(",") + ")", token));
 }
 return all;
}

export default function ReportsView({ session, storeId }: Props) {
 const [period, setPeriod] = useState<Period>("today");
 const [sales, setSales] = useState<Sale[]>([]);
 const [items, setItems] = useState<Item[]>([]);
 const [expenses, setExpenses] = useState<Expense[]>([]);
 const [returns, setReturns] = useState<SaleReturn[]>([]);
 const [returnedLines, setReturnedLines] = useState<ReturnedLine[]>([]);
 const [busy, setBusy] = useState(false), [error, setError] = useState("");

 const load = useCallback(async () => {
  setBusy(true); setError("");
  try {
   const r = range(period);
   const [s, e, ret] = await Promise.all([
    fetchAll<Sale>("sales", "select=id,total,sold_at&store_id=eq." + storeId + "&status=in.(completed,returned)&sold_at=gte." + r.start + "&sold_at=lt." + r.end + "&order=sold_at.desc", session.access_token),
    fetchAll<Expense>("expenses", "select=amount&store_id=eq." + storeId + "&expense_at=gte." + r.start + "&expense_at=lt." + r.end, session.access_token),
    fetchAll<SaleReturn>("sale_returns", "select=id,refund_amount,returned_at&store_id=eq." + storeId + "&returned_at=gte." + r.start + "&returned_at=lt." + r.end, session.access_token)
   ]);
   const [lines, returnLines] = await Promise.all([
    fetchByIds<Item>("sale_items", "sale_id,qty,unit_cost", "sale_id", s.map(x => x.id), storeId, session.access_token),
    fetchByIds<ReturnedLine>("sale_return_items", "qty,restocked,sale_items(unit_cost)", "return_id", ret.map(x => x.id), storeId, session.access_token)
   ]);
   setSales(s); setExpenses(e); setReturns(ret); setItems(lines); setReturnedLines(returnLines);
  } catch (e) {
   setError(e instanceof Error ? e.message : "Laporan gagal dimuat.");
  } finally {
   setBusy(false);
  }
 }, [period, session.access_token, storeId]);

 useEffect(() => { load(); }, [load]);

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
   <p className="mt-3 text-[10px] leading-5 text-[#929d93]">Retur dicatat pada tanggal retur terjadi. HPP dikoreksi hanya untuk barang yang benar-benar dikembalikan ke stok. Semua halaman laporan mengambil seluruh baris melalui pagination, bukan hanya 1.000 data pertama. Laporan belum memasukkan penyusutan, pajak, atau biaya non-kas.</p>
  </div>
  {error && <div className="mt-4 rounded-xl border border-[#f0d4d0] bg-[#fff4f2] p-3 text-xs text-[#a34f47]">{error}</div>}
 </section>;
}
