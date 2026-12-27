import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Search, Pencil, Phone, MapPin, Users, Truck } from "lucide-react";
import { api, type SupabaseSession } from "../lib/supabase";

type Kind = "customers" | "suppliers";
type Contact = { id: string; name: string; phone: string | null; address: string | null; notes: string | null };
type Props = { session: SupabaseSession; storeId: string; kind: Kind; role: string };
const empty = { name: "", phone: "", address: "", notes: "" };

export default function ContactsView({ session, storeId, kind, role }: Props) {
  const [rows, setRows] = useState<Contact[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const table = kind === "customers" ? "customers" : "suppliers";
  const title = kind === "customers" ? "Pelanggan" : "Pemasok";
  const Icon = kind === "customers" ? Users : Truck;

  const load = useCallback(async () => {
    const data = await api<Contact[]>(table, { token: session.access_token, query: "select=id,name,phone,address,notes&store_id=eq." + storeId + "&order=name.asc" });
    setRows(data);
  }, [table, session.access_token, storeId]);
  useEffect(() => { load().catch(e => setError(e.message)); }, [load]);

  function reset() { setForm(empty); setEditing(null); setShowForm(false); }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setBusy(true); setError("");
    const payload = { store_id: storeId, name: form.name.trim(), phone: form.phone.trim() || null, address: form.address.trim() || null, notes: form.notes.trim() || null };
    try {
      if (editing) await api(table, { token: session.access_token, method: "PATCH", query: "id=eq." + editing + "&store_id=eq." + storeId, body: payload, prefer: "return=minimal" });
      else await api(table, { token: session.access_token, method: "POST", body: payload, prefer: "return=minimal" });
      reset(); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan data."); }
    finally { setBusy(false); }
  }
  const visible = rows.filter(r => (r.name + " " + (r.phone || "") + " " + (r.address || "")).toLowerCase().includes(search.toLowerCase()));

  return <section>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><div className="text-[10px] font-extrabold tracking-[.18em] text-[#8a978d]">DATA MASTER TOKO</div><h1 className="mt-1 text-[27px] font-black text-[#26352b] sm:text-[32px]">{title}</h1><p className="mt-1 text-xs text-[#929d93]">{kind === "customers" ? "Data pelanggan untuk transaksi dan pencatatan kasbon." : "Daftar pemasok dan informasi kontak."}</p></div>{role === "owner" && <button onClick={() => { setForm(empty); setEditing(null); setShowForm(!showForm); }} className="inline-flex items-center gap-2 rounded-xl bg-[#234d35] px-4 py-3 text-xs font-extrabold text-white"><Plus size={16} /> Tambah {title}</button>}</div>
    {showForm && <form onSubmit={save} className="mih-panel mb-5 p-5"><h2 className="mb-4 text-sm font-extrabold text-[#2d3a31]">{editing ? "Ubah data" : "Data " + title + " baru"}</h2><div className="grid gap-3 sm:grid-cols-2">
      <label className="mih-label">Nama<input required className="field mt-2" value={form.name} onChange={e => setForm(v => ({ ...v, name: e.target.value }))} /></label>
      <label className="mih-label">Nomor telepon<input className="field mt-2" value={form.phone} onChange={e => setForm(v => ({ ...v, phone: e.target.value }))} /></label>
      <label className="mih-label sm:col-span-2">Alamat<input className="field mt-2" value={form.address} onChange={e => setForm(v => ({ ...v, address: e.target.value }))} /></label>
      <label className="mih-label sm:col-span-2">Catatan<textarea className="field mt-2 min-h-20" value={form.notes} onChange={e => setForm(v => ({ ...v, notes: e.target.value }))} /></label>
    </div><div className="mt-4 flex gap-2"><button disabled={busy} className="rounded-xl bg-[#234d35] px-5 py-3 text-xs font-extrabold text-white">{busy ? "Menyimpan..." : "Simpan"}</button><button type="button" onClick={reset} className="rounded-xl border px-5 py-3 text-xs font-bold">Batal</button></div></form>}
    <div className="mih-panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div><h2 className="text-sm font-extrabold">Daftar {title.toLowerCase()}</h2><p className="mt-1 text-[10px] text-[#9aa49b]">{rows.length} data tersimpan di cloud</p></div><div className="relative w-full sm:max-w-[300px]"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9ba69c]" /><input className="field pl-9" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama atau nomor..." /></div></div>
    {visible.length ? <div className="divide-y">{visible.map(row => <article key={row.id} className="flex items-start justify-between gap-4 p-4"><div className="flex min-w-0 gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#eaf1eb] text-[#477451]"><Icon size={18} /></div><div className="min-w-0"><div className="text-[13px] font-extrabold text-[#39473c]">{row.name}</div>{row.phone && <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#78857a]"><Phone size={12} />{row.phone}</div>}{row.address && <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#929d93]"><MapPin size={12} />{row.address}</div>}{row.notes && <p className="mt-2 text-[11px] text-[#929d93]">{row.notes}</p>}</div></div>{role === "owner" && <button onClick={() => { setEditing(row.id); setForm({ name: row.name, phone: row.phone || "", address: row.address || "", notes: row.notes || "" }); setShowForm(true); }} className="rounded-lg p-2 text-[#477451]" title="Ubah"><Pencil size={16} /></button>}</article>)}</div> : <div className="px-5 py-14 text-center"><Icon size={24} className="mx-auto text-[#89978a]" /><div className="mt-3 text-xs font-bold">{search ? "Data tidak ditemukan" : "Belum ada data " + title.toLowerCase()}</div><p className="mt-1 text-[10px] text-[#9aa49b]">Tambahkan data sebenarnya; tidak ada data contoh.</p></div>}</div>
    {error && <div className="mt-4 rounded-xl border border-[#f0d4d0] bg-[#fff4f2] p-3 text-xs text-[#a34f47]">{error}</div>}
  </section>;
}