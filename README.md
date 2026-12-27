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
- Hak akses owner/kasir diperketat: kasir tidak dapat membaca harga modal, data kas, piutang, retur, pembelian, atau laporan owner. Kasir hanya dapat membaca katalog aman dan transaksi miliknya sendiri.
- PWA dan pipeline build Android debug APK serta workflow APK release bertanda tangan.

## Aturan katalog dan stok

- Produk tidak dapat dibuat atau diubah dengan harga beli atau harga jual nol/kosong.
- Aturan harga ditegakkan di UI dan database.
- Kategori utama tersedia sebagai saran; owner juga dapat mengetik kategori baru.
- Produk dapat difilter berdasarkan kategori.
- Produk berkode `UJI-` adalah data simulasi. Semua produk dan transaksi uji diberi penanda `is_test_data`, dipisahkan dari laporan dan layar operasional, tetapi tidak dihapus.
- Daftar master 544 barang belum seluruhnya diimpor. Harga jual dan stok yang tidak tersedia tidak boleh dikarang atau dipakai sebagai stok siap jual.

## Status audit database — 27 Desember 2026

- 36 produk uji dan 10 transaksi uji sudah ditandai sebagai data uji.
- 7 mutasi kas dan 68 mutasi stok terkait data uji juga ditandai.
- Jumlah produk operasional saat ini: 0. Jumlah penjualan operasional saat ini: 0.
- Retur tersimpan: 0. Sesi kasir terbuka: 1.
- Anggota toko terdaftar: 1 owner, 0 kasir.
- Enam mutasi kas historis tanpa tautan sesi tidak diubah.
- Uji RLS sementara untuk role cashier berhasil: tidak dapat membaca harga modal/katalog dasar, kas, sesi kasir, piutang, stok ledger, dan data owner; hanya dapat melihat transaksi miliknya. Perubahan role pengujian di-rollback dan anggota toko tetap owner.
- Uji transaksi database terkontrol untuk retur tunai, void tunai, dan void QRIS berhasil; seluruh data uji transaksi di-rollback dan saldo stok kembali ke nilai awal.
- Security Advisor: satu peringatan tersisa, yaitu leaked-password protection yang belum aktif. Security Definer View dan health lints sudah bersih.

## Status build dan distribusi Android

- APK debug sebelumnya berhasil dibangun pada workflow [52061289266](https://github.com/teguhsuhandana/warung-mih/actions/runs/52061289266).
- Workflow release manual tersedia: [Build signed WARUNG MIH Android release APK](.github/workflows/android-release.yml).
- APK release belum dibuat. Workflow membutuhkan keystore milik owner dan empat GitHub Actions secrets. Ikuti [panduan keystore](docs/ANDROID-RELEASE-KEYSTORE.md).
- Jangan pernah mengunggah file JKS atau password ke repository/chat. Simpan kunci distribusi di tempat aman.

## Pekerjaan yang masih menunggu

1. Impor katalog master 544 barang setelah file asli diunggah ulang; harga dan stok kosong tetap menunggu verifikasi.
2. Uji login end-to-end memakai akun kasir kedua yang nyata. Saat ini toko belum memiliki anggota kasir.
3. Aktifkan password strength settings pada Supabase Auth. Leaked-password protection memerlukan paket Pro atau lebih tinggi; organisasi proyek saat ini Free.
4. Buat APK release setelah owner menyiapkan keystore dan secrets.
5. Siapkan prosedur backup dan pemulihan data, lalu uji pemulihannya.

## Keamanan

Gunakan publishable key pada aplikasi client. Jangan pernah memasukkan `service_role` atau secret key ke web maupun APK. Pertahankan RLS untuk semua tabel yang dapat diakses melalui Data API.
