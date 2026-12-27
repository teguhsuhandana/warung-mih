# Implementasi Tahap 1–6 WARUNG MIH
Tanggal pembaruan: 27 Desember 2026

## 1. Migrasi katalog 544 barang — menunggu sumber lengkap
Catatan percakapan sebelumnya menyebut master berisi 544 entri dalam kategori A–T. Nama barang dan sebagian harga beli tersedia, tetapi harga jual hanya tersedia untuk sebagian kecil dan stok awal tidak lengkap. Syarat pemilik toko: barang harus memiliki harga beli dan harga jual yang benar sebelum masuk stok siap jual.

Karena teks lengkap 544 entri tidak tersedia dalam sumber file/repository yang dapat dibaca pada sesi implementasi ini, daftar tersebut belum dimasukkan. Jangan mengganti kekosongan data dengan harga, satuan, atau stok perkiraan. Untuk menyelesaikan tahap ini, sumber katalog asli perlu diunggah ulang sebagai XLSX/CSV/TXT atau ditempel kembali.

## 2. Pemisahan data uji — diterapkan
Migrasi database menambahkan penanda `is_test_data` dan trigger untuk produk, penjualan, retur, mutasi kas, dan mutasi stok.

Hasil backfill:
- 36 produk berkode `UJI-` ditandai sebagai data uji.
- 10 penjualan yang seluruh itemnya berasal dari produk `UJI-` ditandai sebagai data uji.
- 7 mutasi kas terkait ditandai sebagai data uji.
- 68 mutasi stok terkait ditandai sebagai data uji.
- Tidak ada baris yang dihapus.

Layar kasir, produk, pembelian, stok opname, riwayat penjualan, piutang, laporan, buku kas, dan saldo sesi kasir sekarang mengecualikan data uji dari tampilan operasional. Data uji tetap tersimpan untuk audit.

## 3. Audit akses owner/kasir — sebagian selesai
- Navigasi aplikasi membatasi modul administrasi untuk owner.
- Kebijakan tulis langsung untuk `sales`, `sale_items`, `sale_returns`, `sale_return_items`, dan `debt_payments` dihapus. Penulisan ledger tersebut harus melalui RPC tervalidasi.
- Helper akses memvalidasi owner aktif; pengujian klaim owner berhasil.
- Belum ada anggota dengan role cashier pada toko saat audit (anggota yang terdaftar hanya owner). Uji login end-to-end menggunakan akun kasir nyata tetap diperlukan; jangan membuat akun palsu atau mengubah role owner permanen.

## 4. Audit retur dan pembatalan — penguatan database diterapkan
- Batas total refund sekarang dihitung terhadap pembayaran bersih yang diterima setelah kembalian, bukan nilai uang yang diserahkan sebelum kembalian.
- Pengujian database untuk menolak refund melebihi pembayaran bersih berhasil; baris uji tidak tertinggal.
- RPC retur tetap membatasi retur ke item transaksi yang benar, jumlah yang belum diretur, dan hanya owner.
- RPC void hanya owner, wajib alasan, tidak menghapus transaksi, memulihkan stok, dan membalik penerimaan kas fisik saja.
- Belum ada transaksi retur nyata di database pada saat audit, sehingga alur retur penuh belum bisa dianggap lulus uji perangkat.

## 5. Leaked password protection — terblokir oleh paket Supabase Free
Organisasi Supabase proyek ini terdeteksi menggunakan paket Free. Dokumentasi Supabase menyatakan pemeriksaan kata sandi bocor HaveIBeenPwned tersedia pada Pro ke atas. Peringatan Security Advisor masih aktif dan belum bisa dinyatakan selesai.

Fallback yang tersedia pada Free:
- Authentication → Sign In / Providers → Email.
- Atur panjang password minimum minimal 8 karakter; gunakan panjang lebih besar bila sesuai.
- Wajibkan kombinasi karakter yang lebih kuat bila opsi tersedia.

Mengaktifkan pemeriksaan kata sandi bocor memerlukan upgrade ke Pro atau lebih tinggi. Jangan menganggap pengaturan sudah aktif sebelum Security Advisor mengonfirmasi.

## 6. APK release bertanda tangan — pipeline siap, menunggu kunci pemilik
Workflow manual `.github/workflows/android-release.yml` sudah disiapkan. Workflow membutuhkan empat GitHub Actions secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Panduan pembuatan keystore dan pengisian secrets ada di [ANDROID-RELEASE-KEYSTORE.md](ANDROID-RELEASE-KEYSTORE.md).

Kunci distribusi harus dibuat dan disimpan oleh pemilik. Jangan pernah mengirim JKS atau password melalui chat atau commit. APK release belum dibuat sampai secrets tersedia dan workflow sukses.
