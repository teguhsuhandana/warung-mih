# WARUNG MIH

Aplikasi manajemen toko: fondasi web React/Vite, autentikasi Supabase, workspace produk, dan pipeline build Android.

## Status 27 Desember 2026

### Sudah masuk repository
- Fondasi React + Vite + TypeScript + Tailwind.
- Login/registrasi Supabase dan onboarding toko.
- Workspace daftar/tambah/edit/nonaktifkan produk dengan data Supabase.
- Manifest PWA.
- GitHub Actions untuk build/deploy web dan build debug APK Android.

### Backend
- Supabase project: `warung-mih`, Singapore, ACTIVE_HEALTHY.
- 17 tabel publik; RLS aktif pada semua tabel.
- RPC checkout atomik `public.checkout_sale(...)`.
- Security Advisor terakhir: 0 temuan keamanan.
- Belum ada data toko/produk/transaksi nyata.

### Belum selesai / belum terverifikasi
- Build web: workflow baru dipicu, hasil belum tersedia.
- Deploy web: menunggu workflow dan konfigurasi GitHub Pages.
- APK: workflow build debug baru dipicu; belum ada APK terverifikasi.
- POS transaksi, pembelian, retur, kas, hutang, dan laporan belum terimplementasi penuh.
- Belum dilakukan tes login, CRUD produk, checkout, dan role secara end-to-end.

## Links
- Repository: https://github.com/teguhsuhandana/warung-mih
- Supabase: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn
- Tabel: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn/editor
- SQL Editor: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn/sql/new
- Actions: https://github.com/teguhsuhandana/warung-mih/actions

## Security
Gunakan publishable key di client dan RLS. Jangan pernah memasukkan service_role/secret key ke web atau APK.