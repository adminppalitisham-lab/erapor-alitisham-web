# E-Rapor Pondok Pesantren Al I'tisham — versi web (Vercel + Supabase)

Versi ini menjalankan aplikasi yang sama dengan versi Google Apps Script (AI-4.4). Tampilan dan logikanya tetap sama. Perbedaannya hanya di tempat penyimpanan: data disimpan di database **Supabase**, dan aplikasinya berjalan di **Vercel**.

```
Browser ──► public/index.html (tampilan, sama dengan Index.html)
             │  google.script.run  ──►  public/gas-shim.js  ──►  POST /api/rpc
             ▼
Vercel     api/rpc.js ──► lib/gas.js menjalankan lib/Code.gs (sama dengan Code.gs Apps Script)
             │
             ▼
Supabase   erapor_kepala · erapor_baris · erapor_kv  (lewat fungsi erapor_muat / erapor_simpan / erapor_impor)
```

## Isi folder

| File | Fungsi |
| --- | --- |
| `public/index.html` | Tampilan aplikasi (Index.html + 3 baris tambahan) |
| `public/gas-shim.js` | Pengganti `google.script.run` → memanggil `/api/rpc` |
| `public/migrasi.html` | Halaman untuk memindahkan data dari file .xlsx spreadsheet (juga untuk memulihkan cadangan) |
| `public/cadangan.html` | Halaman unduh cadangan seluruh data sebagai .xlsx (khusus Admin) |
| `api/detak.js` | Detak harian otomatis agar project Supabase gratis tidak dijeda |
| `api/rpc.js` | Satu pintu API di Vercel |
| `lib/Code.gs` | Kode server Apps Script, **tanpa perubahan** |
| `lib/gas.js` | Pengganti SpreadsheetApp, CacheService, dll. di Node.js |
| `lib/db.js` | Penghubung ke Supabase (tanpa pustaka tambahan) |
| `supabase/schema.sql` | Struktur database: jalankan sekali di Supabase |
| `vercel.json`, `package.json` | Pengaturan Vercel |

---

## Langkah 1 — Buat project Supabase

1. Buka **supabase.com**, lalu **Sign in with GitHub**.
2. Klik **New project**.
   - Name: `erapor-alitisham`
   - Database password: buat password kuat dan simpan di tempat aman.
   - Region: **Southeast Asia (Singapore)**, karena paling dekat dengan Indonesia.
3. Tunggu sekitar 2 menit sampai project siap.
4. Buka **SQL Editor → New query**. Tempel seluruh isi `supabase/schema.sql`, lalu klik **Run**. Hasil yang benar: *Success. No rows returned*.
5. Buka **Project Settings → API Keys**. Catat dua nilai berikut:
   - **Project URL**, misalnya `https://abcdefghijk.supabase.co` (ada di **Project Settings → Data API**, atau di tombol **Connect**).
   - **Secret key** (`sb_secret_…`). Kalau project memakai kunci lama, pakai **service_role** (`eyJ…`).

> ⚠️ Secret key memberi akses penuh ke database. Jangan ditaruh di file, di GitHub, atau dibagikan ke siapa pun. Kunci ini cukup diisikan di pengaturan Vercel.

## Langkah 2 — Unggah kode ke GitHub

1. Di GitHub, buat repository baru: **New repository**.
   - Nama: `erapor-alitisham-web`
   - Visibility: **Private**
2. Klik **uploading an existing file**. Seret **isi** folder ini (`api`, `lib`, `public`, `supabase`, `package.json`, `vercel.json`, `README.md`, `.gitignore`) ke halaman itu, lalu **Commit changes**.
   - Susunan foldernya harus tetap sama: `api/rpc.js`, `lib/Code.gs`, dan seterusnya.

## Langkah 3 — Deploy ke Vercel

1. Di vercel.com, pilih **Add New… → Project**, lalu **Import** repository `erapor-alitisham-web`. Import **sekali saja**, supaya tidak muncul project ganda.
2. Framework Preset: **Other**. Jangan ubah Build Command dan Output Directory.
3. Buka **Environment Variables** dan tambahkan dua variabel:
   - `SUPABASE_URL` = Project URL dari langkah 1
   - `SUPABASE_SECRET_KEY` = Secret key dari langkah 1
4. Klik **Deploy**. Setelah selesai, Anda mendapat alamat seperti `https://erapor-alitisham-web.vercel.app`.

> Bila variabel diisi atau diubah **setelah** deploy, buka **Deployments → ⋯ → Redeploy** agar terpakai.

## Langkah 4 — Pindahkan data dari spreadsheet

1. Di spreadsheet E-Rapor Al I'tisham (Google Sheets), pilih **File → Download → Microsoft Excel (.xlsx)**.
2. Buka `https://<alamat-vercel-anda>/migrasi.html`.
3. Login sebagai **admin / admin123**. Akun ini dibuat otomatis saat database masih kosong.
4. Pilih file .xlsx, lalu klik **Mulai impor**. Tunggu sampai muncul *Selesai*.
5. Buka alamat utama dan login dengan **akun dan password lama** dari aplikasi Apps Script.

