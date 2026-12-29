# SKP Harian — paket PWA (mode mandiri)

Aplikasi tampil langsung dari hosting ini (bukan di dalam bingkai Apps Script), lalu mengambil data lewat
permintaan anonim ke URL web app Apps Script. Karena itu bisa dibuka dengan akun Google apa pun
(atau tanpa login) dan datanya tetap di Drive akun pemilik.

1. Buka `index.html`, cari `PASTE_URL_EXEC_DI_SINI` (hanya ada satu), ganti dengan URL web app Anda (berakhiran `/exec`).
2. Upload SEMUA file di folder ini ke repositori GitHub (Add file → Create new file untuk .webmanifest dan sw.js bila upload gagal).
3. Settings → Pages → Deploy from a branch → main / root.
4. Buka alamat GitHub Pages di Chrome HP → ⋮ → Instal aplikasi.

Syarat di Apps Script: deployment "Jalankan sebagai: Saya" dan "Yang memiliki akses: Siapa saja",
kode `Code.gs` terbaru (ada fungsi `doPost`), lalu Deploy → Versi baru.

## APK Android

Workflow `.github/workflows/apk.yml` membungkus aplikasi ini jadi APK (Capacitor), tanpa mengubah fungsinya.

1. Tab **Actions** → **Build APK** → **Run workflow** (atau push tag, mis. `v1.0`).
2. Setelah hijau (±5 menit), unduh `SKP-Harian-apk` di bagian *Artifacts*. Kalau lewat tag, `SKP-Harian.apk` juga ada di **Releases**.
3. Pindahkan ke HP, buka, izinkan "Instal dari sumber tidak dikenal".

APK memuat `index.html` langsung (jalan tanpa GitHub Pages); data tetap lewat URL Apps Script di `index.html`.
Setelah mengubah `index.html`, jalankan workflow lagi untuk APK baru.

## Rekap per RHK per tahun

Menu **Rekap** (tile di Beranda) membuat satu folder Google Drive untuk tiap RHK per tahun:
`SKP Harian / Rekap SKP / <tahun> / <RHK n> /` berisi salinan PDF laporan harian + `Daftar Rekap <RHK> <tahun>.pdf`.
Aplikasi hanya menampilkan link folder tiap RHK. Laporan yang memuat beberapa RHK disalin ke tiap folder RHK terkait.
Menekan tombol lagi hanya menyalin laporan baru dan membuang salinan yang sumbernya sudah diganti/dihapus.

Pemasangan backend (sekali):
1. Apps Script → tombol **+** → **Script** → beri nama `Rekap` → tempel isi `apps-script/Rekap.gs`.
2. Di `Code.gs`, tambahkan dua nama ini ke daftar putih di `doPost` (objek `api`):
   `getRekap: getRekap, buatRekap: buatRekap`
3. **Deploy → Kelola deployment → Edit → Versi baru → Deploy**. Izinkan akses Drive/Dokumen bila diminta.

`Rekap.gs` memakai fungsi yang sudah ada di `Code.gs`: `getFolder_`, `profilRaw_`, `riwayatList_`, `FONT_`, `FS_`.
