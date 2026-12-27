# Status Operasional WARUNG MIH
Tanggal audit: 27 Desember 2026

## Lingkungan
- Web: https://teguhsuhandana.github.io/warung-mih/
- Repository: https://github.com/teguhsuhandana/warung-mih
- Supabase project: yjytbryyqxkuwjqlzgdn
- Android package ID: id.warungmih.app

## Hasil audit database
| Pemeriksaan | Hasil |
|---|---:|
| Produk aktif | 36 |
| Produk dengan harga beli/jual tidak valid | 0 |
| Penjualan tersimpan | 10 |
| Retur | 0 |
| Sesi kasir terbuka | 1 |
| Anggota toko | 1 (owner) |
| Mutasi kas historis tanpa session_id | 6 |

Enam mutasi kas tanpa session_id adalah catatan historis. Jangan menghubungkannya secara massal ke sesi aktif karena itu dapat mengubah hasil rekonsiliasi sesi sebelumnya.

## Peringatan data
Produk uji berkode `UJI-` memakai harga dan stok simulasi. Data ini hanya untuk menguji alur aplikasi. Jangan gunakan sebagai harga beli, harga jual, atau stok riil sebelum diverifikasi oleh pemilik toko.

Daftar master 544 barang yang pernah diberikan pengguna belum diimpor seluruhnya. Sebagian item tidak memiliki harga jual atau stok awal yang terverifikasi. Produk hanya boleh masuk sebagai stok siap jual jika harga beli dan harga jual sudah diisi dengan angka yang benar.

## Status Android
- Workflow: https://github.com/teguhsuhandana/warung-mih/actions/runs/52061289266
- Status: berhasil
- Artefak: `WARUNG-MIH-debug-APK`
- Masa simpan artefak: 14 hari dari 27 Desember 2026.
- Ini APK debug untuk instalasi langsung/pengujian. Ini belum merupakan APK release bertanda tangan kunci distribusi milik pemilik aplikasi.

## Pekerjaan tahap berikutnya
1. Verifikasi dan ganti harga/stok produk uji.
2. Impor katalog master 544 barang secara bertahap; jangan mengarang harga atau stok yang tidak tersedia.
3. Buat akun kasir kedua dan uji pembatasan akses owner/kasir.
4. Uji retur dan void dengan transaksi uji terkontrol.
5. Aktifkan perlindungan kata sandi bocor di Supabase Auth.
6. Siapkan backup dan prosedur pemulihan.

## Catatan keamanan
Jangan pernah menaruh Supabase `service_role` atau secret key di kode frontend, web, atau APK. Pertahankan RLS untuk semua tabel yang dapat diakses melalui Data API.
