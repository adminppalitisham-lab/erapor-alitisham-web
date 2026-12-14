# Aplikasi Pondok Pesantren Al I'tisham

Persuratan · Subsidi & Beasiswa · Program Kerja & Monitoring — versi web (**Vercel + Supabase**), bisa dipasang di layar HP/tablet.

| Peran | Yang dikerjakan |
|---|---|
| **Admin** (sekretariat/staf TU) | Data santri, akun & persetujuan wali, surat masuk, pengaturan, impor data lama, cadangan |
| **Sekretaris** | Memeriksa konsep surat keluar (tahap 1) |
| **Pimpinan** | Disposisi surat masuk, menyetujui surat keluar (nomor terbit) & program bidang, memantau laporan |
| **Petugas Beasiswa** | Verifikasi, jadwal & hasil wawancara, rapat penetapan, SK, daftar penerima |
| **Kabid** | Program kerja bidang, monitoring bulanan + bukti, konsep surat bidang, tindak lanjut disposisi |
| **Wali santri** | Daftar akun, ajukan subsidi/beasiswa (formulir 2026/2027 utuh), unggah berkas, pantau status, unduh SK |

Satu orang boleh punya beberapa peran (mis. Ust. Gunarto: Admin + Sekretaris + Petugas Beasiswa).

---

## Pemasangan (±25 menit)

Pakai **email pondok** untuk semua akun (GitHub, Vercel, Supabase) dan aktifkan verifikasi dua langkah.

### 1. Supabase — database & penyimpanan berkas
Paket gratis Supabase membolehkan **2 project aktif per akun**. Bila akun Supabase pondok baru dipakai E-Rapor Al I'tisham, masih ada 1 slot.

1. https://supabase.com → **New project** → nama `app-pp-alitisham`, region **Southeast Asia (Singapore)**, buat password database yang kuat.
2. **SQL Editor → New query** → tempel seluruh isi `supabase/schema.sql` → **Run** (muncul *Success*).
3. Periksa **Storage**: harus ada bucket **`berkas`** (Private). Bila tidak ada: **New bucket** → nama `berkas`, *Public* dimatikan.
4. **Project Settings → Data API**: salin **Project URL**.
5. **Project Settings → API Keys**: salin **Secret key** (`sb_secret_…`). Rahasia — hanya ditempel ke Vercel.

### 2. GitHub
Repository baru **Private** `app-pp-alitisham` → *uploading an existing file* → seret semua isi paket (folder `api`, `lib`, `public`, `supabase`, berkas `package.json`, `vercel.json`, `README.md`) → **Commit**.

### 3. Vercel
**Add New → Project** → pilih repository → **Environment Variables**:

| Key | Value |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SECRET_KEY` | Secret key |

→ **Deploy**. Alamat aplikasi mis. `https://app-pp-alitisham.vercel.app` (bisa diganti di *Settings → Domains*).

### 4. Masuk pertama
Username **admin**, password **alitisham123** → langsung diminta membuat password baru.

---

## Urutan pengisian awal (Admin)

1. **Pengaturan → Lembaga & gambar**: nama, kode lembaga di nomor surat (`PPAI-YIAG`), tahun pelajaran aktif, PJ subsidi;
   unggah **logo**, **tanda tangan pimpinan** dan **stempel** (PNG latar transparan) untuk SK.
2. **Pengaturan → Kop & teks SK**: periksa judul, Menimbang, Mengingat, diktum, nama pimpinan, kertas (F4/A4).
3. **Pengaturan → Jenis surat & nomor**: isi **nomor terakhir** yang sudah terpakai tiap jenis (SK beasiswa `KEP.BSW`, SK umum `Kep`, edaran, dll.).
   Nomor urut berjalan per jenis dan kembali ke 001 setelah 999; bulan Romawi & tahun dari tanggal nomor terbit.
4. **Pengaturan → Bidang**: 12 bidang + 8 seksi putri sudah terisi sesuai susunan pengurus 2022–2026; sesuaikan bila berubah.
5. **Pengguna & Wali → + Akun pengurus**: pimpinan, sekretaris, petugas beasiswa, kabid tiap bidang (pilih bidangnya).
   Password awal `alitisham123`, wajib diganti saat masuk pertama.
