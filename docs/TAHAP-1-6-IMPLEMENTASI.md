# Implementasi Tahap 1–6 WARUNG MIH
Pembaruan: 27 Desember 2026

## 1. Migrasi katalog 544 barang — menunggu file sumber
Master sebelumnya disebut berisi 544 entri dalam kategori A–T. Sebagian harga beli tersedia, harga jual hanya tersedia untuk sebagian kecil, dan stok awal tidak lengkap. Aturan pemilik: barang hanya boleh masuk stok siap jual jika harga beli dan harga jual yang benar sudah terverifikasi.

Teks lengkap 544 entri tidak tersedia pada file/repository yang dapat dibaca dalam sesi pengerjaan ini. Karena itu daftar belum diimpor. Mohon unggah ulang sumber katalog asli sebagai XLSX/CSV/TXT atau tempelkan kembali. Jangan mengarang harga, satuan, atau stok yang hilang.

## 2. Pemisahan data uji — diterapkan dan diverifikasi
Kolom `is_test_data` dan trigger database memisahkan data uji dari operasional:
- 36 produk berkode `UJI-` ditandai sebagai data uji.
- 10 transaksi yang seluruh itemnya memakai produk `UJI-` ditandai sebagai data uji.
- 7 mutasi kas dan 68 mutasi stok terkait ditandai.
- Tidak ada produk, transaksi, atau mutasi uji yang dihapus.
- Produk, kasir, pembelian, stok opname, riwayat penjualan, piutang, laporan, buku kas, dan saldo sesi kasir mengecualikan data uji.

Hasil audit: 0 produk operasional dan 0 penjualan operasional. Data uji tetap tersimpan untuk audit. Enam mutasi kas historis tanpa tautan sesi tidak diubah.

## 3. Pemisahan owner/kasir — hardening database diterapkan
- Kasir tidak dapat membaca kolom harga modal melalui RPC katalog kasir.
- Kasir tidak dapat membaca kas, sesi kasir, piutang, pembelian, pengeluaran, supplier, retur, laporan, atau mutasi stok owner.
- Kasir hanya dapat membaca transaksi penjualan miliknya sendiri.
- Penulisan sales, sale_items, retur, return items, debt payments, dan stock movements langsung diblokir; perubahan harus melalui RPC tervalidasi.
- Kasir mendapat endpoint minimal untuk mengetahui apakah sesi kasir sedang terbuka, tanpa membuka saldo/modal kas.
- Uji RLS dijalankan dengan mengubah role owner menjadi cashier hanya di dalam transaksi uji, lalu rollback. Hasil: akses katalog dasar 0, katalog operasional 0 (karena semua produk masih UJI), transaksi milik sendiri terlihat, data kas/owner tidak terlihat, dan RPC owner ditolak.
- Setelah rollback, anggota toko tetap 1 owner dan 0 cashier.

Uji login memakai akun kasir kedua yang nyata masih menunggu akun tersebut dibuat.

## 4. Retur dan pembatalan — perbaikan serta uji database lulus
- Batas refund kumulatif dihitung terhadap pembayaran bersih setelah kembalian, bukan uang yang diserahkan sebelum kembalian.
- Uji refund yang melebihi pembayaran bersih ditolak dan tidak meninggalkan baris.
- Uji transaksi terkontrol berhasil untuk retur tunai penuh, pembatalan tunai, dan pembatalan QRIS.
- Retur tunai mengembalikan stok dan membuat arus kas keluar sesuai nilai refund.
- Void tunai memulihkan stok dan membalik penerimaan kas fisik.
- Void QRIS memulihkan stok tanpa membuat mutasi kas fisik.
- Bug constraint yang menolak movement type `sale_void` sudah diperbaiki.
- Seluruh transaksi pengujian dijalankan dalam transaksi database dan di-rollback. Verifikasi setelahnya: tidak ada sales/retur/mutasi uji yang tertinggal dan stok produk uji kembali ke nilai awal.
- Retur nyata di toko masih 0; uji perangkat langsung tetap diperlukan.

## 5. Leaked password protection — terblokir paket Supabase Free
Organisasi Supabase proyek terdeteksi menggunakan paket Free. Dokumentasi Supabase menyatakan leaked-password protection HaveIBeenPwned hanya tersedia pada Pro ke atas. Peringatan Security Advisor tetap aktif dan belum boleh dinyatakan selesai.

Fallback yang dapat diatur pada Auth settings:
- Minimum password minimal 8 karakter; lebih panjang lebih baik.
- Wajibkan kombinasi huruf besar, huruf kecil, angka, dan simbol bila tersedia.

Dokumentasi resmi: https://supabase.com/docs/guides/auth/password-security

Pengaturan Auth belum diubah dari koneksi yang tersedia; pemilik perlu meninjau dashboard. Untuk mengaktifkan pemeriksaan kata sandi bocor, organisasi perlu upgrade ke Pro atau lebih tinggi.

## 6. APK release bertanda tangan — workflow siap, menunggu kunci owner
Workflow manual `.github/workflows/android-release.yml` sudah aktif. Sebelum dijalankan, owner harus membuat keystore sendiri dan menyimpan empat GitHub Actions secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Panduan: [ANDROID-RELEASE-KEYSTORE.md](ANDROID-RELEASE-KEYSTORE.md)

Workflow akan membangun APK release, zipalign, menandatangani, memverifikasi tanda tangan, dan membuat checksum SHA-256. APK release belum tersedia sampai secrets diisi dan workflow berhasil. Jangan pernah mengirim file JKS atau password melalui chat atau commit.
