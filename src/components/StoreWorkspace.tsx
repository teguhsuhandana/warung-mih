import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity, AlertTriangle, ArrowDownToLine, ClipboardList, ArrowRight, ArrowUpRight, Boxes, HandCoins,
  Check, ChevronDown, CircleDollarSign, Clock3, LayoutDashboard, LogOut,
  Menu, Package, PackagePlus, Pencil, Plus, RotateCcw, Search, Settings2, ShoppingBag, ShoppingCart,
  SlidersHorizontal, Sparkles, Store, X
} from "lucide-react";
import { api, signOut, type SupabaseSession } from "../lib/supabase";
import { readTable } from "../lib/read-table";
import CashierView from "./CashierView";
import ContactsView from "./ContactsView";
import ExpensesView from "./ExpensesView";
import PurchasesView from "./PurchasesView";
import CashbookView from "./CashbookView";
import CashSessionView from "./CashSessionView";
import ReportsView from "./ReportsView";
import InventoryView from "./InventoryView";
import DebtSettlementView from "./DebtSettlementView";
import SalesHistoryView from "./SalesHistoryView";

type Product = {
  id: string; code: string | null; name: string; unit: string; category: string;
  sell_price: number | null; cost_price?: number | null; stock: number; min_stock: number; is_active: boolean;
};
type Props = { session: SupabaseSession; storeId: string; storeName: string; role: string };
const money = (n: number | null | undefined) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);
const empty = { code: "", name: "", unit: "pcs", category: "Sembako", sell_price: "", cost_price: "", stock: "0", min_stock: "0" };
const categories = ["Sembako", "Beras & bahan pokok", "Barang curah", "Minyak & bumbu dapur", "Makanan & camilan", "Mi instan", "Minuman", "Kopi, teh & susu", "Perawatan tubuh", "Sabun & deterjen", "Perawatan bayi", "Obat & P3K", "Rokok & tembakau", "Alat tulis", "Plastik & kemasan", "Peralatan rumah tangga", "Gas & kebutuhan energi", "Pulsa & token listrik", "Lainnya"];
const units = ["pcs", "butir", "kg", "gram", "ons", "liter", "ml", "mili liter", "pack", "sachet", "renteng", "strip", "box", "dus", "karton", "botol", "kaleng", "pouch", "bungkus", "ikat", "karung", "galon", "tabung", "set", "roll", "lembar", "pasang", "cup", "tray", "rim", "batang", "slop", "meter", "cm", "unit"];
type ImportProduct = { code:string|null; name:string; unit:string; category:string; sell_price:number|null; cost_price:number|null; stock:number; min_stock:number };
const normalizeHeader=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
function parseImportNumber(raw:string){let s=String(raw??"").trim().replace(/[^0-9,.-]/g,"");if(!s)return 0;if(s.includes(",")&&s.includes(".")){s=s.lastIndexOf(",")>s.lastIndexOf(".")?s.replace(/\./g,"").replace(",","."):s.replace(/,/g,"");}else if(s.includes(","))s=s.replace(",",".");else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,"");const n=Number(s);if(!Number.isFinite(n)||n<0)throw new Error("Angka tidak valid: "+raw);return n;}
const HEADER_ALIASES={name:["namaproduk","namabarang","nama","productname","name","barang"],code:["kode","kodebarang","barcode","sku","kodeproduk","productcode"],unit:["satuan","unit"],category:["kategori","category","golongan"],sell_price:["hargajual","hargaecer","jual","sellprice","price"],cost_price:["hargamodal","hargabeli","modal","hpp","costprice","purchaseprice"],stock:["stok","jumlahstok","qty","stock","jumlah"],min_stock:["stokminimum","minimumstok","minstock","batasminimum"]} as const;