6. **Data Santri → Tempel dari Excel**: NIS · Nama · L/P · Jenjang · Kelas · Kampus.
7. **Pengaturan → Impor data lama** (tempel dari Excel/Google Sheets):
   jawaban Google Form subsidi 2026/2027, penerima & nomor SK tahun lalu, buku agenda surat masuk/keluar lama.
   Setelah ditempel, **periksa tabel pratinjau** (sel merah = kosong). Bila terlanjur salah, buka **Riwayat impor** di halaman yang sama
   → **Hapus hasil impor ini** (santri & periode yang dibuat impor itu ikut terhapus bila tidak dipakai data lain).
   Pengajuan satuan yang salah input bisa dihapus Admin dari halaman detail pengajuan; SK yang diterbitkan aplikasi tidak bisa dihapus.
   Data lain yang salah input (santri, akun, surat masuk/keluar, periode, jenis bantuan, jenis surat, bidang) dihapus Admin lewat tombol
   **Hapus** di formulir **Ubah** masing-masing. Data yang sudah dipakai data lain tidak bisa dihapus; nonaktifkan saja.
8. **Pengaturan → Periode & jenis bantuan**: isi **syahriyah normal per jenjang**, masa pengajuan, lalu **Dibuka**.
9. Bagikan alamat aplikasi ke wali santri: mereka **Daftar wali santri** dengan nomor HP → Admin menyetujui di **Pengguna & Wali**
   (santri dicocokkan otomatis dari nama/NIS) → tombol WA untuk mengabari wali.

## Alur kerja singkat

**Subsidi/beasiswa** — wali mengisi formulir (data alamat & orang tua tersimpan dan terisi otomatis tahun berikutnya) + unggah berkas
→ petugas *Mulai verifikasi* / *Minta dilengkapi* → *Tetapkan jadwal wawancara* (wali mendapat pemberitahuan; tombol **Kirim WA** siap kirim)
→ catat skor aspek, syahriyah normal, rekomendasi, centang berkas fisik → *Masukkan ke rapat penetapan*
→ menu **Rapat Penetapan**: sesuaikan nominal, centang, **Tetapkan & terbitkan SK** (nomor otomatis) → wali mengunduh SK.
SK memuat kode QR; bila dipindai menampilkan nomor, nama santri dan status sah saja.

**Surat masuk** — Admin catat + unggah pindaian → pimpinan disposisi (penerima, instruksi, batas waktu) → penerima tandai diproses/selesai.
**Surat keluar** — ketik di Word, simpan PDF → unggah konsep → sekretaris periksa → pimpinan setujui → **nomor terbit** → tulis nomor di surat, tandatangani, unggah PDF final.
**Program kerja** — kabid menyusun program (target angka, bulan, anggaran) → pimpinan menyetujui → kabid mengisi monitoring tiap bulan + bukti
→ **Laporan**: rekap bulanan, semester, tahunan, pertanggungjawaban masa bakti (Excel/PDF).

## Pasang di HP/tablet
Android (Chrome): menu ⋮ → *Instal aplikasi* / *Tambahkan ke layar utama* (aplikasi juga menawarkan tombol **Pasang**).
iPhone/iPad (Safari): **Bagikan → Tambahkan ke Layar Utama**. Ikon **PP Al I'tisham** muncul seperti aplikasi biasa.

## Penyimpanan, keamanan, ketahanan
- **Berkas**: foto otomatis diperkecil (±150–400 KB) sebelum diunggah; PDF maks. 1,5 MB (surat 3 MB).
  Berkas pengajuan & bukti monitoring **dihapus otomatis 2 tahun** setelah keputusan/unggah; data isian, SK & arsip surat tetap.
  Jatah gratis Supabase Storage 1 GB — cukup untuk ±300 pengajuan/tahun dengan masa simpan 2 tahun + arsip surat.
- **Detak harian** (03.00 WIB) menjaga Supabase gratis tidak dijeda dan menjalankan penghapusan berkas kedaluwarsa.
- Wali hanya melihat data anaknya; berkas hanya bisa dibuka lewat tautan sementara (5 menit) bagi yang berhak.
- **Log aktivitas** mencatat siapa mengubah apa; dibaca Admin & Pimpinan.
- **Cadangan**: Pengaturan → Cadangan data → unduh .xlsx setiap akhir bulan, simpan di Google Drive pondok
  (berkas unggahan tidak ikut; tetap tersimpan di Supabase Storage). File cadangan berisi data pribadi — jangan dibagikan.
- **Tanggal Hijriah** dihitung otomatis; koreksi ±hari di Pengaturan → Lembaga (bawaan +1, sesuai SK Juli 2026).
- Data dibaca per tahun (pengajuan: periode aktif + 1 periode sebelumnya; program: tahun aktif), sehingga tetap cepat bertahun-tahun.
- Lihat data langsung di Supabase **Table Editor**: `v_santri`, `v_pengajuan`, `v_surat_masuk`, `v_surat_keluar`, `v_users`, `v_jumlah_data`.
