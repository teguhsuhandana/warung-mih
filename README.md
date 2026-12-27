# WARUNG MIH

Aplikasi operasional toko kelontong: web dashboard/POS dan Android, memakai satu backend Supabase.

## Status aktual — 27 Desember 2026

- Backend Supabase: project `warung-mih`, region Singapore, status ACTIVE_HEALTHY.
- Database: 17 tabel publik; RLS aktif pada seluruh 17 tabel.
- Data operasional: masih kosong (belum ada toko, produk, atau transaksi).
- RPC checkout atomik: tersedia sebagai `public.checkout_sale(...)`, wrapper SECURITY INVOKER; implementasi internal berada di schema `private`.
- Security Advisor: tidak ada temuan keamanan saat pemeriksaan terakhir.
- Frontend web: belum dipublikasikan dan belum lulus build/test.
- APK Android: belum dibangun atau diuji.
- Repository ini baru mulai diisi; jangan menganggap aplikasi siap produksi.

## Tautan
- Supabase: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn
- Database tables: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn/editor
- SQL Editor: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn/sql/new

## Prinsip
Tidak ada data penjualan/profit contoh. Angka dashboard harus berasal dari transaksi nyata. Jangan menaruh Supabase service_role/secret key di browser atau APK.