export default function StoreWorkspace({ session, storeId, storeName, role }: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Semua kategori");
  const [statusFilter, setStatusFilter] = useState("Semua status");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"overview" | "products" | "cashier" | "customers" | "suppliers" | "expenses" | "purchases" | "cashsession" | "cashbook" | "reports" | "inventory" | "debts" | "sales">("overview");
  const [showForm, setShowForm] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [showImport,setShowImport]=useState(false);
  const [importPreview,setImportPreview]=useState<ImportProduct[]>([]);
  const [importSource,setImportSource]=useState("");
  const [importIssues,setImportIssues]=useState<string[]>([]);
  const [importBusy,setImportBusy]=useState(false);

  const load = useCallback(async () => {
    const rows = role === "owner"
      ? await api<Product[]>("owner_products", { rpc: true, method: "POST", token: session.access_token, body: { p_store_id: storeId } })
      : await api<Product[]>("cashier_products", { rpc: true, method: "POST", token: session.access_token, body: { p_store_id: storeId } });
    setProducts(rows);
  }, [session.access_token, storeId, role]);

  useEffect(() => { load().catch(e => setError(e.message)); }, [load]);

  const categoryOptions = useMemo(() => [...new Set([...categories, ...products.map(p => p.category).filter(Boolean)])].sort((a,b) => a.localeCompare(b, "id")), [products]);
  const visible = useMemo(() => products.filter(p =>
    (categoryFilter === "Semua kategori" || p.category === categoryFilter) &&
    (statusFilter === "Semua status" || (statusFilter === "Aktif" ? p.is_active : !p.is_active)) &&
    `${p.name} ${p.code ?? ""} ${p.category}`.toLowerCase().includes(search.toLowerCase())
  ), [products, search, categoryFilter, statusFilter]);
  const selectedVisible = visible.filter(p => selectedProductIds.includes(p.id));
  const selectedProducts = selectedProductIds.map(id => products.find(p => p.id === id)).filter((p): p is Product => Boolean(p));
  const selectedMissingPrices = selectedProducts.filter(p => !(Number(p.sell_price) > 0) || !(Number(p.cost_price) > 0) || Number(p.cost_price) >= Number(p.sell_price));
  const formSellPrice = form.sell_price.trim() ? Number(form.sell_price) : null;
  const formCostPrice = form.cost_price.trim() ? Number(form.cost_price) : null;
  const formHasPricePair = formSellPrice !== null && formCostPrice !== null && Number.isFinite(formSellPrice) && Number.isFinite(formCostPrice);
  const formMargin = formHasPricePair ? formSellPrice - formCostPrice : null;
  const formPriceInvalid = formHasPricePair && formCostPrice >= formSellPrice;
  const allVisibleSelected = visible.length > 0 && selectedVisible.length === visible.length;
  const active = products.filter(p => p.is_active);
  const low = active.filter(p => p.stock <= p.min_stock);
  const stockValue = active.reduce((sum, p) => sum + Number(p.cost_price || 0) * Number(p.stock || 0), 0);

  const reset = () => { setForm(empty); setEditing(null); setShowForm(false); };
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    const payload = {
      store_id: storeId, code: form.code.trim() || null, name: form.name.trim(),
      unit: form.unit.trim() || "pcs", category: form.category.trim() || "lainnya",
      sell_price: form.sell_price.trim() ? Number(form.sell_price) : null,
      cost_price: form.cost_price.trim() ? Number(form.cost_price) : null,
      stock: Number(form.stock || 0), min_stock: Number(form.min_stock || 0)
    };
    const invalidPrice = [payload.sell_price, payload.cost_price].some(v => v !== null && (!Number.isFinite(v) || v <= 0));
    const incompletePricePair = (payload.sell_price === null) !== (payload.cost_price === null);
    const invalidMargin = payload.sell_price !== null && payload.cost_price !== null && payload.cost_price >= payload.sell_price;
    if (!payload.name || invalidPrice || incompletePricePair || invalidMargin ||
      (payload.stock > 0 && (payload.sell_price === null || payload.cost_price === null)) ||
      [payload.stock, payload.min_stock].some(n => !Number.isFinite(n) || n < 0)) {
      setError(invalidMargin ? "Harga beli/modal harus lebih rendah daripada harga jual. Periksa kembali input; produk belum disimpan." : "Nama wajib diisi. Harga beli dan jual harus diisi berpasangan; stok hanya dapat dimasukkan setelah kedua harga tersedia."); setBusy(false); return;
    }
    try {
      if (editing) {
        const { stock: _stock, ...updatePayload } = payload;
        await api("products", { token: session.access_token, method: "PATCH", query: "id=eq." + editing + "&store_id=eq." + storeId, body: updatePayload, prefer: "return=minimal" });
      } else {
        await api("create_store_product", { rpc: true, method: "POST", token: session.access_token, body: { p_store_id: storeId, p_code: payload.code, p_name: payload.name, p_unit: payload.unit, p_category: payload.category, p_sell_price: payload.sell_price, p_cost_price: payload.cost_price, p_stock: payload.stock, p_min_stock: payload.min_stock } });
      }
      reset(); await load(); setNotice("Produk berhasil disimpan ke database cloud.");
    } catch (e) { setError(e instanceof Error ? e.message : "Produk gagal disimpan."); }
    finally { setBusy(false); }
  }
  async function prepareImport(file?:File){
    if(!file)return;setError("");setNotice("");setImportIssues([]);setImportPreview([]);
    try{
      const table=await readTable(file);const rows=table.rows.filter(r=>r.some(v=>v.trim()));
      const headerAt=rows.slice(0,12).findIndex(r=>r.some(v=>(HEADER_ALIASES.name as readonly string[]).includes(normalizeHeader(v))));
      if(headerAt<0)throw new Error("Header kolom tidak dikenali. File minimal harus memiliki kolom Nama Produk; kolom Kategori dianjurkan.");
      const header=rows[headerAt].map(normalizeHeader);const col=(key:keyof typeof HEADER_ALIASES)=>header.findIndex(h=>(HEADER_ALIASES[key] as readonly string[]).includes(h));
      const nameCol=col("name");
      if(nameCol<0)throw new Error("Kolom Nama Produk wajib tersedia.");
      const read=(r:string[],key:keyof typeof HEADER_ALIASES)=>{const i=col(key);return i<0?"":(r[i]??"").trim();};
      const parsed:ImportProduct[]=[];const issues:string[]=[];const seen=new Set<string>();
      for(let i=headerAt+1;i<rows.length;i++){const r=rows[i];if(!r.some(v=>v.trim()))continue;const name=read(r,"name");if(!name){issues.push("Baris "+(i+1)+": nama produk kosong.");continue;}
        try{const code=read(r,"code")||null;if(code&&seen.has(code.toLowerCase())){issues.push("Baris "+(i+1)+": kode/barcode duplikat di file ("+code+").");continue;}if(code)seen.add(code.toLowerCase());
          const sellRaw=read(r,"sell_price");const costRaw=read(r,"cost_price");const sell_price=sellRaw?parseImportNumber(sellRaw)||null:null;const cost_price=costRaw?parseImportNumber(costRaw)||null:null;if(sell_price!==null&&cost_price!==null&&cost_price>=sell_price){issues.push("Baris "+(i+1)+": harga beli/modal harus lebih rendah daripada harga jual.");continue;}parsed.push({code,name,unit:read(r,"unit")||"pcs",category:read(r,"category")||"Lainnya",sell_price,cost_price,stock:0,min_stock:0});
        }catch(e){issues.push("Baris "+(i+1)+": "+(e instanceof Error?e.message:"angka tidak valid"));}
      }
      if(!parsed.length)throw new Error("Tidak ada baris produk valid untuk ditinjau.");
      if(parsed.length>5000)throw new Error("Maksimal 5.000 produk per impor.");
      setImportPreview(parsed);setImportSource(file.name+" · "+table.source);setImportIssues(issues);setShowImport(true);
    }catch(e){setError(e instanceof Error?e.message:"File gagal dibaca.");}
  }
  async function runImport(){
    if(!importPreview.length)return;setImportBusy(true);setError("");setNotice("");
    try{const result=await api<{inserted:number}>("import_store_products",{rpc:true,method:"POST",token:session.access_token,body:{p_store_id:storeId,p_items:importPreview}});setNotice((result.inserted??importPreview.length)+" produk berhasil ditambahkan sebagai draft katalog. Harga jual dan stok tetap kosong/nol; lengkapi harga beli dan harga jual sebelum mengaktifkan barang di kasir.");setImportPreview([]);setShowImport(false);setImportSource("");await load();}
    catch(e){setError(e instanceof Error?e.message:"Impor gagal. Tidak ada data yang diubah karena proses bersifat atomik.");}
    finally{setImportBusy(false);}
  }
  function edit(p: Product) {
    setEditing(p.id);
    setForm({ code: p.code ?? "", name: p.name, unit: p.unit, category: p.category, sell_price: p.sell_price == null ? "" : String(p.sell_price), cost_price: p.cost_price == null ? "" : String(p.cost_price), stock: String(p.stock), min_stock: String(p.min_stock) });
    setShowForm(true); setTab("products"); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function toggleProductSelection(id: string) {
    setSelectedProductIds(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]);
  }
  function toggleVisibleSelection() {
    const visibleIds = visible.map(p => p.id);
    setSelectedProductIds(current => allVisibleSelected ? current.filter(id => !visibleIds.includes(id)) : [...new Set([...current, ...visibleIds])]);
  }
  async function bulkSetProductStatus(is_active: boolean) {
    const targets = selectedProductIds.map(id => products.find(p => p.id === id)).filter((p): p is Product => Boolean(p));
    if (!targets.length) { setError("Centang produk yang ingin diubah terlebih dahulu."); setNotice(""); return; }
    if (is_active) {
      const invalid = targets.filter(p => !(Number(p.sell_price) > 0) || !(Number(p.cost_price) > 0) || Number(p.cost_price) >= Number(p.sell_price));
      if (invalid.length) { setError(`${invalid.length} dari ${targets.length} produk belum memiliki harga beli dan harga jual. Produk draft harus dilengkapi kedua harganya sebelum bisa diaktifkan.`); setNotice(""); return; }
    }
    setBusy(true); setError(""); setNotice(`Sedang ${is_active ? "mengaktifkan" : "menonaktifkan"} ${targets.length} produk…`);
    try {
      const ids = targets.map(p => p.id);
      const updated = await api<Product[]>("products", { token: session.access_token, method: "PATCH", query: `id=in.(${ids.join(",")})&store_id=eq.${storeId}&select=id,is_active`, body: { is_active }, prefer: "return=representation" });
      if (!Array.isArray(updated) || updated.length !== targets.length) throw new Error(`Database hanya mengonfirmasi ${Array.isArray(updated) ? updated.length : 0} dari ${targets.length} produk. Tidak ada perubahan yang dianggap berhasil; periksa hak akses toko atau muat ulang daftar.`);
      setSelectedProductIds([]);
      await load();
      setError("");
      setNotice(`${updated.length} produk berhasil ${is_active ? "diaktifkan" : "dinonaktifkan"} sekaligus.`);
    } catch (e) { setNotice(""); setError(e instanceof Error ? e.message : "Status produk terpilih gagal diubah."); }
    finally { setBusy(false); }
  }
  async function toggle(p: Product) {
    if (!p.is_active && (!(Number(p.sell_price) > 0) || !(Number(p.cost_price) > 0) || Number(p.cost_price) >= Number(p.sell_price))) {
      setError("Produk belum dapat diaktifkan. Pastikan harga beli terisi dan lebih rendah daripada harga jual."); setNotice(""); return;
    }
    setBusy(true); setError("");
    try { await api("products", { token: session.access_token, method: "PATCH", query: `id=eq.${p.id}&store_id=eq.${storeId}`, body: { is_active: !p.is_active }, prefer: "return=minimal" }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Status produk gagal diubah."); }
    finally { setBusy(false); }
  }
  const nav = [
    { id: "overview" as const, label: "Ringkasan", icon: LayoutDashboard },
    { id: "cashier" as const, label: "Kasir", icon: ShoppingCart },
    { id: "products" as const, label: "Produk & stok", icon: Package },
    { id: "customers" as const, label: "Pelanggan", icon: Store },
    { id: "suppliers" as const, label: "Pemasok", icon: PackagePlus },
    { id: "expenses" as const, label: "Pengeluaran", icon: CircleDollarSign },
    { id: "purchases" as const, label: "Pembelian", icon: ShoppingBag },
    { id: "cashsession" as const, label: "Sesi kasir", icon: Clock3 },
    { id: "cashbook" as const, label: "Buku kas", icon: CircleDollarSign },
    { id: "reports" as const, label: "Laporan", icon: Activity },
    { id: "inventory" as const, label: "Stok opname", icon: ClipboardList },
    { id: "debts" as const, label: "Piutang & utang", icon: HandCoins },
    { id: "sales" as const, label: "Riwayat & retur", icon: RotateCcw }
  ].filter(item => role === "owner" || !["expenses", "purchases", "suppliers", "cashsession", "cashbook", "reports", "inventory", "debts", "sales"].includes(item.id));
  const go = (next: "overview" | "products" | "cashier" | "customers" | "suppliers" | "expenses" | "purchases" | "cashsession" | "cashbook" | "reports" | "inventory" | "debts" | "sales") => { setTab(next); setMobileMenu(false); setError(""); setNotice(""); };
  const logout = () => { void signOut().catch(() => undefined).finally(() => location.reload()); };

  return (
    <div className="mih-app min-h-screen bg-[#f7f8f5] text-[#202923]">
      <aside className="mih-sidebar fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col overflow-y-auto overscroll-contain px-5 py-6 lg:flex">
        <div className="flex items-center gap-3 px-2">
          <div className="mih-brand-mark"><ShoppingBag size={22} strokeWidth={2.3} /></div>
          <div><div className="text-[17px] font-black tracking-[-.04em] text-white">WARUNG MIH</div><div className="mt-0.5 text-[9px] font-bold tracking-[.2em] text-white/45">STORE MANAGEMENT</div></div>
        </div>
        <div className="mt-12 px-3 text-[10px] font-extrabold tracking-[.18em] text-white/35">WORKSPACE</div>
        <nav className="mt-3 space-y-1.5">
          {nav.map(n => {
            const Icon = n.icon; const selected = tab === n.id;
            return <button key={n.id} onClick={() => go(n.id)} className={`mih-side-link ${selected ? "mih-side-link-active" : ""}`}><Icon size={18} />{n.label}{selected && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#f4c96b]" />}</button>;
          })}
        </nav>
        <div className="mt-auto rounded-[20px] border border-white/10 bg-white/[.06] p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-white/85"><span className="h-2 w-2 rounded-full bg-[#77d6a1]" />Cloud tersambung</div>
          <div className="mt-3 truncate text-xs text-white/55">{session.user.email}</div>
          <div className="mt-3 inline-flex rounded-full bg-[#f4c96b]/15 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#f4c96b]">{role === "owner" ? "Owner" : "Kasir"}</div>
          <button onClick={logout} className="mt-5 flex items-center gap-2 text-xs font-semibold text-white/45 transition hover:text-white"><LogOut size={14} />Keluar akun</button>
        </div>
        <div className="px-2 pt-5 text-[10px] text-white/25">WARUNG MIH · v0.1</div>
      </aside>

      <div className="lg:pl-[264px]">
        <header className="mih-topbar sticky top-0 z-20 border-b border-[#e9ede7] bg-white/90 px-4 py-3.5 backdrop-blur-xl sm:px-7 lg:px-10">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <button className="mih-icon-btn lg:hidden" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Buka menu" aria-expanded={mobileMenu}>{mobileMenu ? <X size={19}/> : <Menu size={19}/>}</button>
              <div className="min-w-0"><div className="hidden text-[11px] font-semibold text-[#89948b] sm:block">Workspace <span className="mx-1.5 text-[#c5ccc5]">/</span> {tab === "overview" ? "Ringkasan" : tab === "products" ? "Produk & stok" : tab === "cashier" ? "Kasir" : tab === "customers" ? "Pelanggan" : tab === "suppliers" ? "Pemasok" : tab === "expenses" ? "Pengeluaran" : tab === "purchases" ? "Pembelian" : tab === "cashbook" ? "Buku kas" : tab === "reports" ? "Laporan" : tab === "debts" ? "Piutang & utang" : tab === "sales" ? "Riwayat & retur" : "Stok opname"}</div><div className="truncate text-[15px] font-extrabold tracking-tight text-[#26332b] sm:mt-1">{storeName}</div></div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden items-center gap-2 rounded-full border border-[#e7eee8] bg-[#f8fbf8] px-3 py-2 text-[11px] font-bold text-[#53765f] sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-[#35a66b]"/>Data cloud aktif</div>
              <div className="grid h-9 w-9 place-items-center rounded-full bg-[#e8efe8] text-xs font-black text-[#315a42]">{(session.user.email ?? "U").slice(0,1).toUpperCase()}</div>
            </div>
          </div>
          {mobileMenu && <div className="absolute left-0 right-0 top-full max-h-[calc(100dvh-72px)] overflow-y-auto overscroll-contain border-b border-[#e9ede7] bg-white p-3 shadow-lg lg:hidden">{nav.map(n => { const Icon=n.icon; return <button key={n.id} onClick={() => go(n.id)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-[#435348] hover:bg-[#f2f6f1]"><Icon size={18}/>{n.label}</button>; })}<button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-[#a34f47]"><LogOut size={18}/>Keluar akun</button></div>}
        </header>

        <main className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:pb-12">
          {tab === "overview" ? <>
            <section className="mih-welcome relative overflow-hidden rounded-[26px] px-6 py-7 text-white sm:px-9 sm:py-9">
              <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border-[42px] border-white/[.055]"/>
              <div className="pointer-events-none absolute -bottom-36 right-[18%] h-64 w-64 rounded-full bg-[#d5a94c]/10 blur-2xl"/>
              <div className="relative z-10 max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.08] px-3 py-1.5 text-[10px] font-extrabold tracking-[.14em] text-[#f6d88f]"><Sparkles size={13}/>TOKO LEBIH TERATUR, SETIAP HARI</div>
                <h1 className="mt-5 text-[29px] font-black leading-[1.12] tracking-[-.045em] sm:text-[38px]">Selamat datang di<br className="hidden sm:block"/> ruang usaha Anda.</h1>
                <p className="mt-3 max-w-lg text-[13px] leading-6 text-white/65 sm:text-sm">Pantau katalog dan persediaan {storeName}. Semua perubahan produk tersimpan dan tersinkron melalui database cloud.</p>
                {role==="owner"&&<button onClick={() => { go("products"); setForm(empty); setEditing(null); setShowForm(true); }} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#f4c96b] px-4 py-3 text-xs font-extrabold text-[#29382c] shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-[#ffda82]"><Plus size={16}/>Tambah produk <ArrowUpRight size={15}/></button>}
              </div>
              <div className="absolute bottom-0 right-7 hidden h-[88%] w-[260px] items-end justify-center opacity-90 md:flex">
                <div className="relative mb-[-18px] grid h-48 w-48 place-items-center rounded-t-[100px] border border-white/10 bg-white/[.07]"><div className="grid h-28 w-28 place-items-center rounded-[30px] bg-[#f4c96b] text-[#234432] shadow-2xl shadow-black/20"><Store size={54} strokeWidth={1.5}/></div><div className="absolute bottom-8 left-[-25px] rounded-xl border border-white/15 bg-[#fff]/10 px-3 py-2 text-[10px] font-bold text-white/90 backdrop-blur">Kelola toko</div><div className="absolute right-[-18px] top-10 rounded-xl border border-white/15 bg-[#fff]/10 px-3 py-2 text-[10px] font-bold text-white/90 backdrop-blur">Lebih praktis ✦</div></div>
              </div>
            </section>

            <div className="mt-8 flex flex-wrap items-end justify-between gap-3"><div><div className="text-[10px] font-extrabold tracking-[.18em] text-[#8a978d]">GAMBARAN TOKO</div><h2 className="mt-1 text-xl font-black tracking-tight text-[#27342b]">Ringkasan inventori</h2></div><div className="text-[11px] font-medium text-[#9aa39b]">Diperbarui dari database cloud</div></div>
            <section className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="mih-stat-card"><div className="flex items-center justify-between"><span className="text-[11px] font-bold text-[#7d8b80]">Total produk</span><span className="mih-stat-icon bg-[#eaf1eb] text-[#477451]"><Boxes size={18}/></span></div><div className="mt-4 text-[32px] font-black tracking-[-.05em] text-[#26352b]">{products.length}</div><div className="mt-1 text-[11px] text-[#9aa49b]">Item dalam katalog</div></div>
              <div className="mih-stat-card"><div className="flex items-center justify-between"><span className="text-[11px] font-bold text-[#7d8b80]">Produk aktif</span><span className="mih-stat-icon bg-[#e8f5ed] text-[#2e9660]"><Check size={18}/></span></div><div className="mt-4 text-[32px] font-black tracking-[-.05em] text-[#26352b]">{active.length}</div><div className="mt-1 text-[11px] text-[#9aa49b]">Tersedia untuk transaksi kasir</div></div>
              <div className="mih-stat-card"><div className="flex items-center justify-between"><span className="text-[11px] font-bold text-[#7d8b80]">Perlu restok</span><span className="mih-stat-icon bg-[#fff3df] text-[#bd8328]"><AlertTriangle size={18}/></span></div><div className="mt-4 text-[32px] font-black tracking-[-.05em] text-[#26352b]">{low.length}</div><div className="mt-1 text-[11px] text-[#9aa49b]">Stok mencapai batas minimum</div></div>
              {role==="owner"&&<div className="mih-stat-card"><div className="flex items-center justify-between"><span className="text-[11px] font-bold text-[#7d8b80]">Nilai modal stok</span><span className="mih-stat-icon bg-[#edf0fa] text-[#6979b4]"><CircleDollarSign size={18}/></span></div><div className="mt-4 text-[22px] font-black tracking-[-.04em] text-[#26352b]">{money(stockValue)}</div><div className="mt-1 text-[11px] text-[#9aa49b]">Estimasi dari harga modal × stok</div></div>}
            </section>

            <section className="mih-menu-section mt-7">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div><div className="text-[10px] font-extrabold tracking-[.18em] text-[#8a978d]">AKSES CEPAT</div><h2 className="mt-1 text-xl font-black tracking-tight text-[#27342b]">Semua kebutuhan toko</h2><p className="mt-1 text-[11px] text-[#929d93]">Pilih fitur melalui ikon yang mudah dikenali.</p></div>
                <span className="rounded-full border border-[#e5ebe3] bg-white px-3 py-1.5 text-[10px] font-bold text-[#718074]">{nav.length} fitur tersedia</span>
              </div>
              <div className="mih-menu-grid">
                {nav.filter(n => n.id !== "overview").map((n, index) => {
                  const Icon = n.icon;
                  const tones = ["mint","blue","amber","violet","rose","teal"];
                  const tone = tones[index % tones.length];
                  const descriptions: Record<string,string> = { cashier:"Catat penjualan",products:"Kelola barang & stok",customers:"Data pelanggan",suppliers:"Data pemasok",expenses:"Catat biaya toko",purchases:"Barang masuk",cashsession:"Buka & tutup kasir",cashbook:"Arus uang toko",reports:"Pantau kinerja",inventory:"Cek persediaan",debts:"Tagihan & pembayaran",sales:"Transaksi terdahulu" };
                  return <button key={n.id} onClick={() => go(n.id)} className={`mih-menu-tile mih-tone-${tone} ${n.id==="cashier"?"mih-menu-tile-primary":""}`}>
                    <span className="mih-menu-icon"><Icon size={25} strokeWidth={2.1}/></span>
                    <span className="mih-menu-copy"><strong>{n.label}</strong><small>{descriptions[n.id] ?? "Kelola fitur toko"}</small></span>
                    <ArrowUpRight className="mih-menu-arrow" size={16}/>
                  </button>;
                })}
              </div>
            </section>

            <div className="mt-5 grid gap-4 xl:grid-cols-[1.45fr_.85fr]">
              <section className="mih-panel p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-[15px] font-extrabold text-[#2d3a31]">Perlu perhatian</h3><p className="mt-1 text-[11px] text-[#97a197]">Produk aktif yang sudah mencapai batas stok minimum.</p></div><button onClick={() => go("products")} className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#477451] hover:text-[#244f32]">Semua produk <ArrowRight size={14}/></button></div>
                {low.length ? <div className="mt-5 divide-y divide-[#eff2ed]">{low.slice(0,5).map(p => <div key={p.id} className="flex items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f3f5ef] text-[#788778]"><Package size={18}/></div><div className="min-w-0"><div className="truncate text-[12px] font-bold text-[#39473c]">{p.name}</div><div className="mt-1 text-[10px] text-[#9aa49b]">{p.code || "Tanpa kode"} · Min. {p.min_stock} {p.unit}</div></div></div><span className="shrink-0 rounded-lg bg-[#fff4e2] px-2.5 py-1.5 text-[10px] font-extrabold text-[#b17a24]">{p.stock} {p.unit}</span></div>)}</div> : <div className="mt-5 rounded-2xl bg-[#f7f9f5] px-4 py-8 text-center"><div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-[#eaf3eb] text-[#54845c]"><Check size={20}/></div><div className="mt-3 text-xs font-bold text-[#536357]">Tidak ada stok kritis</div><p className="mt-1 text-[11px] text-[#9aa49b]">Produk dengan stok minimum akan muncul di sini.</p></div>}
              </section>
              <section className="mih-panel p-5 sm:p-6">
                <div className="flex items-center gap-2"><div className="mih-stat-icon bg-[#f5f0e4] text-[#a17d38]"><Activity size={17}/></div><h3 className="text-[15px] font-extrabold text-[#2d3a31]">Status operasional</h3></div>
                <div className="mt-5 space-y-4">
                  <div className="flex items-start gap-3"><span className="mt-1 h-2 w-2 rounded-full bg-[#37a66a]"/><div><div className="text-[11px] font-bold text-[#435146]">Database cloud terhubung</div><div className="mt-1 text-[10px] leading-5 text-[#98a198]">Katalog produk tersimpan di Supabase.</div></div></div>
                  <div className="flex items-start gap-3"><span className="mt-1 h-2 w-2 rounded-full bg-[#d9a348]"/><div><div className="text-[11px] font-bold text-[#435146]">Kasir cloud tersedia</div><div className="mt-1 text-[10px] leading-5 text-[#98a198]">Transaksi penjualan tersimpan melalui database cloud.</div></div></div>
                  <div className="flex items-start gap-3"><span className="mt-1 h-2 w-2 rounded-full bg-[#d9a348]"/><div><div className="text-[11px] font-bold text-[#435146]">Laporan berbasis transaksi</div><div className="mt-1 text-[10px] leading-5 text-[#98a198]">Ringkasan omzet dan biaya tersedia pada menu Laporan.</div></div></div>
                </div>
                <div className="mt-5 rounded-xl border border-[#edf0e9] bg-[#fafbf8] p-3 text-[10px] leading-5 text-[#8b978c]">Angka penjualan dan laba tidak ditampilkan sebagai data contoh.</div>
              </section>
            </div>
          </> : tab === "products" ? <>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><div className="text-[10px] font-extrabold tracking-[.18em] text-[#8a978d]">KATALOG & PERSEDIAAN</div><h1 className="mt-1 text-[27px] font-black tracking-[-.04em] text-[#26352b] sm:text-[32px]">Produk & stok</h1><p className="mt-1 text-xs text-[#929d93]">Kelola barang, harga, dan jumlah persediaan toko.</p></div>{role==="owner"&&<div className="flex flex-wrap gap-2"><a href="./template-produk-warung-mih.csv" download className="inline-flex items-center gap-2 rounded-xl border border-[#dfe7de] bg-white px-4 py-3 text-xs font-extrabold text-[#526456]">Unduh template</a><label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#dfe7de] bg-white px-4 py-3 text-xs font-extrabold text-[#355b40]"><ArrowDownToLine size={15}/>Impor CSV / Excel<input type="file" accept=".csv,.tsv,.txt,.xlsx" className="hidden" onChange={e=>{prepareImport(e.target.files?.[0]);e.currentTarget.value="";}}/></label><button onClick={() => { if(showForm) reset(); else { setForm(empty); setEditing(null); setShowForm(true); } }} className="inline-flex items-center gap-2 rounded-xl bg-[#234d35] px-4 py-3 text-xs font-extrabold text-white shadow-lg shadow-[#234d35]/10 transition hover:bg-[#173d28]"><Plus size={16}/>{showForm ? "Tutup formulir" : "Tambah produk"}</button></div>}</div>
            {showImport && role === "owner" && <section className="mih-panel mb-5 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="text-[10px] font-extrabold tracking-[.16em] text-[#8c998e]">PRATINJAU IMPOR</div><h2 className="mt-1 text-lg font-black text-[#2b392f]">Periksa daftar barang sebelum masuk database</h2><p className="mt-1 text-[11px] text-[#97a197]">{importSource} · {importPreview.length} baris siap diimpor</p></div><button type="button" onClick={()=>{setShowImport(false);setImportPreview([]);}} className="mih-icon-btn"><X size={17}/></button></div><div className="mt-4 overflow-x-auto rounded-xl border border-[#edf0e9]"><table className="w-full min-w-[720px] text-left text-[10px]"><thead className="bg-[#fafbf8] text-[#89958b]"><tr>{["Nama barang","Kategori","Satuan","Modal","Harga jual","Stok awal"].map(h=><th key={h} className="px-3 py-2.5">{h}</th>)}</tr></thead><tbody>{importPreview.slice(0,8).map((p,i)=><tr key={i} className="border-t border-[#eff2ed]"><td className="px-3 py-2 font-bold">{p.name}</td><td className="px-3 py-2">{p.category}</td><td className="px-3 py-2">{p.unit}</td><td className="px-3 py-2">{p.cost_price == null ? "Belum diisi" : money(p.cost_price)}</td><td className="px-3 py-2">{p.sell_price == null ? "Belum diisi" : money(p.sell_price)}</td><td className="px-3 py-2">0</td></tr>)}</tbody></table></div>{importPreview.length>8&&<p className="mt-2 text-[10px] text-[#929d93]">Menampilkan 8 baris pertama dari {importPreview.length} barang.</p>}{importIssues.length>0&&<div className="mt-3 rounded-xl bg-[#fff7e9] p-3 text-[10px] text-[#986a22]"><b>{importIssues.length} baris dilewati:</b> {importIssues.slice(0,5).join(" · ")}</div>}<div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={importBusy||!importPreview.length} onClick={runImport} className="rounded-xl bg-[#234d35] px-5 py-3 text-xs font-extrabold text-white disabled:opacity-50">{importBusy?"Mengimpor…":"Konfirmasi impor "+importPreview.length+" produk"}</button><button type="button" onClick={()=>{setShowImport(false);setImportPreview([]);}} className="rounded-xl border border-[#e4e9e2] px-5 py-3 text-xs font-bold">Batalkan</button></div></section>}
            {showForm && role === "owner" && <form onSubmit={save} className="mih-panel mb-5 p-5 sm:p-6"><div className="mb-5 flex items-start justify-between gap-3"><div><div className="text-[10px] font-extrabold tracking-[.16em] text-[#8c998e]">{editing ? "EDIT KATALOG" : "PRODUK BARU"}</div><h2 className="mt-1 text-lg font-black text-[#2b392f]">{editing ? "Ubah detail produk" : "Tambahkan produk ke toko"}</h2><p className="mt-1 text-[11px] text-[#97a197]">Nama produk dapat disimpan sebagai draft tanpa harga dan tanpa stok. Isi harga beli serta harga jual bersamaan sebelum menambahkan stok atau mengaktifkan barang di kasir.</p></div><button type="button" onClick={reset} className="mih-icon-btn"><X size={17}/></button></div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <label className="mih-label sm:col-span-2">Nama produk<input required value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="Contoh: Beras Ramos 5 kg" className="field mt-2"/></label>
                <label className="mih-label">Kode / barcode<input value={form.code} onChange={e=>setForm(f=>({...f,code:e.target.value}))} placeholder="Scan atau ketik kode" className="field mt-2"/></label>
                <label className="mih-label">Kategori barang<select required value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))} className="field mt-2"><option value="" disabled>Pilih kategori produk</option>{categoryOptions.map(c=><option key={c} value={c}>{c}</option>)}</select><span className="mt-1 block text-[9px] text-[#9aa49b]">Pilih salah satu kategori yang tersedia agar nama kategori tetap seragam.</span></label>
                <label className="mih-label">Harga jual (Rp)<input min="1" type="number" value={form.sell_price} onChange={e=>setForm(f=>({...f,sell_price:e.target.value}))} placeholder="0" className="field mt-2"/></label>
                <label className="mih-label">Harga beli / modal (Rp)<input min="1" type="number" value={form.cost_price} onChange={e=>setForm(f=>({...f,cost_price:e.target.value}))} placeholder="0" className="field mt-2"/></label>
                <label className="mih-label">Stok awal / saat ini<input min="0" step="0.001" type="number" disabled={Boolean(editing)} value={form.stock} onChange={e=>setForm(f=>({...f,stock:e.target.value}))} className="field mt-2 disabled:bg-[#f1f3ef]"/>{editing&&<span className="mt-1 block text-[9px] text-[#9aa49b]">Gunakan Stok opname untuk mengubah jumlah stok agar tercatat di kartu mutasi.</span>}</label>
                <label className="mih-label">Satuan produk<select required value={form.unit} onChange={e=>setForm(f=>({...f,unit:e.target.value}))} className="field mt-2">{[...new Set([...units,form.unit].filter(Boolean))].map(u=><option key={u} value={u}>{u}</option>)}</select><span className="mt-1 block text-[9px] text-[#9aa49b]">Pilih satuan dasar stok dan harga produk. Barang yang dijual dengan satuan berbeda (misalnya telur per kg dan per butir) buat sebagai produk terpisah.</span></label>
                <label className="mih-label">Batas stok minimum<input min="0" type="number" value={form.min_stock} onChange={e=>setForm(f=>({...f,min_stock:e.target.value}))} className="field mt-2"/></label>
              </div>
              <div className={`mt-4 rounded-xl border p-3 text-[11px] ${formPriceInvalid ? "border-[#f0c9c3] bg-[#fff2ef] text-[#a34f47]" : formMargin !== null ? "border-[#d8eadb] bg-[#f1f8f1] text-[#477451]" : "border-[#e8ece6] bg-[#fafbf8] text-[#7d897e]"}`}>
                {formMargin === null ? <span>Selisih / keuntungan kotor per unit akan dihitung otomatis setelah harga beli dan harga jual diisi.</span> : formPriceInvalid ? <span><b>Harga tidak valid.</b> Harga beli lebih tinggi atau sama dengan harga jual. Selisih {money(formMargin)} per {form.unit}; perbaiki sebelum menyimpan.</span> : <span><b>Selisih / keuntungan kotor per {form.unit}:</b> {money(formMargin)}. Harga jual lebih tinggi daripada harga beli.</span>}
              </div>
              <div className="mt-5 flex flex-wrap gap-2"><button disabled={busy || formPriceInvalid} className="rounded-xl bg-[#234d35] px-5 py-3 text-xs font-extrabold text-white transition hover:bg-[#173d28] disabled:opacity-50">{busy ? "Menyimpan…" : editing ? "Simpan perubahan" : "Simpan produk"}</button><button type="button" onClick={reset} className="rounded-xl border border-[#e4e9e2] px-5 py-3 text-xs font-bold text-[#657267] hover:bg-[#f7f9f5]">Batal</button></div>
            </form>}
            <section className="mih-panel overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-[#eff2ed] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"><div><h2 className="text-sm font-extrabold text-[#2d3a31]">Daftar produk</h2><p className="mt-1 text-[10px] text-[#9aa49b]">{visible.length} dari {products.length} produk ditampilkan · {selectedProductIds.length} dipilih</p></div><div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">{role==="owner"&&<select aria-label="Filter status produk" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="field sm:min-w-[145px]"><option>Semua status</option><option>Aktif</option><option>Nonaktif</option></select>}<select aria-label="Filter kategori produk" value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} className="field sm:min-w-[190px]"><option>Semua kategori</option>{categoryOptions.map(c=><option key={c} value={c}>{c}</option>)}</select><div className="relative w-full sm:w-[260px]"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9ba69c]"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama, kode..." className="field pl-9"/></div></div></div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eff2ed] bg-[#fbfcf9] px-4 py-3"><label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-bold text-[#536357]"><input type="checkbox" checked={allVisibleSelected} onChange={toggleVisibleSelection} className="h-4 w-4 accent-[#315d3d]"/><span>Pilih semua yang tampil ({visible.length})</span></label><div className="flex flex-wrap gap-2"><button type="button" disabled={!selectedProductIds.length||busy} onClick={()=>bulkSetProductStatus(true)} className="rounded-lg bg-[#eaf5ed] px-3 py-2 text-[10px] font-extrabold text-[#438255] disabled:cursor-not-allowed disabled:opacity-40">Aktifkan dipilih</button><button type="button" disabled={!selectedProductIds.length||busy} onClick={()=>bulkSetProductStatus(false)} className="rounded-lg bg-[#f0f1ef] px-3 py-2 text-[10px] font-extrabold text-[#687368] disabled:cursor-not-allowed disabled:opacity-40">Nonaktifkan dipilih</button><button type="button" disabled={!selectedProductIds.length||busy} onClick={()=>setSelectedProductIds([])} className="rounded-lg border border-[#e4e9e2] bg-white px-3 py-2 text-[10px] font-bold text-[#7a877b] disabled:cursor-not-allowed disabled:opacity-40">Batal pilih</button></div>{selectedProductIds.length>0&&<p className="w-full text-[10px] leading-5 text-[#718074]">Dipilih: {selectedProductIds.length} produk{selectedMissingPrices.length>0?` · ${selectedMissingPrices.length} belum lengkap harga dan tidak dapat diaktifkan`:""}</p>}{error&&<p role="alert" className="w-full rounded-lg bg-[#fff1ef] px-3 py-2 text-[11px] font-semibold text-[#a34f47]">{error}</p>}{notice&&<p role="status" className="w-full rounded-lg bg-[#edf7ef] px-3 py-2 text-[11px] font-semibold text-[#477451]">{notice}</p>}</div><div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[800px] text-left"><thead className="bg-[#fafbf8] text-[9px] font-extrabold uppercase tracking-[.14em] text-[#9aa49b]"><tr><th className="w-12 px-4 py-4"><input aria-label="Pilih semua produk yang tampil" type="checkbox" checked={allVisibleSelected} onChange={toggleVisibleSelection} className="h-4 w-4 accent-[#315d3d]"/></th><th className="px-5 py-4">Nama produk</th><th className="py-4">Kategori</th><th className="py-4">Stok</th>{role==="owner"&&<th className="py-4">Harga modal</th>}<th className="py-4">Harga jual</th><th className="py-4">Selisih / unit</th><th className="py-4">Status</th>{role==="owner"&&<th className="px-5 py-4">Aksi</th>}</tr></thead><tbody>{visible.map(p=><tr key={p.id} className="border-t border-[#f0f2ed] transition hover:bg-[#fbfcf9]"><td className="px-4 py-4"><input aria-label={`Pilih ${p.name}`} type="checkbox" checked={selectedProductIds.includes(p.id)} onChange={()=>toggleProductSelection(p.id)} className="h-4 w-4 accent-[#315d3d]"/></td><td className="px-5 py-4"><div className="font-bold text-[12px] text-[#3b493e]">{p.name}</div><div className="mt-1 text-[10px] text-[#a0aaa1]">{p.code || "Tanpa kode"} · {p.unit}</div></td><td className="text-[11px] text-[#78857a]">{p.category}</td><td><span className={`rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold ${p.stock<=p.min_stock?"bg-[#fff3df] text-[#b17a24]":"bg-[#f0f4ef] text-[#5d705f]"}`}>{p.stock} {p.unit}</span></td>{role==="owner"&&<td className="text-[11px] text-[#78857a]">{money(p.cost_price||0)}</td>}<td className="text-[11px] font-extrabold text-[#3d4b40]">{money(p.sell_price)}</td><td className={`text-[11px] font-extrabold ${p.cost_price != null && p.sell_price != null && Number(p.cost_price) >= Number(p.sell_price) ? "text-[#b14f45]" : "text-[#477451]"}`}>{p.cost_price == null || p.sell_price == null ? "Belum lengkap" : money(Number(p.sell_price)-Number(p.cost_price))}{p.cost_price != null && p.sell_price != null && Number(p.cost_price) >= Number(p.sell_price) ? " · RUGI" : ""}</td><td><span className={`rounded-full px-2.5 py-1 text-[9px] font-extrabold ${p.is_active?"bg-[#eaf5ed] text-[#438255]":"bg-[#f0f1ef] text-[#879087]"}`}>{p.is_active?"Aktif":"Nonaktif"}</span></td>{role==="owner"&&<td className="px-5"><div className="flex items-center gap-3"><button onClick={()=>edit(p)} className="text-[#477451] hover:text-[#244f32]" title="Ubah"><Pencil size={15}/></button><button disabled={busy} onClick={()=>toggle(p)} className="text-[#9aa49b] hover:text-[#b14f45]" title={p.is_active?"Nonaktifkan":"Aktifkan"}><Settings2 size={16}/></button></div></td>}</tr>)}</tbody></table></div>
              <div className="mih-mobile-product-list md:hidden">{visible.map((p,index)=><article key={p.id} className="mih-mobile-product-card"><div className="flex items-start gap-3"><input aria-label={`Pilih ${p.name}`} type="checkbox" checked={selectedProductIds.includes(p.id)} onChange={()=>toggleProductSelection(p.id)} className="mt-2 h-4 w-4 shrink-0 accent-[#315d3d]"/><span className={"mih-catalog-icon mih-product-symbol-"+(index%5)}><Package size={19}/></span><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="text-[12px] font-extrabold leading-5 text-[#39473c]">{p.name}</div><div className="mt-1 text-[10px] text-[#9aa49b]">{p.code || "Tanpa kode"} · {p.category}</div></div><span className={"shrink-0 rounded-full px-2.5 py-1 text-[9px] font-extrabold "+(p.is_active?"bg-[#eaf5ed] text-[#438255]":"bg-[#f0f1ef] text-[#879087]")}>{p.is_active?"Aktif":"Nonaktif"}</span></div></div></div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"><div><div className="text-[9px] text-[#9aa49b]">Stok</div><div className="mt-1 text-[11px] font-extrabold text-[#465448]">{p.stock} {p.unit}</div></div>{role==="owner"&&<div><div className="text-[9px] text-[#9aa49b]">Modal</div><div className="mt-1 text-[10px] font-bold text-[#78857a]">{money(p.cost_price||0)}</div></div>}<div><div className="text-[9px] text-[#9aa49b]">Harga jual</div><div className="mt-1 text-[10px] font-extrabold text-[#465448]">{money(p.sell_price)}</div></div><div><div className="text-[9px] text-[#9aa49b]">Selisih / unit</div><div className={`mt-1 text-[10px] font-extrabold ${p.cost_price != null && p.sell_price != null && Number(p.cost_price) >= Number(p.sell_price) ? "text-[#b14f45]" : "text-[#477451]"}`}>{p.cost_price == null || p.sell_price == null ? "Belum lengkap" : money(Number(p.sell_price)-Number(p.cost_price))}</div></div></div>{role==="owner"&&<div className="mt-3 flex gap-4 border-t border-[#f0f2ed] pt-3"><button onClick={()=>edit(p)} className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#477451]"><Pencil size={13}/>Ubah</button><button disabled={busy} onClick={()=>toggle(p)} className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#8c968d]"><Settings2 size={13}/>{p.is_active?"Nonaktifkan":"Aktifkan"}</button></div>}</article>)}</div>
              {visible.length===0&&<div className="px-5 py-16 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f1f4ef] text-[#89978a]"><Package size={21}/></div><div className="mt-3 text-xs font-bold text-[#536157]">{search ? "Produk tidak ditemukan" : "Belum ada produk"}</div><p className="mt-1 text-[10px] text-[#9aa49b]">{search ? "Coba kata kunci yang berbeda." : "Tambahkan produk pertama ke katalog toko."}</p></div>}
            </section>
          </> : tab === "cashier" ? <CashierView session={session} storeId={storeId} /> : tab === "expenses" ? <ExpensesView session={session} storeId={storeId} /> : tab === "purchases" ? <PurchasesView session={session} storeId={storeId} /> : tab === "cashsession" ? <CashSessionView session={session} storeId={storeId} role={role} /> : tab === "cashbook" ? <CashbookView session={session} storeId={storeId} role={role} /> : tab === "reports" ? <ReportsView session={session} storeId={storeId} /> : tab === "inventory" ? <InventoryView session={session} storeId={storeId} /> : tab === "debts" ? <DebtSettlementView session={session} storeId={storeId} /> : tab === "sales" ? <SalesHistoryView session={session} storeId={storeId} /> : <ContactsView session={session} storeId={storeId} kind={tab} role={role} />}
          {error && <div className="mt-4 rounded-xl border border-[#f0d4d0] bg-[#fff4f2] p-3 text-xs font-medium text-[#a34f47]">{error}</div>}
          {notice && <div className="mt-4 rounded-xl border border-[#d8eadb] bg-[#f1f8f1] p-3 text-xs font-semibold text-[#477451]">{notice}</div>}
          <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[#e9ede7] pt-5 text-[10px] text-[#a0aaa1]"><span>© WARUNG MIH · Ruang usaha digital</span><span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#35a66b]"/>Tersambung ke cloud</span></footer>
        </main>
      </div>
      <nav className="mih-mobile-nav fixed inset-x-0 bottom-0 z-30 flex gap-1 overflow-x-auto border-t border-[#e8ece6] bg-white/95 p-2 backdrop-blur-xl lg:hidden">{nav.map(n=>{const Icon=n.icon;return <button key={n.id} onClick={()=>go(n.id)} className={`flex min-w-[64px] shrink-0 flex-col items-center gap-1 rounded-xl py-2 text-[9px] font-extrabold ${tab===n.id?"text-[#315d3d]":"text-[#9aa49b]"}`}><Icon size={19}/>{n.label}</button>;})}</nav>
    </div>
  );
}
