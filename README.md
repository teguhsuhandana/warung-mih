# WARUNG MIH

Aplikasi kasir dan manajemen toko untuk pemilik serta kasir. Web dan Android memakai satu backend Supabase.

## Repository dan layanan

- Repository: https://github.com/teguhsuhandana/warung-mih
- Web: https://teguhsuhandana.github.io/warung-mih/
- Supabase: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn
- GitHub Actions: https://github.com/teguhsuhandana/warung-mih/actions

## Fitur yang sudah ada di kode

- Login/registrasi Supabase dan onboarding toko.
- Workspace owner dan navigasi berdasarkan peran.
- Produk & stok: tambah, ubah, nonaktifkan, pencarian, kategori, filter kategori, impor CSV/Excel.
- Harga beli dan harga jual wajib lebih dari Rp0. Stok awal dicatat ke mutasi stok.
- Kasir dan checkout melalui RPC transaksi atomik.
- Pelanggan, pemasok, pembelian, pengeluaran, buku kas, laporan, stok opname, piutang/utang, riwayat penjualan, retur dan pembatalan penjualan.
- PWA dan pipeline build Android debug APK.

## Aturan katalog dan stok

- Produk tidak dapat dibuat atau diubah dengan harga beli atau harga jual nol/kosong.
- Aturan harga ditegakkan di UI dan database (constraint tabel serta fungsi RPC).
- Kategori utama tersedia sebagai saran; owner juga dapat mengetik kategori baru.
- Produk dapat difilter berdasarkan kategori.
- Data contoh katalog tidak dimasukkan otomatis. Harga dan stok harus berasal dari input/pemeriksaan pemilik toko.

## Status build terverifikasi (27 Desember 2026)

Commit `74fce6c1a444845768535633f16222493ac84f9f`:
- Build web: berhasil.
- Deploy GitHub Pages: berhasil.
- Build debug APK Android: berhasil.
- Artefak APK: `WARUNG-MIH-debug-APK` pada workflow run https://github.com/teguhsuhandana/warung-mih/actions/runs/52048778034

Perubahan lanjutan untuk input kategori bebas, filter kategori, validasi harga form, dan constraint harga database sudah dikirim ke branch `main`. Build/deploy commit lanjutan sedang diverifikasi melalui GitHub Actions.

## Batas verifikasi

Build berhasil tidak sama dengan uji perangkat. Hal berikut masih perlu diuji langsung sebelum dipakai operasional:
- Instalasi APK di perangkat Android dan uji login.
- Alur end-to-end: produk, pembelian/penerimaan stok, checkout, pembayaran, retur, buku kas, dan laporan.
- Pemisahan akses owner dan kasir dengan dua akun/peran berbeda.
- Backup dan pemulihan data serta prosedur tutup kasir.

Database saat ini belum diisi daftar produk dan transaksi nyata. Jangan gunakan angka atau harga contoh sebagai data toko.

## Keamanan

Gunakan publishable key pada aplikasi client. Jangan pernah memasukkan `service_role` atau secret key ke web maupun APK. RLS harus tetap aktif pada semua tabel yang dapat diakses melalui Data API.