## Satu akun Supabase untuk dua pondok

Paket gratis Supabase memberi **2 project aktif**. E-Rapor Mardhotullah memakai project pertama, Al I'tisham memakai project kedua. Keduanya harus project **terpisah**, karena masing-masing punya database sendiri. Buat project baru dan jangan memakai project Mardhotullah.

## Detak harian (anti-jeda)

Project Supabase gratis akan dijeda kalau 1 minggu tidak dipakai, misalnya saat libur. `vercel.json` sudah berisi jadwal **Cron** yang memanggil `/api/detak` setiap hari pukul ±03.00 WIB. Detak ini hanya menulis satu catatan waktu di `erapor_kv` dan tidak menyentuh data rapor.

- Cek di Vercel: **Settings → Cron Jobs**. Di sana harus ada `/api/detak`, jadwal `0 20 * * *` (jam UTC).
- Opsional, untuk keamanan: tambahkan variabel `CRON_SECRET` di Vercel, berisi teks acak panjang, lalu Redeploy. Setelah itu hanya Vercel yang bisa memanggil detak.
- Bila project terlanjur dijeda: buka dashboard Supabase lalu klik **Restore project**. Datanya tetap utuh.

## Cadangan data (.xlsx)

1. Buka `https://<alamat-vercel-anda>/cadangan.html`, lalu login sebagai **Admin**.
2. Klik **Unduh cadangan (.xlsx)**. Satu file berisi semua sheet akan terunduh, dengan susunan yang sama seperti spreadsheet Apps Script.
3. Simpan di tempat aman (Google Drive atau flashdisk), misalnya **setiap akhir semester**.

**Memulihkan:** buka `migrasi.html`, pilih file cadangan, lalu klik **Mulai impor**. Seluruh data di database diganti dengan isi file itu.

> File cadangan dibuat untuk dipulihkan lewat aplikasi ini. Kalau dibuka di Excel, sel foto dan logo yang sangat panjang bisa terpotong. Jadi jangan menyimpan ulang file itu dari Excel lalu memulihkannya.

## Masa uji coba (berdampingan dengan Apps Script)

- Aplikasi Apps Script tetap dipakai seperti biasa. Versi web hanya untuk mencoba.
- Data yang diketik di versi web **tidak** masuk ke spreadsheet, dan sebaliknya.
- **Saat pindah resmi:** unduh lagi .xlsx terbaru, lalu jalankan `migrasi.html` sekali lagi. Setiap sheet di database akan diganti dengan isi terbaru dari spreadsheet, termasuk menghapus data uji coba yang pernah diketik di versi web. Setelah itu, minta semua pengguna beralih ke alamat Vercel.

## Memperbarui aplikasi di kemudian hari

Kalau ada versi baru Code.gs dan Index.html dari Apps Script:

1. Ganti `lib/Code.gs` dengan Code.gs yang baru, tanpa perubahan apa pun.
2. Untuk `public/index.html`, salin Index.html yang baru, lalu ganti baris `<base target="_top">` dengan:
   ```html
   <meta name="viewport" content="width=device-width, initial-scale=1">
   ```
   lalu tambahkan tepat setelah baris `<title>…</title>`:
   ```html
   <link rel="icon" href="data:,">
   <script src="/gas-shim.js"></script>
   ```
3. Unggah kedua file itu ke GitHub. Vercel akan deploy ulang otomatis.

## Melihat data di Supabase

Buka **Table Editor**. Data asli ada di tabel `erapor_baris` (kolom `data` berisi isi satu baris sheet). Untuk dibaca dengan mudah, tersedia tampilan berikut:

- `v_jumlah_data`: jumlah baris tiap sheet dan waktu terakhir diubah
- `v_santri`, `v_users`, `v_kelas`, `v_nilai_mapel`, `v_nilai_tahfidz`

Jangan mengubah data langsung di sini. Lakukan perubahan lewat aplikasi.

## Cadangan

Supabase paket gratis **tidak** menyimpan cadangan otomatis. Pakai halaman `cadangan.html` (lihat bagian *Cadangan data*) secara rutin.

## Catatan teknis

- Satu permintaan memuat semua data sekaligus (ringan untuk ukuran satu pondok). Foto santri hanya dimuat saat dibutuhkan.
- Perubahan dari satu permintaan disimpan dalam satu transaksi database.
- Sesi login tersimpan di `erapor_kv` selama 6 jam, sama dengan versi Apps Script.
- Batas Vercel paket Hobby: durasi 30 detik dan ukuran kiriman 4,5 MB per permintaan. Ini cukup untuk semua fitur, termasuk import Excel dan foto.
