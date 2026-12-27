# Penyiapan APK Release WARUNG MIH

APK debug dapat dibangun tanpa kunci distribusi. APK release harus ditandatangani dengan kunci milik pemilik aplikasi. Kunci ini tidak boleh dikirim lewat chat, dimasukkan ke repository, atau dibagikan ke orang lain.

## 1. Buat keystore di komputer sendiri

Pastikan Java JDK tersedia, lalu jalankan di Terminal/PowerShell pada folder pribadi yang aman:

```bash
keytool -genkeypair -v -keystore warung-mih-release.jks -alias warung-mih -keyalg RSA -keysize 2048 -validity 10000
```

- Buat password keystore yang kuat.
- Saat diminta password key, gunakan password yang sama atau simpan password terpisah.
- Simpan file `warung-mih-release.jks` dan kedua password di tempat aman yang terenkripsi.
- Jangan commit file JKS ke GitHub.
- Jangan menghapus salinan cadangan. Kehilangan kunci dapat membuat APK baru tidak bisa memperbarui instalasi lama dengan package ID yang sama.

## 2. Tambahkan empat GitHub Actions secrets

Buka repository WARUNG MIH → **Settings → Secrets and variables → Actions → New repository secret**.

Tambahkan:

| Nama secret | Isi |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Isi file JKS yang sudah diubah ke Base64 |
| `ANDROID_KEYSTORE_PASSWORD` | Password keystore |
| `ANDROID_KEY_ALIAS` | `warung-mih` |
| `ANDROID_KEY_PASSWORD` | Password key |

Untuk membuat Base64:

Linux:
```bash
base64 -w 0 warung-mih-release.jks
```

PowerShell:
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("warung-mih-release.jks"))
```

Salin hasil Base64 langsung ke secret GitHub. Jangan tempelkan hasilnya ke chat, issue, commit, atau file repository.

## 3. Jalankan build release

Setelah keempat secrets tersimpan:
1. Buka tab **Actions** di repository.
2. Pilih workflow **Build signed WARUNG MIH Android release APK**.
3. Klik **Run workflow**.
4. Tunggu semua langkah selesai dengan status hijau.
5. Unduh artefak `WARUNG-MIH-signed-release-...` dari bagian Artifacts.

Workflow akan menaikkan versionCode sesuai nomor run, membangun APK release, melakukan zipalign, menandatangani APK, memverifikasi tanda tangan, dan menghasilkan SHA-256.

## 4. Validasi sebelum dipasang

- APK debug lama menggunakan sertifikat debug Android, sedangkan APK release memakai keystore owner. Untuk pemasangan release pertama kali, hapus/uninstall APK debug terlebih dahulu; data transaksi tetap berada di Supabase, tetapi pengguna mungkin perlu login kembali.
- Untuk pembaruan berikutnya, selalu gunakan keystore yang sama. Workflow menaikkan versionCode sesuai nomor run agar APK berikutnya dapat memperbarui instalasi release sebelumnya.
- Pastikan workflow sukses.
- Pastikan langkah `apksigner verify` sukses.
- Cocokkan checksum SHA-256 bila file dipindahkan.
- Uji instalasi dan login di perangkat Android.
- Simpan keystore serta password terpisah dari APK.

Workflow hanya dapat menghasilkan APK release bertanda tangan setelah secrets disiapkan oleh pemilik repository. Tidak ada kunci pribadi yang dibuat atau disimpan oleh workflow.
