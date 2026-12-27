# WARUNG MIH

Aplikasi kasir dan manajemen toko untuk pemilik serta kasir. Web dan Android memakai satu backend Supabase.

## Repository dan layanan

- Repository: https://github.com/teguhsuhandana/warung-mih
- Web: https://teguhsuhandana.github.io/warung-mih/
- Supabase: https://supabase.com/dashboard/project/yjytbryyqxkuwjqlzgdn
- GitHub Actions: https://github.com/teguhsuhandana/warung-mih/actions

## Fitur aplikasi

- Login/registrasi Supabase dan onboarding toko.
- Workspace owner dan navigasi berdasarkan peran.
- Produk & stok: tambah, ubah, nonaktifkan, pencarian, kategori, filter kategori, impor CSV/Excel.
- Harga beli dan harga jual wajib lebih dari Rp0. Stok awal dicatat ke mutasi stok.
- Kasir dan checkout melalui RPC transaksi atomik.
- Pelanggan, pemasok, pembelian, pengeluaran, buku kas, laporan, stok opname, piutang/utang, riwayat penjualan, retur dan pembatalan penjualan.
- Sesi kasir: buka/tutup sesi, saldo awal, estimasi kas, selisih kas; transaksi kas fisik wajib terhubung ke sesi terbuka.
- PWA dan pipeline build Android debug APK.

## Aturan katalog dan stok

- Produk tidak dapat dibuat atau diubah dengan harga beli atau harga jual nol/kosong.
- Aturan harga ditegakkan di UI dan database.
- Kategori utama tersedia sebagai saran; owner juga dapat mengetik kategori baru.
- Produk dapat difilter berdasarkan kategori.
- Jangan menganggap produk berkode `UJI-` sebagai data operasional: itu adalah data simulasi pengujian. Harga beli, harga jual, dan stoknya harus diverifikasi serta diganti pemilik toko sebelum transaksi nyata.
- Daftar master 544 barang yang pernah diberikan pengguna belum seluruhnya diimpor. Data yang belum memiliki harga beli dan harga jual terverifikasi tidak boleh dimasukkan sebagai stok siap jual.

## Status terverifikasi — 27 Desember 2026

Commit utama terakhir: `f0be5fbaeed0ff0a6710123e0035ffe82a96aa8b`.

- Build web dan deploy GitHub Pages pada workflow sebelumnya berhasil.
- Build debug APK Android terbaru berhasil pada workflow run [52061289266](https://github.com/teguhsuhandana/warung-mih/actions/runs/52061289266).
- Artefak `WARUNG-MIH-debug-APK` tersedia selama 14 hari sejak 27 Desember 2026: buka halaman workflow run di atas, lalu unduh dari bagian Artifacts.
- Audit database terakhir: 36 produk aktif, 0 produk dengan harga beli/jual tidak valid, 10 transaksi penjualan, 0 retur, 1 sesi kasir terbuka, 1 anggota toko (owner).
- Terdapat 6 mutasi kas historis tanpa tautan sesi. Data historis tersebut tidak otomatis dipasangkan ke sesi baru agar rekonsiliasi tidak mengubah catatan lama.
- Terdapat satu peringatan keamanan Supabase: perlindungan kata sandi bocor belum diaktifkan.

## Batas verifikasi dan pekerjaan berikutnya

Build berhasil tidak sama dengan uji semua perangkat dan semua alur. Sebelum operasional penuh:
1. Ganti atau verifikasi seluruh harga dan stok produk simulasi `UJI-`.
2. Selesaikan impor katalog master 544 barang; harga/stock yang tidak diketahui tetap kosong dan tidak boleh dianggap sebagai data nyata.
3. Uji akun kasir terpisah dari owner untuk memastikan batas akses.
4. Uji alur retur dan pembatalan, termasuk dampaknya ke stok, piutang, kas, dan laporan.
5. Aktifkan leaked password protection pada pengaturan Supabase Auth.
6. Siapkan prosedur backup dan pemulihan data.

## Keamanan

Gunakan publishable key pada aplikasi client. Jangan pernah memasukkan `service_role` atau secret key ke web maupun APK. RLS harus tetap aktif pada semua tabel yang dapat diakses melalui Data API.
