/**
 * ============================================================
 *  APLIKASI PONDOK PESANTREN AL I'TISHAM
 *  Persuratan · Subsidi & Beasiswa · Program Kerja & Monitoring
 *  Berjalan di Vercel + Supabase lewat emulator Apps Script (lib/gas.js).
 *
 *  Peran: Admin (sekretariat/staf TU), Sekretaris, Pimpinan,
 *         Petugas Beasiswa, Kabid, Wali
 * ============================================================
 */

const VERSI = 'PPAI-1.3';
const PERAN = ['Admin', 'Sekretaris', 'Pimpinan', 'Petugas Beasiswa', 'Kabid', 'Wali'];
const PASSWORD_AWAL = 'alitisham123';
const LAMA_SESI = 21600;          // 6 jam
const MASA_BERKAS_HARI = 730;     // berkas pengajuan & bukti monitoring dihapus 2 tahun setelah keputusan/unggah
const MAKS_URUT = 999;            // nomor urut surat kembali ke 001 setelah 999

const MEMO = {};
const MEMO_KEPALA = {};

const KOLOM_PROFIL = ['TTL', 'AnakKe', 'JumlahAnak', 'StatusAnak', 'Alamat', 'RTRW', 'NoRumah', 'Dusun', 'Desa', 'Kecamatan',
  'Kabupaten', 'Provinsi', 'KodePos', 'NoKK', 'NamaAyah', 'StatusAyah', 'UmurAyah', 'PekerjaanAyah', 'PendidikanAyah', 'HPAyah',
  'NamaIbu', 'StatusIbu', 'UmurIbu', 'PekerjaanIbu', 'PendidikanIbu', 'HPIbu', 'HPKomunikasi', 'AsalMTsAI'];
const KOLOM_DASAR = ['NIS', 'Nama', 'JK', 'Jenjang', 'Kelas', 'Kampus', 'Status'];

const SKEMA = {
  Config:        ['Kunci', 'Nilai'],
  Users:         ['ID', 'Username', 'Nama', 'NoHP', 'Peran', 'BidangID', 'Jabatan', 'PasswordHash', 'Salt', 'Aktif', 'Klaim', 'Dibuat', 'WajibGanti'],
  Bidang:        ['ID', 'Nama', 'Jenis', 'Urutan', 'Aktif'],
  Santri:        ['ID'].concat(KOLOM_DASAR).concat(KOLOM_PROFIL).concat(['Dibuat', 'Diubah', 'Impor']),
  WaliSantri:    ['ID', 'WaliID', 'SantriID', 'Hubungan', 'Dibuat'],
  JenisBantuan:  ['ID', 'Nama', 'Keterangan', 'Kuota', 'Aktif', 'Urutan'],
  Periode:       ['ID', 'TahunPelajaran', 'Mulai', 'Selesai', 'Buka', 'Aktif', 'Syahriyah', 'BerlakuSampai', 'Impor'],
  Pengajuan:     ['ID', 'PeriodeID', 'SantriID', 'WaliID', 'JenisID', 'Tanggal', 'Status', 'Isian', 'Pesan', 'Verifikasi',
                  'BerkasFisik', 'JadwalWawancara', 'CaraWawancara', 'Skor', 'SyahriyahNormal', 'Rekomendasi', 'CatatanWawancara',
                  'Ditetapkan', 'TanggalKeputusan', 'SKNomor', 'SKTanggal', 'SKKode', 'Riwayat', 'Diubah', 'Oleh', 'Impor'],
  Berkas:        ['ID', 'Pemilik', 'PemilikID', 'Jenis', 'Nama', 'Path', 'Ukuran', 'Mime', 'Diunggah', 'Oleh', 'HapusSetelah'],
  JenisSurat:    ['ID', 'Nama', 'Kode', 'NomorTerakhir', 'Urutan', 'Aktif'],
  SuratMasuk:    ['ID', 'NoAgenda', 'TanggalTerima', 'TanggalSurat', 'NomorSurat', 'Pengirim', 'Perihal', 'Kategori', 'Status', 'Dicatat', 'Oleh', 'Impor'],
  Disposisi:     ['ID', 'SuratID', 'DariID', 'KepadaID', 'Instruksi', 'Catatan', 'BatasWaktu', 'Status', 'TindakLanjut', 'Tanggal', 'Selesai'],
  SuratKeluar:   ['ID', 'JenisID', 'Perihal', 'Tujuan', 'BidangID', 'PengonsepID', 'Status', 'CatatanRevisi', 'Nomor', 'NoUrut',
                  'TanggalNomor', 'Riwayat', 'Dibuat', 'Diubah', 'Impor'],
  Program:       ['ID', 'Tahun', 'BidangID', 'Nama', 'Tujuan', 'Sasaran', 'PJ', 'Indikator', 'Target', 'Satuan', 'Bulan',
                  'Anggaran', 'Status', 'CatatanPimpinan', 'Dibuat', 'Oleh'],
  Monitoring:    ['ID', 'Tahun', 'ProgramID', 'Bulan', 'Realisasi', 'Kendala', 'TindakLanjut', 'RealisasiAnggaran', 'StatusProgram',
                  'Terkirim', 'Diubah', 'Oleh'],
  Notifikasi:    ['ID', 'UserID', 'Pesan', 'Tautan', 'Dibaca', 'Waktu'],
  Log:           ['ID', 'Waktu', 'UserID', 'Nama', 'Aksi', 'Objek', 'Ket'],
  Aset:          ['Kunci', 'Bagian', 'Data']
};

const SK_DEFAULT = {
  judul: 'Keputusan Pimpinan Pondok Pesantren Al I’tisham Gunungkidul',
  tentang: 'Penetapan Besaran Jumlah Syahriyah Bulanan dan Subsidi Pesantren Kepada Wali Santri Tahun {TP}',
  pembuka: 'Pimpinan Pondok Pesantren Al I’tisham Gunungkidul, setelah',
  menimbang: ['Bahwa kondisi perekonomian wali santri PP Al I’tisham yang mayoritas menengah ke bawah',
    'Kondisi perekonomian wali santri mengalami penurunan semenjak pandemi covid-19 tahun lalu.',
    'Hendaknya kondisi perekonomian tidak menghalangi santri mendapatkan pendidikan di pesantren'],
  mengingat: ['Visi dan Misi Pondok Pesantren Al I’tisham', 'Tujuan Program Pendidikan Pondok Pesantren Al I’tisham',
    'Anggaran Pendapatan dan Belanja PP Al I’tisham tahun {TP}'],
  mengabulkan: 'Mengabulkan permohonan Pengajuan Beasiswa dari,',
  diktum: ['Besaran Syahriyyah yang harus dibayarkan orang tua/wali sejumlah {BAYAR}/bulan',
    'Subsidi yang harus disediakan PP Al I’tisham sejumlah {SUBSIDI}',
    'Keputusan ini berlaku selama satu tahun pelajaran {TP} dan berakhir pada {SAMPAI}',
    'Sebelum berakhir masa berlaku surat keputusan ini, orang tua/wali harus memperpanjang dengan melalui prosedur yang berlaku.',
    'Jika terdapat kekeliruan dalam surat keputusan ini, akan diperbaiki sebagaimana mestinya'],
  kota: 'Gunungkidul',
  jabatan: 'Pimpinan Pondok Pesantren',
  pimpinan: 'Said Syamsul Huda',
  kertas: 'F4'
};

const KOP_DEFAULT = {
  baris1: 'PONDOK PESANTREN', baris2: 'AL I’TISHAM', baris3: 'D.I. YOGYAKARTA - INDONESIA',
  arab1: 'معهد الاعتصام الإسلامي', arab2: 'جوكجاكرتا - إندونيسيا',
  kecil: 'Berdiri : 21 Juli 1996, Piagam Pendirian No. D 9794 Kanwil Depag DIY, Nomor Statistik Pesantren : 5103.3403.0008',
  kaki1: 'Akta Notaris : Guntoro,SH, M.Kn No. 010 Tgl 4 November 2016',
  kaki2: 'SK MenkumHAM RI No. AHU-0043331.AH.01.04 th 2016 Tgl 15 November 2016',
  semboyan: 'Bermartabat dan Bermanfaat',
  alamat: 'Kampus I : Gg. Wijayakusuma 140, Kepek 1 RT 03/08, Kepek, Wonosari, Gunungkidul, D.I.Yogyakarta 55813\nKampus II : Banaran RT 12 RW 06, Playen, Playen, Gunungkidul, D.I.Yogyakarta 55861',
  kontak: 'Website : www.alitisham.com\nEmail : ppalitisham@gmail.com\nYoutube : I’tisham TV\nInstagram : @ppalitisham'
};

const CONFIG_DEFAULT = {
  namaLembaga: 'Pondok Pesantren Al I’tisham',
  kodeLembaga: 'PPAI-YIAG',
  tahunAktif: '',
  kampus: JSON.stringify(['Kampus I Kepek', 'Kampus II Playen']),
  jenjang: JSON.stringify(['MTS PUTRA', 'MTS PUTRI', 'MA PUTRA', 'MA PUTRI', 'SMK PUTRI', 'PENGABDIAN']),
  kelas: JSON.stringify(['7', '8', '9', '10', '11', '12', 'PENGABDIAN PUTRA', 'PENGABDIAN PUTRI']),
  aspekWawancara: JSON.stringify(['Kondisi ekonomi', 'Tanggungan keluarga', 'Kesungguhan santri']),
  berkasWajib: JSON.stringify(['Kartu Keluarga', 'KTP ayah & ibu', 'SKTM / surat rekomendasi', 'Tagihan SPP tahun lalu (santri lama)']),
  instruksiDisposisi: JSON.stringify(['Hadiri', 'Tindak lanjuti', 'Pelajari', 'Siapkan jawaban', 'Arsipkan']),
  kategoriSurat: JSON.stringify(['Undangan', 'Pemberitahuan', 'Permohonan', 'Laporan', 'Lainnya']),
  hijriOffset: '1',
  pjSubsidi: 'Ust Gunarto',
  hpPjSubsidi: '0813-2850-0612',
  sk: JSON.stringify(SK_DEFAULT),
  kop: JSON.stringify(KOP_DEFAULT)
};

/* ============================================================
 *  PINTU MASUK
 * ============================================================ */

function infoAwal() {
  siapkan_();
  const c = configObj_();
  const p = periodeAktif_();
  return { nama: c.namaLembaga, logo: ambilAset_('logo'), versi: VERSI, kampus: c.kampus, jenjang: c.jenjang, kelas: c.kelas,
    periode: p ? { TahunPelajaran: p.TahunPelajaran, Buka: p.Buka === 'Ya' } : null };
}

function normalHP_(s) {
  let d = String(s || '').replace(/[^0-9]/g, '');
  if (d.indexOf('62') === 0) d = '0' + d.slice(2);
  return d;
}

function login(username, password) {
  try {
    siapkan_();
    const un = String(username || '').trim().toLowerCase();
    const hp = normalHP_(un);
    const users = baca_('Users');
    const u = users.filter(function (x) { return x.Username.toLowerCase() === un; })[0] ||
      (hp.length >= 9 ? users.filter(function (x) { return x.NoHP && normalHP_(x.NoHP) === hp; })[0] : null);
    if (!u || hash_(String(password || ''), u.Salt) !== u.PasswordHash) throw galat_('Username/nomor HP atau password salah.');
    if (u.Aktif === 'Menunggu') throw galat_('Pendaftaran Anda sedang diperiksa Admin TU. Silakan coba lagi setelah disetujui.');
    if (u.Aktif === 'Ditolak') throw galat_('Pendaftaran Anda tidak disetujui. Hubungi Admin TU pondok.');
    if (u.Aktif !== 'Ya') throw galat_('Akun tidak aktif. Hubungi Admin TU pondok.');
    const token = Utilities.getUuid();
    CacheService.getScriptCache().put('tok_' + token, JSON.stringify({ id: u.ID }), LAMA_SESI);
    catat_(u, 'Masuk', 'Akun', '');
    return { ok: true, data: { token: token, wajibGanti: u.WajibGanti === 'Ya' } };
  } catch (e) {
    return { ok: false, pesan: e.message, kode: e.kode || '' };
  }
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('tok_' + token);
  return { ok: true };
}

/** Pendaftaran wali santri (tanpa login). Akun aktif setelah disetujui Admin TU. */
function daftarWali(d) {
  try {
    siapkan_();
    return denganKunci_(function () {
      d = d || {};
      const nama = wajib_(d.Nama, 'Nama wali');
      const hp = normalHP_(d.NoHP);
      if (!/^0\d{8,13}$/.test(hp)) throw galat_('Nomor HP tidak valid. Contoh: 081234567890.');
      const pw = String(d.Password || '');
      if (pw.length < 6) throw galat_('Password minimal 6 karakter.');
      const users = baca_('Users');
      if (users.some(function (x) { return x.NoHP && normalHP_(x.NoHP) === hp; })) throw galat_('Nomor HP ini sudah terdaftar. Silakan masuk, atau hubungi Admin TU bila lupa password.');
      const klaim = (d.Santri || []).map(function (s) {
        return { NIS: teks_(s.NIS).slice(0, 30), Nama: teks_(s.Nama).slice(0, 100), Hubungan: teks_(s.Hubungan).slice(0, 30) };
      }).filter(function (s) { return s.Nama || s.NIS; });
      if (!klaim.length) throw galat_('Isi minimal satu nama santri.');
      const salt = uid_();
      const u = tambah_('Users', { ID: uid_(), Username: hp, Nama: nama.slice(0, 100), NoHP: hp, Peran: 'Wali', BidangID: '', Jabatan: '',
        PasswordHash: hash_(pw, salt), Salt: salt, Aktif: 'Menunggu', Klaim: JSON.stringify(klaim), Dibuat: sekarang_(), WajibGanti: 'Tidak' });
      notifPeran_(['Admin'], 'Pendaftaran wali baru: ' + nama + ' (' + hp + ')', 'pengguna');
      catat_({ ID: u.ID, Nama: nama }, 'Daftar wali', 'Users', hp);
      return { ok: true };
    });
  } catch (e) {
    return { ok: false, pesan: e.message };
  }
}

/** Halaman verifikasi QR SK (tanpa login): hanya nomor, nama, status. */
function verifikasiSK(kode) {
  siapkan_();
  kode = teks_(kode);
  if (!/^[A-Za-z0-9]{6,40}$/.test(kode)) return { ok: false, pesan: 'Kode tidak valid.' };
  const p = baca_('Pengajuan').filter(function (x) { return x.SKKode === kode; })[0];
  if (!p || p.Status !== 'SK terbit') return { ok: false, pesan: 'SK tidak ditemukan atau sudah tidak berlaku.' };
  const s = baca_('Santri').filter(function (x) { return x.ID === p.SantriID; })[0] || {};
  const per = baca_('Periode').filter(function (x) { return x.ID === p.PeriodeID; })[0] || {};
  return { ok: true, data: { Nomor: p.SKNomor, Nama: s.Nama || '', TahunPelajaran: per.TahunPelajaran || '', BerlakuSampai: per.BerlakuSampai || '', Lembaga: configObj_().namaLembaga } };
}

const AKSI = {
  muat:              { f: function (d, u) { return state_(u); } },
  gantiPassword:     { tulis: true, f: gantiPassword_ },
  bacaNotif:         { tulis: true, f: bacaNotif_ },

  // Pengaturan & data induk (Admin)
  simpanConfig:      { peran: ['Admin'], tulis: true, f: simpanConfig_ },
  simpanAset:        { peran: ['Admin'], tulis: true, f: function (d, u) { if (['logo', 'ttd', 'stempel'].indexOf(d.Kunci) < 0) throw galat_('Aset tidak dikenal.'); simpanAset_(d.Kunci, d.Data); catat_(u, 'Ubah gambar', 'Aset', d.Kunci); return state_(u); } },
  simpanBidang:      { peran: ['Admin'], tulis: true, f: simpanBidang_ },
  hapusBidang:       { peran: ['Admin'], tulis: true, f: hapusBidang_ },
  simpanJenisSurat:  { peran: ['Admin'], tulis: true, f: simpanJenisSurat_ },
  simpanJenisBantuan:{ peran: ['Admin', 'Petugas Beasiswa'], tulis: true, f: simpanJenisBantuan_ },
  simpanPeriode:     { peran: ['Admin', 'Petugas Beasiswa'], tulis: true, f: simpanPeriode_ },
  simpanUser:        { peran: ['Admin'], tulis: true, f: simpanUser_ },
  resetPassword:     { peran: ['Admin'], tulis: true, f: resetPassword_ },
  setujuiWali:       { peran: ['Admin'], tulis: true, f: setujuiWali_ },
  hubungkanSantri:   { peran: ['Admin'], tulis: true, f: hubungkanSantri_ },
  dataAdmin:         { peran: ['Admin'], f: dataAdmin_ },
  lihatLog:          { peran: ['Admin', 'Pimpinan'], f: lihatLog_ },
  imporLama:         { peran: ['Admin'], tulis: true, f: imporLama_ },
  riwayatImpor:      { peran: ['Admin'], f: riwayatImpor_ },
  hapusImpor:        { peran: ['Admin'], tulis: true, f: hapusImpor_ },
  hapusPengajuan:    { peran: ['Admin'], tulis: true, f: hapusPengajuan_ },
  hapusData:         { peran: ['Admin'], tulis: true, f: hapusData_ },

  // Santri
  daftarSantri:      { peran: ['Admin', 'Petugas Beasiswa', 'Pimpinan', 'Sekretaris'], f: daftarSantri_ },
  simpanSantri:      { tulis: true, f: simpanSantri_ },
  imporSantri:       { peran: ['Admin'], tulis: true, f: imporSantri_ },

  // Subsidi & beasiswa
  formPengajuan:     { peran: ['Wali'], f: formPengajuan_ },
  kirimPengajuan:    { peran: ['Wali'], tulis: true, f: kirimPengajuan_ },
  daftarPengajuan:   { peran: ['Petugas Beasiswa', 'Pimpinan', 'Admin', 'Sekretaris'], f: daftarPengajuan_ },
  detailPengajuan:   { f: detailPengajuan_ },
  prosesPengajuan:   { peran: ['Petugas Beasiswa'], tulis: true, f: prosesPengajuan_ },
  tetapkan:          { peran: ['Petugas Beasiswa'], tulis: true, f: tetapkan_ },
  dataSK:            { f: dataSK_ },

  // Persuratan
  simpanSuratMasuk:  { peran: ['Admin', 'Sekretaris'], tulis: true, f: simpanSuratMasuk_ },
  disposisikan:      { peran: ['Pimpinan'], tulis: true, f: disposisikan_ },
  tindakDisposisi:   { tulis: true, f: tindakDisposisi_ },
  simpanSuratKeluar: { tulis: true, f: simpanSuratKeluar_ },
  alurSuratKeluar:   { tulis: true, f: alurSuratKeluar_ },
  daftarSurat:       { f: daftarSurat_ },

  // Program & monitoring
  simpanProgram:     { peran: ['Kabid', 'Admin'], tulis: true, f: simpanProgram_ },
  alurProgram:       { tulis: true, f: alurProgram_ },
  simpanMonitoring:  { peran: ['Kabid', 'Admin'], tulis: true, f: simpanMonitoring_ },
  dataProgram:       { f: dataProgram_ }
};

function api(token, aksi, data) {
  try {
    const user = sesi_(token);
    const a = AKSI[aksi];
    if (!a) throw galat_('Aksi tidak dikenal: ' + aksi);
    if (a.peran && !a.peran.some(function (p) { return punya_(user, p); })) throw galat_('Akses ditolak untuk peran Anda.');
    const jalan = function () { return a.f(data || {}, user); };
    return { ok: true, data: a.tulis ? denganKunci_(jalan) : jalan() };
  } catch (e) {
    return { ok: false, pesan: e.message, kode: e.kode || '' };
  }
}

/* ---------- Dipanggil api/berkas.js (bukan dari peramban) ---------- */

/** Memeriksa izin unggah dan menyiapkan lokasi penyimpanan. Tidak menulis apa pun. */
function cekUnggah_(token, m) {
  const u = sesi_(token);
  m = m || {};
  const jenisPemilik = teks_(m.Pemilik);
  const mime = teks_(m.Mime);
  if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].indexOf(mime) < 0) throw galat_('Jenis berkas tidak didukung. Gunakan foto (JPG/PNG) atau PDF.');
  const ukuran = Number(m.Ukuran) || 0;
  const batas = jenisPemilik === 'surat' ? 3 * 1024 * 1024 : 1.5 * 1024 * 1024;
  if (ukuran <= 0 || ukuran > batas) throw galat_('Ukuran berkas maksimal ' + (batas / 1048576) + ' MB.');
  izinPemilikBerkas_(u, jenisPemilik, teks_(m.PemilikID), 'tulis');
  const id = uid_();
  const ext = mime === 'application/pdf' ? 'pdf' : (mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg'));
  return { id: id, path: jenisPemilik + '/' + teks_(m.PemilikID) + '/' + id + '.' + ext, userId: u.ID };
}

/** Mencatat berkas yang sudah tersimpan di Storage. */
function catatBerkas_(token, m, info) {
  const u = sesi_(token);
  return denganKunci_(function () {
    const jenisPemilik = teks_(m.Pemilik), pid = teks_(m.PemilikID);
    izinPemilikBerkas_(u, jenisPemilik, pid, 'tulis');
    const hapus = jenisPemilik === 'monitoring' ? tanggalTambah_(hariIni_(), MASA_BERKAS_HARI) : '';
    const b = { ID: info.id, Pemilik: jenisPemilik, PemilikID: pid, Jenis: teks_(m.Jenis).slice(0, 60), Nama: teks_(m.Nama).slice(0, 120),
      Path: info.path, Ukuran: String(Number(m.Ukuran) || 0), Mime: teks_(m.Mime), Diunggah: sekarang_(), Oleh: u.Nama, HapusSetelah: hapus };
    tambah_('Berkas', b);
    catat_(u, 'Unggah berkas', jenisPemilik, pid + ' · ' + b.Jenis);
    return pilih_(b, ['ID', 'Jenis', 'Nama', 'Ukuran', 'Mime', 'Diunggah', 'Oleh']);
  });
}

/** Izin melihat / menghapus berkas. Mengembalikan path di Storage. */
function izinBerkas_(token, id, mode) {
  const u = sesi_(token);
  const b = baca_('Berkas').filter(function (x) { return x.ID === id; })[0];
  if (!b) throw galat_('Berkas tidak ditemukan (mungkin sudah melewati masa simpan).');
  izinPemilikBerkas_(u, b.Pemilik, b.PemilikID, mode === 'hapus' ? 'tulis' : 'baca');
  if (mode === 'hapus') {
    denganKunci_(function () { hapus_('Berkas', cari_('Berkas', id)._row); catat_(u, 'Hapus berkas', b.Pemilik, b.PemilikID + ' · ' + b.Jenis); });
  }
  return { path: b.Path, nama: b.Nama, mime: b.Mime };
}

function izinPemilikBerkas_(u, jenis, pid, mode) {
  if (jenis === 'pengajuan') {
    const p = cari_('Pengajuan', pid);
    if (punya_(u, 'Petugas Beasiswa')) return;
    if (mode === 'baca' && punya_(u, 'Pimpinan')) return;
    if (punya_(u, 'Wali') && p.WaliID === u.ID) {
      if (mode === 'tulis' && ['Diajukan', 'Perlu dilengkapi', 'Draf'].indexOf(p.Status) < 0) throw galat_('Pengajuan sudah diproses, berkas tidak dapat diubah.');
      return;
    }
  } else if (jenis === 'surat-masuk') {
    cari_('SuratMasuk', pid);
    if (punya_(u, 'Admin') || punya_(u, 'Sekretaris')) return;
    if (mode === 'baca' && (punya_(u, 'Pimpinan') || baca_('Disposisi').some(function (x) { return x.SuratID === pid && x.KepadaID === u.ID; }))) return;
  } else if (jenis === 'surat') {
    const s = cari_('SuratKeluar', pid);
    if (punya_(u, 'Admin') || punya_(u, 'Sekretaris') || s.PengonsepID === u.ID) {
      if (mode === 'tulis' && s.Status === 'Final' && !punya_(u, 'Admin')) throw galat_('Surat sudah final.');
      return;
    }
    if (mode === 'baca' && punya_(u, 'Pimpinan')) return;
  } else if (jenis === 'monitoring') {
    const m = cari_('Monitoring', pid);
    const pr = cari_('Program', m.ProgramID);
    if (punya_(u, 'Admin') || (punya_(u, 'Kabid') && pr.BidangID === u.BidangID)) return;
    if (mode === 'baca' && (punya_(u, 'Pimpinan') || punya_(u, 'Sekretaris'))) return;
  }
  throw galat_('Anda tidak berhak atas berkas ini.');
}

/** Untuk cron harian: berkas yang sudah melewati masa simpan. */
function berkasKedaluwarsa_() {
  const hari = hariIni_();
  return baca_('Berkas').filter(function (b) { return b.HapusSetelah && b.HapusSetelah <= hari; })
    .slice(0, 200).map(function (b) { return { id: b.ID, path: b.Path }; });
}

function hapusCatatanBerkas_(ids) {
  return denganKunci_(function () {
    const daftar = baca_('Berkas').filter(function (b) { return ids.indexOf(b.ID) >= 0; });
    hapusBanyak_('Berkas', daftar);
    // Notifikasi lebih dari 90 hari dibersihkan sekalian
    const batas = tanggalTambah_(hariIni_(), -90);
    hapusBanyak_('Notifikasi', baca_('Notifikasi').filter(function (n) { return n.Waktu.slice(0, 10) < batas; }));
    if (daftar.length) catat_({ ID: '', Nama: 'Sistem' }, 'Hapus berkas kedaluwarsa', 'Berkas', daftar.length + ' berkas');
    return daftar.length;
  });
}

/* ============================================================
 *  PENYIAPAN
 * ============================================================ */

function siapkan_() {
  const cache = CacheService.getScriptCache();
  if (cache.get('siap_' + VERSI)) return;
  const ss = ss_();
  Object.keys(SKEMA).forEach(function (nama) {
    const kolom = SKEMA[nama];
    let sh = ss.getSheetByName(nama);
    if (!sh) {
      sh = ss.insertSheet(nama);
      sh.getRange(1, 1, 1, kolom.length).setValues([kolom]);
    } else {
      const ada = sh.getLastColumn() ? kepala_(sh) : [];
      kolom.forEach(function (k) { if (ada.indexOf(k) < 0) { sh.getRange(1, ada.length + 1).setValue(k); ada.push(k); } });
      bersihkan_(nama);
    }
  });
  // Penyiapan isi bawaan hanya saat seluruh data dimuat, agar tidak tercatat ganda
  if (!cache.get('muat_semua')) return;
  const cfg = baca_('Config');
  const tambahCfg = [];
  Object.keys(CONFIG_DEFAULT).forEach(function (k) {
    if (!cfg.some(function (x) { return x.Kunci === k; })) tambahCfg.push({ Kunci: k, Nilai: k === 'tahunAktif' ? tahunPelajaranSekarang_() : CONFIG_DEFAULT[k] });
  });
  tulisBanyak_('Config', [], tambahCfg);
  rapikanGanda_();

  if (!baca_('Users').length) {
    const salt = uid_();
    tambah_('Users', { ID: uid_(), Username: 'admin', Nama: 'Admin TU', NoHP: '', Peran: 'Admin,Sekretaris', BidangID: '', Jabatan: 'Sekretariat',
      PasswordHash: hash_(PASSWORD_AWAL, salt), Salt: salt, Aktif: 'Ya', Klaim: '', Dibuat: sekarang_(), WajibGanti: 'Ya' });
  }
  if (!baca_('Bidang').length) {
    const b = ['Pengembangan Pendidikan', 'Kerumahtanggaan', 'Pendidikan', 'Kesantrian', 'Pengembangan Tahfidzul Qur’an', 'Kesekretariatan',
      'Dakwah', 'Humas dan Media', 'Sosial', 'Ekonomi', 'Litbang dan Personalia', 'Aset dan Sarana Prasarana'];
    const s = ['Administrasi Putri', 'Kesantrian Putri', 'Kerumahtanggaan Putri', 'Pendidikan Putri', 'Sarpras Putri', 'Personalia Putri',
      'Pengembangan Tahfidzul Qur’an Putri', 'Bendahara Putri'];
    let i = 0;
    tulisBanyak_('Bidang', [], b.map(function (n) { return { ID: uid_(), Nama: n, Jenis: 'Bidang', Urutan: ++i, Aktif: 'Ya' }; })
      .concat(s.map(function (n) { return { ID: uid_(), Nama: n, Jenis: 'Seksi Putri', Urutan: ++i, Aktif: 'Ya' }; })));
  }
  if (!baca_('JenisSurat').length) {
    tulisBanyak_('JenisSurat', [], [
      { ID: uid_(), Nama: 'SK Subsidi / Beasiswa', Kode: 'KEP.BSW', NomorTerakhir: '0', Urutan: 1, Aktif: 'Ya' },
      { ID: uid_(), Nama: 'Surat Keputusan umum', Kode: 'Kep', NomorTerakhir: '0', Urutan: 2, Aktif: 'Ya' },
      { ID: uid_(), Nama: 'Surat edaran / pemberitahuan', Kode: '', NomorTerakhir: '0', Urutan: 3, Aktif: 'Ya' },
      { ID: uid_(), Nama: 'Surat keterangan santri', Kode: 'Ket', NomorTerakhir: '0', Urutan: 4, Aktif: 'Ya' },
      { ID: uid_(), Nama: 'Surat izin / mutasi santri', Kode: 'Mut', NomorTerakhir: '0', Urutan: 5, Aktif: 'Ya' },
      { ID: uid_(), Nama: 'Surat keluar umum', Kode: '', NomorTerakhir: '0', Urutan: 6, Aktif: 'Ya' }
    ]);
  }
  if (!baca_('JenisBantuan').length) {
    tulisBanyak_('JenisBantuan', [], [
      { ID: uid_(), Nama: 'Subsidi Pendidikan', Keterangan: 'Keringanan syahriyah bulanan', Kuota: '', Aktif: 'Ya', Urutan: 1 },
      { ID: uid_(), Nama: 'Beasiswa Prestasi', Keterangan: 'Hafalan, akademik, lomba', Kuota: '', Aktif: 'Ya', Urutan: 2 },
      { ID: uid_(), Nama: 'Beasiswa Yatim / Piatu / Dhuafa', Keterangan: '', Kuota: '', Aktif: 'Ya', Urutan: 3 }
    ]);
  }
  if (!baca_('Periode').length) {
    const tp = tahunPelajaranSekarang_();
    const th2 = tp.split('/')[1];
    tambah_('Periode', { ID: uid_(), TahunPelajaran: tp, Mulai: '', Selesai: '', Buka: 'Tidak', Aktif: 'Ya', Syahriyah: '{}', BerlakuSampai: th2 + '-07-31' });
  }
  cache.put('siap_' + VERSI, '1', LAMA_SESI);
}

function rapikanGanda_() {
  const lihat = {};
  hapusBanyak_('Config', baca_('Config').filter(function (r) { if (lihat[r.Kunci]) return true; lihat[r.Kunci] = 1; return false; }));
  const un = {};
  hapusBanyak_('Users', baca_('Users').filter(function (r) { const k = r.Username.toLowerCase(); if (un[k]) return true; un[k] = 1; return false; }));
  // Isi bawaan bisa tercatat dua kali bila aplikasi dibuka bersamaan (mis. tab browser + aplikasi terpasang) saat pertama kali.
  // Baris kembar digabung: rujukan dipindah ke baris yang dipertahankan, lalu kembarannya dihapus.
  gabungKembar_('Bidang', function (r) { return r.Nama.trim().toLowerCase() + '|' + r.Jenis; },
    [['Users', 'BidangID'], ['Program', 'BidangID'], ['SuratKeluar', 'BidangID']]);
  gabungKembar_('JenisSurat', function (r) { return r.Nama.trim().toLowerCase() + '|' + r.Kode; },
    [['SuratKeluar', 'JenisID']], function (simpan, kembar) {
      const n = Math.max.apply(null, [simpan].concat(kembar).map(function (r) { return Number(r.NomorTerakhir) || 0; }));
      if (n > (Number(simpan.NomorTerakhir) || 0)) { simpan.NomorTerakhir = String(n); ubah_('JenisSurat', simpan); }
    });
  gabungKembar_('JenisBantuan', function (r) { return r.Nama.trim().toLowerCase(); }, [['Pengajuan', 'JenisID']]);
  gabungKembar_('Periode', function (r) { return r.TahunPelajaran; }, [['Pengajuan', 'PeriodeID']], function (simpan, kembar) {
    if (kembar.some(function (r) { return r.Aktif === 'Ya'; }) && simpan.Aktif !== 'Ya') { simpan.Aktif = 'Ya'; ubah_('Periode', simpan); }
  });
}

function gabungKembar_(sheet, kunci, rujukan, gabung) {
  const rows = baca_(sheet), grup = {};
  rows.forEach(function (r) { const k = kunci(r); (grup[k] = grup[k] || []).push(r); });
  const dataRujukan = rujukan.map(function (x) { return { sheet: x[0], kolom: x[1], rows: baca_(x[0]) }; });
  const dipakai = function (id) { return dataRujukan.some(function (d) { return d.rows.some(function (r) { return r[d.kolom] === id; }); }); };
  const hapus = [];
  Object.keys(grup).forEach(function (k) {
    const g = grup[k]; if (g.length < 2) return;
    const simpan = g.filter(function (r) { return dipakai(r.ID); })[0] || g[0];
    const kembar = g.filter(function (r) { return r !== simpan; });
    const idKembar = kembar.map(function (r) { return r.ID; });
    dataRujukan.forEach(function (d) {
      d.rows.forEach(function (r) { if (idKembar.indexOf(r[d.kolom]) >= 0) { r[d.kolom] = simpan.ID; ubah_(d.sheet, r); } });
    });
    if (gabung) gabung(simpan, kembar);
    Array.prototype.push.apply(hapus, kembar);
  });
  if (hapus.length) hapusBanyak_(sheet, hapus);
}

function tahunPelajaranSekarang_() {
  const d = new Date(); const y = d.getFullYear();
  return d.getMonth() >= 6 ? (y + '/' + (y + 1)) : ((y - 1) + '/' + y);
}

/* ============================================================
 *  KEADAAN UNTUK ANTARMUKA
 * ============================================================ */

function state_(u) {
  const c = configObj_();
  const per = baca_('Periode').sort(function (a, b) { return b.TahunPelajaran.localeCompare(a.TahunPelajaran); });
  const pAktif = per.filter(function (p) { return p.Aktif === 'Ya'; })[0] || null;
  const bidang = baca_('Bidang').sort(urutNo_);
  const users = baca_('Users');
  const hasil = {
    versi: VERSI,
    saya: { ID: u.ID, Nama: u.Nama, Username: u.Username, NoHP: u.NoHP, Jabatan: u.Jabatan, BidangID: u.BidangID, peran: daftarPeran_(u.Peran) },
    config: publikConfig_(c),
    logo: ambilAset_('logo'),
    bidang: bidang.map(function (b) { return pilih_(b, ['ID', 'Nama', 'Jenis', 'Urutan', 'Aktif']); }),
    jenisBantuan: baca_('JenisBantuan').sort(urutNo_).map(function (j) { return pilih_(j, ['ID', 'Nama', 'Keterangan', 'Kuota', 'Aktif']); }),
    jenisSurat: baca_('JenisSurat').sort(urutNo_).map(function (j) { return pilih_(j, ['ID', 'Nama', 'Kode', 'NomorTerakhir', 'Aktif']); }),
    periode: per.map(function (p) { const o = pilih_(p, ['ID', 'TahunPelajaran', 'Mulai', 'Selesai', 'Buka', 'Aktif', 'BerlakuSampai']); o.Syahriyah = jsonAman_(p.Syahriyah, {}); return o; }),
    periodeAktif: pAktif ? pAktif.ID : '',
    staf: users.filter(function (x) { return x.Aktif === 'Ya' && daftarPeran_(x.Peran).some(function (p) { return p !== 'Wali'; }); })
      .map(function (x) { return { ID: x.ID, Nama: x.Nama, NoHP: x.NoHP, Jabatan: x.Jabatan, BidangID: x.BidangID, peran: daftarPeran_(x.Peran) }; }),
    notif: baca_('Notifikasi').filter(function (n) { return n.UserID === u.ID; })
      .sort(function (a, b) { return b.Waktu.localeCompare(a.Waktu); }).slice(0, 30)
      .map(function (n) { return pilih_(n, ['ID', 'Pesan', 'Tautan', 'Dibaca', 'Waktu']); }),
    ringkas: ringkasan_(u, pAktif)
  };
  if (punya_(u, 'Wali')) hasil.wali = dataWali_(u, pAktif);
  return hasil;
}

function publikConfig_(c) {
  const o = {};
  Object.keys(c).forEach(function (k) { o[k] = c[k]; });
  return o;
}

/** Angka-angka beranda sesuai peran. */
function ringkasan_(u, pAktif) {
  const r = {};
  const staf = !punya_(u, 'Wali') || daftarPeran_(u.Peran).length > 1;
  if (!staf) return r;
  if (pAktif) {
    const aj = baca_('Pengajuan').filter(function (p) { return p.PeriodeID === pAktif.ID && p.Status !== 'Draf'; });
    const hit = {};
    aj.forEach(function (p) { hit[p.Status] = (hit[p.Status] || 0) + 1; });
    r.pengajuan = { total: aj.length, status: hit,
      subsidiBulanan: aj.filter(function (p) { return p.Status === 'SK terbit'; }).reduce(function (a, p) { return a + Math.max(0, (Number(p.SyahriyahNormal) || 0) - (Number(p.Ditetapkan) || 0)); }, 0) };
    r.wawancaraHariIni = aj.filter(function (p) { return p.Status === 'Wawancara' && (p.JadwalWawancara || '').slice(0, 10) === hariIni_(); })
      .map(function (p) { return { ID: p.ID, Santri: namaSantri_(p.SantriID), Jam: (p.JadwalWawancara || '').slice(11, 16), Cara: p.CaraWawancara }; });
  }
  const sm = baca_('SuratMasuk');
  const bulan = hariIni_().slice(0, 7);
  r.suratMasuk = { bulanIni: sm.filter(function (s) { return (s.TanggalTerima || '').slice(0, 7) === bulan; }).length,
    menungguDisposisi: sm.filter(function (s) { return s.Status === 'Baru'; }).length };
  const sk = baca_('SuratKeluar');
  r.suratKeluar = { menungguSekretaris: sk.filter(function (s) { return s.Status === 'Menunggu sekretaris'; }).length,
    menungguPimpinan: sk.filter(function (s) { return s.Status === 'Menunggu pimpinan'; }).length,
    konsepSaya: sk.filter(function (s) { return s.PengonsepID === u.ID && ['Konsep', 'Perlu revisi', 'Disetujui'].indexOf(s.Status) >= 0; }).length };
  r.disposisiSaya = baca_('Disposisi').filter(function (d) { return d.KepadaID === u.ID && d.Status !== 'Selesai'; }).length;
  const c = configObj_();
  const prog = baca_('Program').filter(function (p) { return p.Tahun === c.tahunAktif; });
  r.program = { total: prog.length, menunggu: prog.filter(function (p) { return p.Status === 'Diajukan'; }).length,
    capaian: capaianProgram_(prog, baca_('Monitoring')) };
  if (punya_(u, 'Admin')) r.waliMenunggu = baca_('Users').filter(function (x) { return x.Aktif === 'Menunggu'; }).length;
  return r;
}

function namaSantri_(id) { const s = baca_('Santri').filter(function (x) { return x.ID === id; })[0]; return s ? s.Nama : ''; }

/* ============================================================
 *  WALI SANTRI
 * ============================================================ */

function santriWali_(u) {
  const ids = baca_('WaliSantri').filter(function (w) { return w.WaliID === u.ID; }).map(function (w) { return w.SantriID; });
  return baca_('Santri').filter(function (s) { return ids.indexOf(s.ID) >= 0; });
}

function dataWali_(u, pAktif) {
  const santri = santriWali_(u);
  const aj = baca_('Pengajuan').filter(function (p) { return p.WaliID === u.ID; });
  return {
    santri: santri.map(function (s) { return pilih_(s, ['ID'].concat(KOLOM_DASAR).concat(KOLOM_PROFIL)); }),
    pengajuan: aj.sort(function (a, b) { return b.Tanggal.localeCompare(a.Tanggal); }).map(function (p) { return ringkasPengajuan_(p); }),
    periode: pAktif ? { ID: pAktif.ID, TahunPelajaran: pAktif.TahunPelajaran, Buka: pAktif.Buka === 'Ya' && dalamMasa_(pAktif), Mulai: pAktif.Mulai, Selesai: pAktif.Selesai } : null
  };
}

function dalamMasa_(p) {
  const h = hariIni_();
  return (!p.Mulai || p.Mulai <= h) && (!p.Selesai || p.Selesai >= h);
}

function ringkasPengajuan_(p) {
  const per = baca_('Periode').filter(function (x) { return x.ID === p.PeriodeID; })[0] || {};
  const j = baca_('JenisBantuan').filter(function (x) { return x.ID === p.JenisID; })[0] || {};
  const s = baca_('Santri').filter(function (x) { return x.ID === p.SantriID; })[0] || {};
  return { ID: p.ID, PeriodeID: p.PeriodeID, TahunPelajaran: per.TahunPelajaran || '', Jenis: j.Nama || '', SantriID: p.SantriID,
    Santri: s.Nama || '', Jenjang: s.Jenjang || '', Kelas: s.Kelas || '', Kampus: s.Kampus || '', Tanggal: p.Tanggal, Status: p.Status, Pesan: p.Pesan,
    JadwalWawancara: p.JadwalWawancara, CaraWawancara: p.CaraWawancara, Ditetapkan: p.Ditetapkan, SyahriyahNormal: p.SyahriyahNormal,
    Rekomendasi: p.Rekomendasi, SKNomor: p.SKNomor, SKTanggal: p.SKTanggal, Diubah: p.Diubah };
}

/** Data untuk formulir pengajuan: profil santri + isian tahun lalu (perpanjangan). */
function formPengajuan_(d, u) {
  const s = santriWali_(u).filter(function (x) { return x.ID === d.SantriID; })[0];
  if (!s) throw galat_('Santri tidak terhubung dengan akun Anda.');
  const pAktif = periodeAktif_();
  const semua = baca_('Pengajuan').filter(function (p) { return p.SantriID === s.ID; });
  const ini = pAktif ? semua.filter(function (p) { return p.PeriodeID === pAktif.ID && p.Status !== 'Ditolak'; })[0] : null;
  const lalu = semua.filter(function (p) { return !pAktif || p.PeriodeID !== pAktif.ID; })
    .sort(function (a, b) { return b.Tanggal.localeCompare(a.Tanggal); })[0];
  const isian = {};
  KOLOM_DASAR.concat(KOLOM_PROFIL).forEach(function (k) { isian[k] = s[k] || ''; });
  let sumber = 'profil';
  if (ini) { Object.assign(isian, jsonAman_(ini.Isian, {})); sumber = 'pengajuan'; }
  else if (lalu) {
    const lama = jsonAman_(lalu.Isian, {});
    Object.keys(lama).forEach(function (k) { if (KOLOM_DASAR.indexOf(k) < 0) isian[k] = isian[k] || lama[k]; });
    if (lalu.Status === 'SK terbit') { isian.SKLama = 'Ya saya telah terdaftar di jalur beasiswa dan memiliki SK Beasiswa'; isian.NoSKLama = lalu.SKNomor; }
    sumber = 'tahun lalu';
  }
  KOLOM_DASAR.forEach(function (k) { isian[k] = s[k] || ''; });
  return { santri: pilih_(s, ['ID'].concat(KOLOM_DASAR)), isian: isian, sumber: sumber,
    pengajuan: ini ? ringkasPengajuan_(ini) : null, JenisID: ini ? ini.JenisID : '',
    berkas: ini ? daftarBerkas_('pengajuan', ini.ID) : [] };
}

const WAJIB_FORM = { Nama: 'Nama santri', Kelas: 'Kelas', Jenjang: 'Jenjang', Dusun: 'Dusun/Kampung/Jalan', Desa: 'Desa/Kelurahan',
  Kecamatan: 'Kecamatan', Kabupaten: 'Kabupaten/Kota', Provinsi: 'Provinsi', NoKK: 'Nomor Kartu Keluarga', HPKomunikasi: 'Nomor HP/WA komunikasi',
  Wawancara: 'Pilihan wawancara' };

/** Simpan draf / kirim pengajuan. d.kirim=true mengirim. */
function kirimPengajuan_(d, u) {
  const s = santriWali_(u).filter(function (x) { return x.ID === d.SantriID; })[0];
  if (!s) throw galat_('Santri tidak terhubung dengan akun Anda.');
  const pAktif = periodeAktif_();
  if (!pAktif || pAktif.Buka !== 'Ya' || !dalamMasa_(pAktif)) throw galat_('Periode pengajuan sedang ditutup.');
  const jenis = cari_('JenisBantuan', teks_(d.JenisID));
  if (jenis.Aktif !== 'Ya') throw galat_('Jenis bantuan ini sedang tidak dibuka.');
  const isianMasuk = d.Isian || {};
  const isian = {};
  Object.keys(isianMasuk).slice(0, 120).forEach(function (k) {
    if (!/^[A-Za-z0-9]{1,30}$/.test(k)) return;
    const v = isianMasuk[k];
    isian[k] = Array.isArray(v) ? v.slice(0, 20).map(function (x) { return teks_(x).slice(0, 200); }) : teks_(v).slice(0, 2000);
  });
  KOLOM_DASAR.forEach(function (k) { isian[k] = s[k] || ''; });
  if (d.kirim) {
    const kurang = Object.keys(WAJIB_FORM).filter(function (k) { return !isian[k]; }).map(function (k) { return WAJIB_FORM[k]; });
    if (kurang.length) throw galat_('Lengkapi dulu: ' + kurang.join(', ') + '.');
  }
  const semua = baca_('Pengajuan');
  let p = semua.filter(function (x) { return x.SantriID === s.ID && x.PeriodeID === pAktif.ID && x.Status !== 'Ditolak'; })[0];
  if (p && p.JenisID !== jenis.ID && semua.some(function (x) { return x.SantriID === s.ID && x.PeriodeID === pAktif.ID && x.JenisID === jenis.ID && x.ID !== p.ID && x.Status !== 'Ditolak'; }))
    throw galat_('Santri ini sudah mengajukan jenis bantuan tersebut pada periode ini.');
  if (p && ['Draf', 'Diajukan', 'Perlu dilengkapi'].indexOf(p.Status) < 0) throw galat_('Pengajuan sudah diproses petugas dan tidak dapat diubah lagi.');
  const waktu = sekarang_();
  const statusBaru = d.kirim ? 'Diajukan' : (p ? p.Status : 'Draf');
  if (p) {
    const lamaStatus = p.Status;
    p.Isian = JSON.stringify(isian); p.JenisID = jenis.ID; p.Status = statusBaru; p.Diubah = waktu; p.Oleh = u.Nama;
    if (d.kirim) { p.Tanggal = lamaStatus === 'Draf' ? waktu : p.Tanggal; p.Riwayat = tambahRiwayat_(p.Riwayat, u, lamaStatus === 'Perlu dilengkapi' ? 'Dilengkapi wali' : 'Diajukan'); }
    ubah_('Pengajuan', p);
  } else {
    p = { ID: uid_(), PeriodeID: pAktif.ID, SantriID: s.ID, WaliID: u.ID, JenisID: jenis.ID, Tanggal: waktu, Status: statusBaru,
      Isian: JSON.stringify(isian), Pesan: '', Verifikasi: '', BerkasFisik: '{}', JadwalWawancara: '', CaraWawancara: '', Skor: '{}',
      SyahriyahNormal: '', Rekomendasi: '', CatatanWawancara: '', Ditetapkan: '', TanggalKeputusan: '', SKNomor: '', SKTanggal: '', SKKode: '',
      Riwayat: tambahRiwayat_('[]', u, d.kirim ? 'Diajukan' : 'Draf dibuat'), Diubah: waktu, Oleh: u.Nama };
    tambah_('Pengajuan', p);
  }
  // Data profil (selain data dasar) ikut diperbarui ke data santri
  let ubahProfil = false;
  KOLOM_PROFIL.forEach(function (k) { if (isian[k] !== undefined && isian[k] !== s[k] && typeof isian[k] === 'string') { s[k] = isian[k]; ubahProfil = true; } });
  if (ubahProfil) { s.Diubah = waktu; ubah_('Santri', s); }
  if (d.kirim) {
    notifPeran_(['Petugas Beasiswa'], 'Pengajuan ' + jenis.Nama + ' baru: ' + s.Nama, 'pengajuan#' + p.ID);
    catat_(u, 'Kirim pengajuan', 'Pengajuan', s.Nama + ' · ' + jenis.Nama);
  }
  return { pengajuan: ringkasPengajuan_(p), state: state_(u) };
}

/* ============================================================
 *  PETUGAS BEASISWA
 * ============================================================ */

function daftarPengajuan_(d, u) {
  const pid = d.PeriodeID || (periodeAktif_() || {}).ID;
  const santri = {};
  baca_('Santri').forEach(function (s) { santri[s.ID] = s; });
  const jenis = {};
  baca_('JenisBantuan').forEach(function (j) { jenis[j.ID] = j.Nama; });
  const wali = {};
  baca_('Users').forEach(function (x) { if (punya_(x, 'Wali')) wali[x.ID] = { Nama: x.Nama, NoHP: x.NoHP }; });
  return baca_('Pengajuan').filter(function (p) { return p.PeriodeID === pid && p.Status !== 'Draf'; })
    .sort(function (a, b) { return a.Tanggal.localeCompare(b.Tanggal); })
    .map(function (p) {
      const s = santri[p.SantriID] || {};
      const isian = jsonAman_(p.Isian, {});
      return { ID: p.ID, Santri: s.Nama || '', NIS: s.NIS || '', Jenjang: s.Jenjang || '', Kelas: s.Kelas || '', Kampus: s.Kampus || '', JK: s.JK || '',
        Jenis: jenis[p.JenisID] || '', Tanggal: p.Tanggal, Status: p.Status, JadwalWawancara: p.JadwalWawancara, CaraWawancara: p.CaraWawancara,
        SyahriyahNormal: p.SyahriyahNormal, Rekomendasi: p.Rekomendasi, Ditetapkan: p.Ditetapkan, SKNomor: p.SKNomor, Skor: jsonAman_(p.Skor, {}),
        Wali: (wali[p.WaliID] || {}).Nama || '', HP: isian.HPKomunikasi || (wali[p.WaliID] || {}).NoHP || '',
        Penghasilan: isian.Penghasilan || '', Alamat: [isian.Desa, isian.Kecamatan, isian.Kabupaten].filter(String).join(', ') };
    });
}

function detailPengajuan_(d, u) {
  const p = cari_('Pengajuan', d.ID);
  const petugas = punya_(u, 'Petugas Beasiswa') || punya_(u, 'Pimpinan') || punya_(u, 'Admin');
  if (!petugas && p.WaliID !== u.ID) throw galat_('Anda tidak berhak membuka pengajuan ini.');
  const s = cari_('Santri', p.SantriID);
  const w = baca_('Users').filter(function (x) { return x.ID === p.WaliID; })[0] || {};
  const o = ringkasPengajuan_(p);
  o.Isian = jsonAman_(p.Isian, {});
  o.Santri = pilih_(s, ['ID'].concat(KOLOM_DASAR));
  o.Wali = { Nama: w.Nama || '', NoHP: w.NoHP || '' };
  o.Berkas = daftarBerkas_('pengajuan', p.ID);
  o.Riwayat = jsonAman_(p.Riwayat, []);
  if (petugas) {
    o.Verifikasi = p.Verifikasi; o.BerkasFisik = jsonAman_(p.BerkasFisik, {}); o.Skor = jsonAman_(p.Skor, {});
    o.CatatanWawancara = p.CatatanWawancara;
    o.SebelumIni = baca_('Pengajuan').filter(function (x) { return x.SantriID === p.SantriID && x.ID !== p.ID; })
      .map(function (x) { return ringkasPengajuan_(x); });
    const per = cari_('Periode', p.PeriodeID);
    o.SyahriyahJenjang = jsonAman_(per.Syahriyah, {})[s.Jenjang] || '';
  }
  return o;
}

function tambahRiwayat_(json, u, teks) {
  const r = jsonAman_(json, []);
  r.push({ w: sekarang_(), o: u.Nama, t: teks });
  return JSON.stringify(r.slice(-40));
}

function rupiahAngka_(v) {
  const s = String(v == null ? '' : v).replace(/[^0-9]/g, '');
  return s === '' ? '' : String(Number(s));
}

/** Tindakan petugas atas satu pengajuan. */
function prosesPengajuan_(d, u) {
  const p = cari_('Pengajuan', d.ID);
  if (['SK terbit'].indexOf(p.Status) >= 0 && d.aksi !== 'catatan') throw galat_('SK sudah terbit. Pengajuan tidak dapat diubah.');
  const s = cari_('Santri', p.SantriID);
  const waktu = sekarang_();
  const pesanWali = [];
  switch (d.aksi) {
    case 'verifikasi':
      p.Status = 'Verifikasi'; p.Riwayat = tambahRiwayat_(p.Riwayat, u, 'Mulai verifikasi');
      break;
    case 'lengkapi': {
      const alasan = wajib_(d.Pesan, 'Keterangan yang perlu dilengkapi');
      p.Status = 'Perlu dilengkapi'; p.Pesan = alasan.slice(0, 1000);
      p.Riwayat = tambahRiwayat_(p.Riwayat, u, 'Perlu dilengkapi: ' + alasan);
      pesanWali.push('Pengajuan ' + s.Nama + ' perlu dilengkapi: ' + alasan);
      break;
    }
    case 'jadwal': {
      const j = teks_(d.JadwalWawancara);
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(j)) throw galat_('Tanggal & jam wawancara belum lengkap.');
      const cara = ['Datang ke pondok', 'Telepon'].indexOf(d.CaraWawancara) >= 0 ? d.CaraWawancara : 'Datang ke pondok';
      p.Status = 'Wawancara'; p.JadwalWawancara = j; p.CaraWawancara = cara; p.Pesan = teks_(d.Pesan).slice(0, 1000);
      p.Riwayat = tambahRiwayat_(p.Riwayat, u, 'Jadwal wawancara ' + j.replace('T', ' ') + ' (' + cara + ')');
      pesanWali.push('Jadwal wawancara ' + s.Nama + ': ' + tglIndo_(j.slice(0, 10)) + ' pukul ' + j.slice(11) + ' (' + cara + ').');
      break;
    }
    case 'wawancara': {
      p.Skor = JSON.stringify(bersihkanSkor_(d.Skor));
      p.BerkasFisik = JSON.stringify(bersihkanCentang_(d.BerkasFisik));
      p.SyahriyahNormal = rupiahAngka_(d.SyahriyahNormal);
      p.Rekomendasi = rupiahAngka_(d.Rekomendasi);
      p.CatatanWawancara = teks_(d.CatatanWawancara).slice(0, 3000);
      if (d.keRapat) {
        if (!p.SyahriyahNormal || p.Rekomendasi === '') throw galat_('Isi syahriyah normal dan rekomendasi bayar per bulan dulu.');
        p.Status = 'Rapat'; p.Riwayat = tambahRiwayat_(p.Riwayat, u, 'Hasil wawancara dicatat, masuk rapat penetapan');
      } else p.Riwayat = tambahRiwayat_(p.Riwayat, u, 'Hasil wawancara disimpan');
      break;
    }
    case 'berkasFisik':
      p.BerkasFisik = JSON.stringify(bersihkanCentang_(d.BerkasFisik));
      p.Verifikasi = teks_(d.Verifikasi).slice(0, 2000);
      break;
    case 'tolak': {
      const alasan = wajib_(d.Pesan, 'Alasan penolakan');
      p.Status = 'Ditolak'; p.Pesan = alasan.slice(0, 1000); p.TanggalKeputusan = hariIni_();
      p.Riwayat = tambahRiwayat_(p.Riwayat, u, 'Ditolak: ' + alasan);
      jadwalkanHapusBerkas_(p.ID);
      pesanWali.push('Pengajuan ' + s.Nama + ' tidak disetujui. Alasan: ' + alasan);
      break;
    }
    case 'kembalikan':
      if (p.Status !== 'Rapat' && p.Status !== 'Ditolak') throw galat_('Hanya pengajuan di tahap rapat/ditolak yang bisa dikembalikan.');
      p.Status = 'Wawancara'; p.TanggalKeputusan = ''; p.Riwayat = tambahRiwayat_(p.Riwayat, u, 'Dikembalikan ke tahap wawancara');
      batalkanHapusBerkas_(p.ID);
      break;
    case 'catatan':
      p.Verifikasi = teks_(d.Verifikasi).slice(0, 2000);
      break;
    default:
      throw galat_('Tindakan tidak dikenal.');
  }
  p.Diubah = waktu; p.Oleh = u.Nama;
  ubah_('Pengajuan', p);
  if (pesanWali.length) tambahNotif_([p.WaliID], pesanWali[0], 'pengajuan#' + p.ID);
  catat_(u, 'Pengajuan: ' + d.aksi, 'Pengajuan', s.Nama);
  return detailPengajuan_({ ID: p.ID }, u);
}

function bersihkanSkor_(o) {
  const r = {};
  Object.keys(o || {}).slice(0, 20).forEach(function (k) { const n = Number(o[k]); if (isFinite(n) && n >= 0 && n <= 100) r[teks_(k).slice(0, 60)] = n; });
  return r;
}
function bersihkanCentang_(o) {
  const r = {};
  Object.keys(o || {}).slice(0, 20).forEach(function (k) { r[teks_(k).slice(0, 80)] = !!o[k]; });
  return r;
}

function jadwalkanHapusBerkas_(pid) {
  const tgl = tanggalTambah_(hariIni_(), MASA_BERKAS_HARI);
  tulisBanyak_('Berkas', baca_('Berkas').filter(function (b) {
    if (b.Pemilik !== 'pengajuan' || b.PemilikID !== pid) return false; b.HapusSetelah = tgl; return true;
  }), []);
}
function batalkanHapusBerkas_(pid) {
  tulisBanyak_('Berkas', baca_('Berkas').filter(function (b) {
    if (b.Pemilik !== 'pengajuan' || b.PemilikID !== pid || !b.HapusSetelah) return false; b.HapusSetelah = ''; return true;
  }), []);
}

/** Rapat penetapan: daftar {ID, Ditetapkan} → SK terbit bernomor. */
function tetapkan_(d, u) {
  const daftar = (d.daftar || []).slice(0, 300);
  if (!daftar.length) throw galat_('Tidak ada pengajuan yang ditetapkan.');
  const tanggal = teks_(d.Tanggal) || hariIni_();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) throw galat_('Tanggal SK tidak valid.');
  const semua = baca_('Pengajuan');
  const jenisSK = baca_('JenisSurat').filter(function (j) { return j.Kode === 'KEP.BSW'; })[0] || baca_('JenisSurat').sort(urutNo_)[0];
  if (!jenisSK) throw galat_('Jenis surat "SK Subsidi / Beasiswa" belum ada di Pengaturan.');
  // Periksa semua dulu
  const siap = daftar.map(function (x) {
    const p = semua.filter(function (y) { return y.ID === x.ID; })[0];
    if (!p) throw galat_('Pengajuan tidak ditemukan. Muat ulang halaman.');
    if (p.Status !== 'Rapat') throw galat_('Hanya pengajuan berstatus Rapat yang dapat ditetapkan.');
    const bayar = rupiahAngka_(x.Ditetapkan);
    if (bayar === '') throw galat_('Nominal syahriyah untuk ' + namaSantri_(p.SantriID) + ' belum diisi.');
    if (!p.SyahriyahNormal) throw galat_('Syahriyah normal untuk ' + namaSantri_(p.SantriID) + ' belum diisi.');
    return { p: p, bayar: bayar };
  });
  const hasil = [];
  siap.forEach(function (x) {
    const nomor = terbitkanNomor_(jenisSK.ID, hariIni_());
    const p = x.p;
    p.Ditetapkan = x.bayar; p.Status = 'SK terbit'; p.TanggalKeputusan = hariIni_(); p.SKNomor = nomor.nomor; p.SKTanggal = tanggal;
    p.SKKode = uid_() + uid_(); p.Diubah = sekarang_(); p.Oleh = u.Nama;
    p.Riwayat = tambahRiwayat_(p.Riwayat, u, 'Ditetapkan: bayar Rp' + Number(x.bayar).toLocaleString('id-ID') + '/bulan · SK ' + nomor.nomor);
    ubah_('Pengajuan', p);
    jadwalkanHapusBerkas_(p.ID);
    tambahNotif_([p.WaliID], 'SK subsidi ' + namaSantri_(p.SantriID) + ' telah terbit dan dapat diunduh.', 'pengajuan#' + p.ID);
    hasil.push({ ID: p.ID, SKNomor: nomor.nomor });
  });
  catat_(u, 'Rapat penetapan', 'Pengajuan', hasil.length + ' SK terbit');
  return { hasil: hasil, state: state_(u) };
}

/** Data lengkap untuk mencetak SK (petugas, pimpinan, admin, atau wali pemilik). */
function dataSK_(d, u) {
  const ids = Array.isArray(d.IDs) ? d.IDs.slice(0, 300) : [d.ID];
  const petugas = punya_(u, 'Petugas Beasiswa') || punya_(u, 'Pimpinan') || punya_(u, 'Admin');
  const c = configObj_();
  const sk = Object.assign({}, SK_DEFAULT, c.sk || {});
  const santri = {};
  baca_('Santri').forEach(function (s) { santri[s.ID] = s; });
  const periode = {};
  baca_('Periode').forEach(function (p) { periode[p.ID] = p; });
  const wali = {};
  baca_('Users').forEach(function (x) { wali[x.ID] = x; });
  const semua = baca_('Pengajuan');
  const daftar = ids.map(function (id) {
    const p = semua.filter(function (x) { return x.ID === id; })[0];
    if (!p) throw galat_('Pengajuan tidak ditemukan.');
    if (!petugas && p.WaliID !== u.ID) throw galat_('Anda tidak berhak mencetak SK ini.');
    if (p.Status !== 'SK terbit') throw galat_('SK untuk ' + namaSantri_(p.SantriID) + ' belum terbit.');
    const s = santri[p.SantriID] || {};
    const is = jsonAman_(p.Isian, {});
    const per = periode[p.PeriodeID] || {};
    return { ID: p.ID, Nomor: p.SKNomor, Tanggal: p.SKTanggal, Kode: p.SKKode, TahunPelajaran: per.TahunPelajaran || '', BerlakuSampai: per.BerlakuSampai || '',
      Nama: s.Nama || is.Nama || '', Kelas: s.Kelas || '', Jenjang: s.Jenjang || '', JK: s.JK || '',
      Ortu: is.NamaAyah || is.NamaIbu || (wali[p.WaliID] || {}).Nama || '', HP: is.HPKomunikasi || '',
      Alamat: [is.Alamat || [is.Dusun, is.RTRW].filter(String).join(' '), is.Desa].filter(String).join(', '),
      Kabupaten: is.Kabupaten || '', Provinsi: is.Provinsi || '',
      Bayar: Number(p.Ditetapkan) || 0, Subsidi: Math.max(0, (Number(p.SyahriyahNormal) || 0) - (Number(p.Ditetapkan) || 0)) };
  });
  return { sk: sk, kop: Object.assign({}, KOP_DEFAULT, c.kop || {}), logo: ambilAset_('logo'), ttd: ambilAset_('ttd'), stempel: ambilAset_('stempel'),
    hijriOffset: Number(c.hijriOffset) || 0, daftar: daftar };
}

/* ============================================================
 *  PENOMORAN SURAT
 * ============================================================ */

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** Nomor urut per jenis surat, kembali ke 001 setelah 999. Bulan & tahun dari tanggal terbit nomor. */
function terbitkanNomor_(jenisId, tanggal) {
  const j = cari_('JenisSurat', jenisId);
  const c = configObj_();
  let urut = (Number(j.NomorTerakhir) || 0) + 1;
  if (urut > MAKS_URUT) urut = 1;
  j.NomorTerakhir = String(urut);
  ubah_('JenisSurat', j);
  const tgl = /^\d{4}-\d{2}-\d{2}/.test(tanggal || '') ? tanggal : hariIni_();
  const bagian = [('00' + urut).slice(-3), c.kodeLembaga];
  if (j.Kode) bagian.push(j.Kode);
  bagian.push(ROMAWI[Number(tgl.slice(5, 7)) - 1], tgl.slice(0, 4));
  return { nomor: bagian.join('/'), urut: urut };
}

/* ============================================================
 *  PERSURATAN
 * ============================================================ */

function daftarSurat_(d, u) {
  const users = {};
  baca_('Users').forEach(function (x) { users[x.ID] = x.Nama; });
  const disp = baca_('Disposisi');
  const bolehSemua = ['Admin', 'Sekretaris', 'Pimpinan'].some(function (p) { return punya_(u, p); });
  const masuk = baca_('SuratMasuk').filter(function (s) {
    return bolehSemua || disp.some(function (x) { return x.SuratID === s.ID && x.KepadaID === u.ID; });
  }).sort(function (a, b) { return (b.TanggalTerima + b.NoAgenda).localeCompare(a.TanggalTerima + a.NoAgenda); })
    .map(function (s) {
      const o = pilih_(s, ['ID', 'NoAgenda', 'TanggalTerima', 'TanggalSurat', 'NomorSurat', 'Pengirim', 'Perihal', 'Kategori', 'Status', 'Oleh']);
      o.disposisi = disp.filter(function (x) { return x.SuratID === s.ID; }).map(function (x) {
        const r = pilih_(x, ['ID', 'Instruksi', 'Catatan', 'BatasWaktu', 'Status', 'TindakLanjut', 'Tanggal', 'Selesai', 'KepadaID']);
        r.Kepada = users[x.KepadaID] || ''; r.Dari = users[x.DariID] || ''; return r;
      });
      o.berkas = daftarBerkas_('surat-masuk', s.ID);
      return o;
    });
  const jenis = {};
  baca_('JenisSurat').forEach(function (j) { jenis[j.ID] = j.Nama; });
  const keluar = baca_('SuratKeluar').filter(function (s) {
    return bolehSemua || s.PengonsepID === u.ID || (punya_(u, 'Kabid') && s.BidangID && s.BidangID === u.BidangID);
  }).filter(function (s) { return s.Status !== 'Menunggu pimpinan' || bolehSemua || s.PengonsepID === u.ID || punya_(u, 'Kabid'); })
    .sort(function (a, b) { return b.Diubah.localeCompare(a.Diubah); })
    .map(function (s) {
      const o = pilih_(s, ['ID', 'JenisID', 'Perihal', 'Tujuan', 'BidangID', 'PengonsepID', 'Status', 'CatatanRevisi', 'Nomor', 'TanggalNomor', 'Dibuat', 'Diubah']);
      o.Jenis = jenis[s.JenisID] || ''; o.Pengonsep = users[s.PengonsepID] || '';
      o.Riwayat = jsonAman_(s.Riwayat, []);
      o.berkas = daftarBerkas_('surat', s.ID);
      return o;
    });
  return { masuk: masuk, keluar: keluar };
}

function simpanSuratMasuk_(d, u) {
  const rows = baca_('SuratMasuk');
  const perihal = wajib_(d.Perihal, 'Perihal');
  const pengirim = wajib_(d.Pengirim, 'Pengirim');
  const tglTerima = teks_(d.TanggalTerima) || hariIni_();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tglTerima)) throw galat_('Tanggal terima tidak valid.');
  const o = { TanggalTerima: tglTerima, TanggalSurat: teks_(d.TanggalSurat), NomorSurat: teks_(d.NomorSurat).slice(0, 120), Pengirim: pengirim.slice(0, 200),
    Perihal: perihal.slice(0, 500), Kategori: teks_(d.Kategori).slice(0, 60) };
  let s;
  if (d.ID) {
    s = cari_('SuratMasuk', d.ID, rows);
    Object.keys(o).forEach(function (k) { s[k] = o[k]; });
    ubah_('SuratMasuk', s);
    catat_(u, 'Ubah surat masuk', 'SuratMasuk', s.NoAgenda);
  } else {
    const th = tglTerima.slice(0, 4);
    const no = rows.filter(function (x) { return (x.NoAgenda || '').split('/')[1] === th; })
      .reduce(function (m, x) { return Math.max(m, Number((x.NoAgenda || '').split('/')[0]) || 0); }, 0) + 1;
    s = Object.assign({ ID: uid_(), NoAgenda: ('00' + no).slice(-3) + '/' + th, Status: 'Baru', Dicatat: sekarang_(), Oleh: u.Nama }, o);
    tambah_('SuratMasuk', s);
    notifPeran_(['Pimpinan'], 'Surat masuk baru menunggu disposisi: ' + s.Perihal, 'surat-masuk#' + s.ID);
    catat_(u, 'Catat surat masuk', 'SuratMasuk', s.NoAgenda + ' · ' + s.Perihal);
  }
  return { ID: s.ID, surat: daftarSurat_({}, u), state: state_(u) };
}

function disposisikan_(d, u) {
  const s = cari_('SuratMasuk', d.SuratID);
  const kepada = (d.KepadaIDs || []).filter(function (id) { return baca_('Users').some(function (x) { return x.ID === id && x.Aktif === 'Ya'; }); });
  if (!kepada.length) throw galat_('Pilih minimal satu penerima disposisi.');
  const instruksi = (d.Instruksi || []).map(function (x) { return teks_(x).slice(0, 40); }).slice(0, 8).join(', ');
  const batas = teks_(d.BatasWaktu);
  if (batas && !/^\d{4}-\d{2}-\d{2}$/.test(batas)) throw galat_('Batas waktu tidak valid.');
  const baru = kepada.map(function (id) {
    return { ID: uid_(), SuratID: s.ID, DariID: u.ID, KepadaID: id, Instruksi: instruksi, Catatan: teks_(d.Catatan).slice(0, 1500),
      BatasWaktu: batas, Status: 'Baru', TindakLanjut: '', Tanggal: sekarang_(), Selesai: '' };
  });
  tulisBanyak_('Disposisi', [], baru);
  s.Status = 'Didisposisikan'; ubah_('SuratMasuk', s);
  tambahNotif_(kepada, 'Disposisi dari ' + u.Nama + ': ' + s.Perihal + (batas ? ' (batas ' + tglIndo_(batas) + ')' : ''), 'disposisi#' + s.ID);
  catat_(u, 'Disposisi', 'SuratMasuk', s.NoAgenda + ' → ' + kepada.length + ' penerima');
  return { surat: daftarSurat_({}, u), state: state_(u) };
}

function tindakDisposisi_(d, u) {
  const x = cari_('Disposisi', d.ID);
  if (x.KepadaID !== u.ID && !punya_(u, 'Admin')) throw galat_('Disposisi ini bukan untuk Anda.');
  if (['Diproses', 'Selesai'].indexOf(d.Status) < 0) throw galat_('Status tidak dikenal.');
  x.Status = d.Status; x.TindakLanjut = teks_(d.TindakLanjut).slice(0, 2000);
  if (d.Status === 'Selesai') x.Selesai = sekarang_();
  ubah_('Disposisi', x);
  const s = cari_('SuratMasuk', x.SuratID);
  const semua = baca_('Disposisi').filter(function (y) { return y.SuratID === s.ID; });
  s.Status = semua.every(function (y) { return y.Status === 'Selesai'; }) ? 'Selesai' : 'Diproses';
  ubah_('SuratMasuk', s);
  tambahNotif_([x.DariID], u.Nama + ' menandai disposisi "' + s.Perihal + '": ' + d.Status, 'surat-masuk#' + s.ID);
  catat_(u, 'Tindak lanjut disposisi', 'SuratMasuk', s.NoAgenda + ' · ' + d.Status);
  return { surat: daftarSurat_({}, u), state: state_(u) };
}

function simpanSuratKeluar_(d, u) {
  const staf = punya_(u, 'Admin') || punya_(u, 'Sekretaris') || punya_(u, 'Kabid') || punya_(u, 'Pimpinan') || punya_(u, 'Petugas Beasiswa');
  if (!staf) throw galat_('Akses ditolak.');
  const j = cari_('JenisSurat', teks_(d.JenisID));
  const perihal = wajib_(d.Perihal, 'Perihal');
  let s;
  if (d.ID) {
    s = cari_('SuratKeluar', d.ID);
    if (s.PengonsepID !== u.ID && !punya_(u, 'Admin')) throw galat_('Hanya pengonsep yang dapat mengubah konsep ini.');
    if (['Konsep', 'Perlu revisi'].indexOf(s.Status) < 0) throw galat_('Surat sudah diajukan dan tidak dapat diubah.');
    s.JenisID = j.ID; s.Perihal = perihal.slice(0, 500); s.Tujuan = teks_(d.Tujuan).slice(0, 300); s.BidangID = teks_(d.BidangID); s.Diubah = sekarang_();
    ubah_('SuratKeluar', s);
  } else {
    s = { ID: uid_(), JenisID: j.ID, Perihal: perihal.slice(0, 500), Tujuan: teks_(d.Tujuan).slice(0, 300), BidangID: teks_(d.BidangID) || u.BidangID || '',
      PengonsepID: u.ID, Status: 'Konsep', CatatanRevisi: '', Nomor: '', NoUrut: '', TanggalNomor: '',
      Riwayat: tambahRiwayat_('[]', u, 'Konsep dibuat'), Dibuat: sekarang_(), Diubah: sekarang_() };
    tambah_('SuratKeluar', s);
    catat_(u, 'Buat konsep surat', 'SuratKeluar', s.Perihal);
  }
  return { ID: s.ID, surat: daftarSurat_({}, u), state: state_(u) };
}

/** Alur surat keluar: ajukan → sekretaris → pimpinan → nomor → final. */
function alurSuratKeluar_(d, u) {
  const s = cari_('SuratKeluar', d.ID);
  const berkas = daftarBerkas_('surat', s.ID);
  const catatan = teks_(d.Catatan).slice(0, 1500);
  switch (d.aksi) {
    case 'ajukan':
      if (s.PengonsepID !== u.ID && !punya_(u, 'Admin')) throw galat_('Hanya pengonsep yang dapat mengajukan.');
      if (['Konsep', 'Perlu revisi'].indexOf(s.Status) < 0) throw galat_('Surat tidak dalam tahap konsep.');
      if (!berkas.some(function (b) { return b.Jenis === 'Konsep'; })) throw galat_('Unggah berkas konsep surat (Word/PDF yang sudah dijadikan PDF) dulu.');
      s.Status = 'Menunggu sekretaris'; s.Riwayat = tambahRiwayat_(s.Riwayat, u, 'Diajukan untuk diperiksa');
      notifPeran_(['Sekretaris'], 'Konsep surat menunggu pemeriksaan: ' + s.Perihal, 'surat-keluar#' + s.ID);
      break;
    case 'setujuiSekretaris':
      if (!punya_(u, 'Sekretaris')) throw galat_('Hanya sekretaris yang dapat memeriksa tahap ini.');
      if (s.Status !== 'Menunggu sekretaris') throw galat_('Surat tidak menunggu pemeriksaan sekretaris.');
      s.Status = 'Menunggu pimpinan'; s.Riwayat = tambahRiwayat_(s.Riwayat, u, 'Diperiksa sekretaris' + (catatan ? ': ' + catatan : ''));
      notifPeran_(['Pimpinan'], 'Konsep surat menunggu persetujuan: ' + s.Perihal, 'surat-keluar#' + s.ID);
      break;
    case 'setujuiPimpinan': {
      if (!punya_(u, 'Pimpinan')) throw galat_('Hanya pimpinan yang dapat menyetujui.');
      if (s.Status !== 'Menunggu pimpinan') throw galat_('Surat tidak menunggu persetujuan pimpinan.');
      const n = terbitkanNomor_(s.JenisID, hariIni_());
      s.Status = 'Disetujui'; s.Nomor = n.nomor; s.NoUrut = String(n.urut); s.TanggalNomor = hariIni_();
      s.Riwayat = tambahRiwayat_(s.Riwayat, u, 'Disetujui pimpinan · nomor ' + n.nomor + (catatan ? ' · ' + catatan : ''));
      tambahNotif_([s.PengonsepID], 'Surat "' + s.Perihal + '" disetujui. Nomor: ' + n.nomor + '. Unggah PDF final yang sudah ditandatangani.', 'surat-keluar#' + s.ID);
      break;
    }
    case 'revisi':
      if (!((s.Status === 'Menunggu sekretaris' && punya_(u, 'Sekretaris')) || (s.Status === 'Menunggu pimpinan' && punya_(u, 'Pimpinan')))) throw galat_('Anda tidak dapat meminta revisi pada tahap ini.');
      if (!catatan) throw galat_('Tuliskan catatan revisi.');
      s.Status = 'Perlu revisi'; s.CatatanRevisi = catatan; s.Riwayat = tambahRiwayat_(s.Riwayat, u, 'Perlu revisi: ' + catatan);
      tambahNotif_([s.PengonsepID], 'Surat "' + s.Perihal + '" perlu revisi: ' + catatan, 'surat-keluar#' + s.ID);
      break;
    case 'final':
      if (s.PengonsepID !== u.ID && !punya_(u, 'Admin') && !punya_(u, 'Sekretaris')) throw galat_('Akses ditolak.');
      if (s.Status !== 'Disetujui') throw galat_('Surat belum disetujui pimpinan.');
      if (!berkas.some(function (b) { return b.Jenis === 'Final'; })) throw galat_('Unggah PDF final yang sudah ditandatangani dulu.');
      s.Status = 'Final'; s.Riwayat = tambahRiwayat_(s.Riwayat, u, 'PDF final diarsipkan');
      break;
    case 'batal':
      if (s.PengonsepID !== u.ID && !punya_(u, 'Admin')) throw galat_('Akses ditolak.');
      if (s.Status === 'Final') throw galat_('Surat final tidak dapat dibatalkan; buat surat pembatalan.');
      s.Status = 'Dibatalkan'; s.Riwayat = tambahRiwayat_(s.Riwayat, u, 'Dibatalkan' + (catatan ? ': ' + catatan : ''));
      break;
    default:
      throw galat_('Tindakan tidak dikenal.');
  }
  s.Diubah = sekarang_();
  ubah_('SuratKeluar', s);
  catat_(u, 'Surat keluar: ' + d.aksi, 'SuratKeluar', s.Perihal + (s.Nomor ? ' · ' + s.Nomor : ''));
  return { surat: daftarSurat_({}, u), state: state_(u) };
}

/* ============================================================
 *  PROGRAM KERJA & MONITORING
 * ============================================================ */

function capaianProgram_(prog, mon) {
  const ok = prog.filter(function (p) { return ['Disetujui', 'Selesai'].indexOf(p.Status) >= 0 && Number(p.Target) > 0; });
  if (!ok.length) return 0;
  const tot = ok.reduce(function (a, p) {
    const r = mon.filter(function (m) { return m.ProgramID === p.ID && m.Terkirim === 'Ya'; }).reduce(function (s, m) { return s + (Number(m.Realisasi) || 0); }, 0);
    return a + Math.min(1, r / Number(p.Target));
  }, 0);
  return Math.round(tot / ok.length * 100);
}

function bolehBidang_(u, bidangId) {
  return punya_(u, 'Admin') || (punya_(u, 'Kabid') && u.BidangID === bidangId);
}

/** Program & monitoring satu tahun pelajaran (penyaringan sesuai peran). */
function dataProgram_(d, u) {
  const c = configObj_();
  const tahun = teks_(d.Tahun) || c.tahunAktif;
  const lihatSemua = ['Admin', 'Pimpinan', 'Sekretaris'].some(function (p) { return punya_(u, p); });
  const prog = baca_('Program').filter(function (p) { return p.Tahun === tahun && (lihatSemua || p.BidangID === u.BidangID); });
  const ids = prog.map(function (p) { return p.ID; });
  const mon = baca_('Monitoring').filter(function (m) { return ids.indexOf(m.ProgramID) >= 0; });
  const berkas = baca_('Berkas').filter(function (b) { return b.Pemilik === 'monitoring'; });
  return {
    tahun: tahun,
    program: prog.map(function (p) {
      const o = pilih_(p, ['ID', 'Tahun', 'BidangID', 'Nama', 'Tujuan', 'Sasaran', 'PJ', 'Indikator', 'Target', 'Satuan', 'Anggaran', 'Status', 'CatatanPimpinan', 'Dibuat', 'Oleh']);
      o.Bulan = jsonAman_(p.Bulan, []);
      return o;
    }),
    monitoring: mon.map(function (m) {
      const o = pilih_(m, ['ID', 'ProgramID', 'Bulan', 'Realisasi', 'Kendala', 'TindakLanjut', 'RealisasiAnggaran', 'StatusProgram', 'Terkirim', 'Diubah', 'Oleh']);
      o.berkas = berkas.filter(function (b) { return b.PemilikID === m.ID; }).map(function (b) { return pilih_(b, ['ID', 'Jenis', 'Nama', 'Mime', 'Ukuran']); });
      return o;
    }),
    tahunList: unik_(baca_('Program').map(function (p) { return p.Tahun; }).concat([c.tahunAktif])).sort().reverse()
  };
}

function simpanProgram_(d, u) {
  const c = configObj_();
  const bidangId = teks_(d.BidangID) || u.BidangID;
  cari_('Bidang', bidangId);
  if (!bolehBidang_(u, bidangId)) throw galat_('Anda hanya dapat mengelola program bidang Anda.');
  const nama = wajib_(d.Nama, 'Nama program');
  const target = Number(String(d.Target || '').replace(',', '.'));
  if (!(target > 0)) throw galat_('Target harus berupa angka lebih dari 0.');
  const bulan = (d.Bulan || []).filter(function (b) { return /^\d{4}-\d{2}$/.test(b); }).slice(0, 12);
  const o = { BidangID: bidangId, Nama: nama.slice(0, 200), Tujuan: teks_(d.Tujuan).slice(0, 1000), Sasaran: teks_(d.Sasaran).slice(0, 500),
    PJ: teks_(d.PJ).slice(0, 100), Indikator: teks_(d.Indikator).slice(0, 500), Target: String(target), Satuan: teks_(d.Satuan).slice(0, 40),
    Bulan: JSON.stringify(bulan), Anggaran: rupiahAngka_(d.Anggaran) };
  let p;
  if (d.ID) {
    p = cari_('Program', d.ID);
    if (!bolehBidang_(u, p.BidangID)) throw galat_('Akses ditolak.');
    if (['Draf', 'Perlu revisi'].indexOf(p.Status) < 0 && !punya_(u, 'Admin')) throw galat_('Program sudah diajukan/disetujui. Minta pimpinan mengembalikan untuk revisi.');
    Object.keys(o).forEach(function (k) { p[k] = o[k]; });
    ubah_('Program', p);
  } else {
    p = Object.assign({ ID: uid_(), Tahun: teks_(d.Tahun) || c.tahunAktif, Status: 'Draf', CatatanPimpinan: '', Dibuat: sekarang_(), Oleh: u.Nama }, o);
    tambah_('Program', p);
  }
  catat_(u, 'Simpan program', 'Program', p.Nama);
  return { ID: p.ID, data: dataProgram_({ Tahun: p.Tahun }, u) };
}

function alurProgram_(d, u) {
  const p = cari_('Program', d.ID);
  const catatan = teks_(d.Catatan).slice(0, 1500);
  const bidang = cari_('Bidang', p.BidangID);
  const kabid = baca_('Users').filter(function (x) { return x.BidangID === p.BidangID && punya_(x, 'Kabid'); }).map(function (x) { return x.ID; });
  switch (d.aksi) {
    case 'ajukan':
      if (!bolehBidang_(u, p.BidangID)) throw galat_('Akses ditolak.');
      if (['Draf', 'Perlu revisi'].indexOf(p.Status) < 0) throw galat_('Program tidak dalam tahap draf.');
      p.Status = 'Diajukan';
      notifPeran_(['Pimpinan'], 'Program ' + bidang.Nama + ' menunggu persetujuan: ' + p.Nama, 'program#' + p.ID);
      break;
    case 'setujui':
    case 'revisi':
      if (!punya_(u, 'Pimpinan')) throw galat_('Hanya pimpinan yang dapat memutuskan.');
      if (p.Status !== 'Diajukan' && !(d.aksi === 'revisi' && p.Status === 'Disetujui')) throw galat_('Program tidak menunggu persetujuan.');
      if (d.aksi === 'revisi' && !catatan) throw galat_('Tuliskan catatan revisi.');
      p.Status = d.aksi === 'setujui' ? 'Disetujui' : 'Perlu revisi'; p.CatatanPimpinan = catatan;
      tambahNotif_(kabid, 'Program "' + p.Nama + '" ' + (d.aksi === 'setujui' ? 'disetujui pimpinan.' : 'perlu revisi: ' + catatan), 'program#' + p.ID);
      break;
    case 'selesai':
      if (!bolehBidang_(u, p.BidangID)) throw galat_('Akses ditolak.');
      if (p.Status !== 'Disetujui') throw galat_('Hanya program berjalan yang dapat diselesaikan.');
      p.Status = 'Selesai';
      break;
    case 'hapus':
      if (!bolehBidang_(u, p.BidangID)) throw galat_('Akses ditolak.');
      if (['Draf', 'Perlu revisi'].indexOf(p.Status) < 0) throw galat_('Program yang sudah diajukan tidak dapat dihapus.');
      hapus_('Program', p._row);
      catat_(u, 'Hapus program', 'Program', p.Nama);
      return dataProgram_({ Tahun: p.Tahun }, u);
    default:
      throw galat_('Tindakan tidak dikenal.');
  }
  ubah_('Program', p);
  catat_(u, 'Program: ' + d.aksi, 'Program', p.Nama);
  return dataProgram_({ Tahun: p.Tahun }, u);
}

function simpanMonitoring_(d, u) {
  const p = cari_('Program', d.ProgramID);
  if (!bolehBidang_(u, p.BidangID)) throw galat_('Anda hanya dapat mengisi monitoring bidang Anda.');
  if (['Disetujui', 'Selesai'].indexOf(p.Status) < 0) throw galat_('Program belum disetujui pimpinan.');
  const bulan = teks_(d.Bulan);
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw galat_('Bulan tidak valid.');
  const real = Number(String(d.Realisasi || '0').replace(',', '.'));
  if (!isFinite(real) || real < 0) throw galat_('Realisasi harus angka 0 atau lebih.');
  const rows = baca_('Monitoring');
  let m = rows.filter(function (x) { return x.ProgramID === p.ID && x.Bulan === bulan; })[0];
  const o = { Realisasi: String(real), Kendala: teks_(d.Kendala).slice(0, 2000), TindakLanjut: teks_(d.TindakLanjut).slice(0, 2000),
    RealisasiAnggaran: rupiahAngka_(d.RealisasiAnggaran), StatusProgram: ['Berjalan', 'Tertunda', 'Selesai'].indexOf(d.StatusProgram) >= 0 ? d.StatusProgram : 'Berjalan',
    Terkirim: d.kirim ? 'Ya' : (m ? m.Terkirim : 'Tidak'), Diubah: sekarang_(), Oleh: u.Nama };
  if (m) { Object.keys(o).forEach(function (k) { m[k] = o[k]; }); ubah_('Monitoring', m); }
  else { m = Object.assign({ ID: uid_(), Tahun: p.Tahun, ProgramID: p.ID, Bulan: bulan }, o); tambah_('Monitoring', m); }
  catat_(u, d.kirim ? 'Kirim monitoring' : 'Simpan monitoring', 'Monitoring', p.Nama + ' · ' + bulan);
  return { ID: m.ID, data: dataProgram_({ Tahun: p.Tahun }, u) };
}

/* ============================================================
 *  SANTRI
 * ============================================================ */

function daftarSantri_(d, u) {
  return baca_('Santri').sort(function (a, b) { return a.Nama.localeCompare(b.Nama, 'id'); })
    .map(function (s) { return pilih_(s, ['ID'].concat(KOLOM_DASAR).concat(['HPKomunikasi', 'NamaAyah', 'NamaIbu', 'Kabupaten'])); });
}

function simpanSantri_(d, u) {
  const admin = punya_(u, 'Admin');
  const rows = baca_('Santri');
  let s = d.ID ? cari_('Santri', d.ID, rows) : null;
  if (!admin) {
    if (!s || !santriWali_(u).some(function (x) { return x.ID === s.ID; })) throw galat_('Anda hanya dapat melengkapi data anak Anda.');
    KOLOM_PROFIL.forEach(function (k) { if (d[k] !== undefined) s[k] = teks_(d[k]).slice(0, 300); });
    s.Diubah = sekarang_(); ubah_('Santri', s);
    catat_(u, 'Lengkapi data santri', 'Santri', s.Nama);
    return state_(u);
  }
  const nama = wajib_(d.Nama, 'Nama santri');
  const nis = teks_(d.NIS);
  if (nis && rows.some(function (x) { return x.ID !== d.ID && x.NIS === nis; })) throw galat_('NIS ' + nis + ' sudah dipakai.');
  const o = {};
  KOLOM_DASAR.concat(KOLOM_PROFIL).forEach(function (k) { if (d[k] !== undefined) o[k] = teks_(d[k]).slice(0, 300); });
  o.Nama = nama; o.NIS = nis;
  if (!o.Status) o.Status = 'Aktif';
  if (s) { Object.keys(o).forEach(function (k) { s[k] = o[k]; }); s.Diubah = sekarang_(); ubah_('Santri', s); }
  else { s = Object.assign({ ID: uid_(), Dibuat: sekarang_(), Diubah: sekarang_() }, o); tambah_('Santri', s); }
  catat_(u, 'Simpan santri', 'Santri', s.Nama);
  return { ID: s.ID, santri: daftarSantri_({}, u) };
}

/** Tempel dari Excel: NIS · Nama · L/P · Jenjang · Kelas · Kampus · Status. */
function imporSantri_(d, u) {
  const rows = baca_('Santri');
  const ubahList = [], baru = [];
  (d.baris || []).slice(0, 2000).forEach(function (b) {
    const nama = teks_(b.Nama); if (!nama) return;
    const nis = teks_(b.NIS);
    const jk = /^p/i.test(teks_(b.JK)) ? 'PEREMPUAN' : (/^l/i.test(teks_(b.JK)) ? 'LAKI-LAKI' : '');
    const lama = nis ? rows.filter(function (x) { return x.NIS === nis; })[0] : null;
    const o = { Nama: nama, JK: jk, Jenjang: teks_(b.Jenjang).toUpperCase(), Kelas: teks_(b.Kelas).toUpperCase(), Kampus: teks_(b.Kampus), Status: teks_(b.Status) || 'Aktif' };
    if (lama) { Object.keys(o).forEach(function (k) { if (o[k]) lama[k] = o[k]; }); lama.Diubah = sekarang_(); ubahList.push(lama); }
    else if (!nis || !baru.some(function (x) { return x.NIS === nis; })) baru.push(Object.assign({ ID: uid_(), NIS: nis, Dibuat: sekarang_(), Diubah: sekarang_() }, o));
  });
  tulisBanyak_('Santri', ubahList, baru);
  catat_(u, 'Impor santri', 'Santri', baru.length + ' baru, ' + ubahList.length + ' diperbarui');
  return { pesan: baru.length + ' santri baru, ' + ubahList.length + ' diperbarui.', santri: daftarSantri_({}, u) };
}

/* ============================================================
 *  PENGATURAN & AKUN (Admin)
 * ============================================================ */

function dataAdmin_(d, u) {
  const users = baca_('Users');
  const ws = baca_('WaliSantri');
  const santri = {};
  baca_('Santri').forEach(function (s) { santri[s.ID] = s; });
  return {
    users: users.map(function (x) {
      const o = pilih_(x, ['ID', 'Username', 'Nama', 'NoHP', 'Peran', 'BidangID', 'Jabatan', 'Aktif', 'Dibuat']);
      o.Klaim = jsonAman_(x.Klaim, []);
      o.santri = ws.filter(function (w) { return w.WaliID === x.ID; }).map(function (w) { const s = santri[w.SantriID] || {}; return { ID: w.SantriID, Nama: s.Nama || '', NIS: s.NIS || '', Hubungan: w.Hubungan }; });
      return o;
    })
  };
}

function simpanUser_(d, u) {
  const rows = baca_('Users');
  const peran = (d.Peran || []).filter(function (p) { return PERAN.indexOf(p) >= 0; });
  if (!peran.length) throw galat_('Pilih minimal satu peran.');
  const nama = wajib_(d.Nama, 'Nama');
  const hp = normalHP_(d.NoHP);
  let un = teks_(d.Username).toLowerCase() || hp;
  if (!/^[a-z0-9._-]{3,30}$/.test(un)) throw galat_('Username 3–30 huruf kecil/angka tanpa spasi (atau isi nomor HP).');
  if (rows.some(function (x) { return x.ID !== d.ID && x.Username.toLowerCase() === un; })) throw galat_('Username sudah dipakai.');
  if (hp && rows.some(function (x) { return x.ID !== d.ID && x.NoHP && normalHP_(x.NoHP) === hp; })) throw galat_('Nomor HP sudah dipakai akun lain.');
  if (peran.indexOf('Kabid') >= 0 && !d.BidangID) throw galat_('Pilih bidang untuk peran Kabid.');
  if (d.ID) {
    const r = cari_('Users', d.ID, rows);
    if (r.ID === u.ID && peran.indexOf('Admin') < 0) throw galat_('Anda tidak dapat mencabut peran Admin akun sendiri.');
    if (r.ID === u.ID && d.Aktif !== 'Ya') throw galat_('Anda tidak dapat menonaktifkan akun sendiri.');
    r.Username = un; r.Nama = nama.slice(0, 100); r.NoHP = hp; r.Peran = peran.join(','); r.BidangID = teks_(d.BidangID); r.Jabatan = teks_(d.Jabatan).slice(0, 100);
    r.Aktif = ['Ya', 'Tidak', 'Menunggu', 'Ditolak'].indexOf(d.Aktif) >= 0 ? d.Aktif : 'Ya';
    ubah_('Users', r);
    catat_(u, 'Ubah akun', 'Users', r.Nama);
  } else {
    const salt = uid_();
    tambah_('Users', { ID: uid_(), Username: un, Nama: nama.slice(0, 100), NoHP: hp, Peran: peran.join(','), BidangID: teks_(d.BidangID), Jabatan: teks_(d.Jabatan).slice(0, 100),
      PasswordHash: hash_(PASSWORD_AWAL, salt), Salt: salt, Aktif: 'Ya', Klaim: '', Dibuat: sekarang_(), WajibGanti: 'Ya' });
    catat_(u, 'Buat akun', 'Users', nama);
  }
  return dataAdmin_({}, u);
}

function resetPassword_(d, u) {
  const r = cari_('Users', d.ID);
  r.Salt = uid_(); r.PasswordHash = hash_(PASSWORD_AWAL, r.Salt); r.WajibGanti = 'Ya';
  ubah_('Users', r);
  catat_(u, 'Reset password', 'Users', r.Nama);
  return dataAdmin_({}, u);
}

function gantiPassword_(d, u) {
  const r = cari_('Users', u.ID);
  if (hash_(String(d.lama || ''), r.Salt) !== r.PasswordHash) throw galat_('Password lama salah.');
  const pw = String(d.baru || '');
  if (pw.length < 6) throw galat_('Password baru minimal 6 karakter.');
  if (pw === PASSWORD_AWAL) throw galat_('Password baru tidak boleh sama dengan password awal.');
  r.Salt = uid_(); r.PasswordHash = hash_(pw, r.Salt); r.WajibGanti = 'Tidak';
  ubah_('Users', r);
  catat_(u, 'Ganti password', 'Users', '');
  return state_(u);
}

/** Setujui / tolak pendaftaran wali, sekaligus menghubungkan santri. */
function setujuiWali_(d, u) {
  const r = cari_('Users', d.ID);
  if (!punya_(r, 'Wali')) throw galat_('Akun ini bukan akun wali.');
  if (d.tolak) {
    r.Aktif = 'Ditolak'; ubah_('Users', r);
    catat_(u, 'Tolak pendaftaran wali', 'Users', r.Nama);
    return dataAdmin_({}, u);
  }
  const ids = (d.SantriIDs || []).filter(function (id) { return baca_('Santri').some(function (s) { return s.ID === id; }); });
  if (!ids.length) throw galat_('Pilih santri yang dihubungkan dengan wali ini.');
  hubungkan_(r.ID, ids, teks_(d.Hubungan));
  r.Aktif = 'Ya'; ubah_('Users', r);
  catat_(u, 'Setujui wali', 'Users', r.Nama + ' · ' + ids.length + ' santri');
  return dataAdmin_({}, u);
}

function hubungkanSantri_(d, u) {
  const r = cari_('Users', d.WaliID);
  if (d.lepas) {
    hapusBanyak_('WaliSantri', baca_('WaliSantri').filter(function (w) { return w.WaliID === r.ID && w.SantriID === d.SantriID; }));
  } else {
    cari_('Santri', d.SantriID);
    hubungkan_(r.ID, [d.SantriID], teks_(d.Hubungan));
  }
  catat_(u, d.lepas ? 'Lepas santri dari wali' : 'Hubungkan santri', 'WaliSantri', r.Nama);
  return dataAdmin_({}, u);
}

function hubungkan_(waliId, ids, hub) {
  // Pengajuan hasil impor (belum punya akun wali) ikut terhubung ke wali ini
  tulisBanyak_('Pengajuan', baca_('Pengajuan').filter(function (p) { if (p.WaliID || ids.indexOf(p.SantriID) < 0) return false; p.WaliID = waliId; return true; }), []);
  const ada = baca_('WaliSantri').filter(function (w) { return w.WaliID === waliId; }).map(function (w) { return w.SantriID; });
  tulisBanyak_('WaliSantri', [], ids.filter(function (id) { return ada.indexOf(id) < 0; })
    .map(function (id) { return { ID: uid_(), WaliID: waliId, SantriID: id, Hubungan: hub || 'Orang tua', Dibuat: sekarang_() }; }));
}

function simpanConfig_(d, u) {
  const izin = Object.keys(CONFIG_DEFAULT);
  const rows = baca_('Config');
  Object.keys(d).forEach(function (k) {
    if (izin.indexOf(k) < 0) return;
    let v = d[k];
    if (typeof v !== 'string') v = JSON.stringify(v);
    v = String(v).slice(0, 20000);
    if (k === 'tahunAktif' && !/^\d{4}\/\d{4}$/.test(v)) throw galat_('Tahun pelajaran ditulis seperti 2026/2027.');
    if (k === 'hijriOffset' && !/^-?[0-3]$/.test(v)) throw galat_('Koreksi Hijriah antara -3 dan 3 hari.');
    const sama = rows.filter(function (x) { return x.Kunci === k; });
    if (sama.length) tulisBanyak_('Config', sama.map(function (r) { r.Nilai = v; return r; }), []);
    else tambah_('Config', { Kunci: k, Nilai: v });
  });
  catat_(u, 'Ubah pengaturan', 'Config', Object.keys(d).join(', '));
  return state_(u);
}

function simpanBidang_(d, u) {
  const nama = wajib_(d.Nama, 'Nama bidang');
  const rows = baca_('Bidang');
  const jenis = d.Jenis === 'Seksi Putri' ? 'Seksi Putri' : 'Bidang';
  if (d.ID) { const r = cari_('Bidang', d.ID, rows); r.Nama = nama.slice(0, 120); r.Jenis = jenis; r.Aktif = d.Aktif === 'Tidak' ? 'Tidak' : 'Ya'; ubah_('Bidang', r); }
  else tambah_('Bidang', { ID: uid_(), Nama: nama.slice(0, 120), Jenis: jenis, Urutan: maxUrut_(rows) + 1, Aktif: 'Ya' });
  catat_(u, 'Simpan bidang', 'Bidang', nama);
  return state_(u);
}

function hapusBidang_(d, u) {
  const r = cari_('Bidang', d.ID);
  if (baca_('Program').some(function (p) { return p.BidangID === r.ID; })) throw galat_('Bidang sudah punya program; nonaktifkan saja.');
  hapus_('Bidang', r._row);
  catat_(u, 'Hapus bidang', 'Bidang', r.Nama);
  return state_(u);
}

function simpanJenisSurat_(d, u) {
  const nama = wajib_(d.Nama, 'Nama jenis surat');
  const kode = teks_(d.Kode);
  if (kode && !/^[A-Za-z0-9.\-]{1,20}$/.test(kode)) throw galat_('Kode hanya huruf, angka, titik, atau tanda hubung.');
  const no = Math.floor(Number(d.NomorTerakhir) || 0);
  if (no < 0 || no > MAKS_URUT) throw galat_('Nomor terakhir 0–' + MAKS_URUT + '.');
  const rows = baca_('JenisSurat');
  if (d.ID) { const r = cari_('JenisSurat', d.ID, rows); r.Nama = nama.slice(0, 100); r.Kode = kode; r.NomorTerakhir = String(no); r.Aktif = d.Aktif === 'Tidak' ? 'Tidak' : 'Ya'; ubah_('JenisSurat', r); }
  else tambah_('JenisSurat', { ID: uid_(), Nama: nama.slice(0, 100), Kode: kode, NomorTerakhir: String(no), Urutan: maxUrut_(rows) + 1, Aktif: 'Ya' });
  catat_(u, 'Simpan jenis surat', 'JenisSurat', nama + ' (' + kode + ') no. terakhir ' + no);
  return state_(u);
}

function simpanJenisBantuan_(d, u) {
  const nama = wajib_(d.Nama, 'Nama jenis bantuan');
  const rows = baca_('JenisBantuan');
  const o = { Nama: nama.slice(0, 100), Keterangan: teks_(d.Keterangan).slice(0, 300), Kuota: teks_(d.Kuota).replace(/[^0-9]/g, ''), Aktif: d.Aktif === 'Tidak' ? 'Tidak' : 'Ya' };
  if (d.ID) { const r = cari_('JenisBantuan', d.ID, rows); Object.keys(o).forEach(function (k) { r[k] = o[k]; }); ubah_('JenisBantuan', r); }
  else tambah_('JenisBantuan', Object.assign({ ID: uid_(), Urutan: maxUrut_(rows) + 1 }, o));
  catat_(u, 'Simpan jenis bantuan', 'JenisBantuan', nama);
  return state_(u);
}

function simpanPeriode_(d, u) {
  const tp = wajib_(d.TahunPelajaran, 'Tahun pelajaran');
  if (!/^\d{4}\/\d{4}$/.test(tp)) throw galat_('Tahun pelajaran ditulis seperti 2026/2027.');
  ['Mulai', 'Selesai', 'BerlakuSampai'].forEach(function (k) { if (d[k] && !/^\d{4}-\d{2}-\d{2}$/.test(d[k])) throw galat_('Tanggal ' + k + ' tidak valid.'); });
  const rows = baca_('Periode');
  if (rows.some(function (x) { return x.ID !== d.ID && x.TahunPelajaran === tp; })) throw galat_('Periode ' + tp + ' sudah ada.');
  const sy = {};
  Object.keys(d.Syahriyah || {}).forEach(function (k) { const v = rupiahAngka_(d.Syahriyah[k]); if (v) sy[teks_(k)] = Number(v); });
  const o = { TahunPelajaran: tp, Mulai: teks_(d.Mulai), Selesai: teks_(d.Selesai), Buka: d.Buka === 'Ya' ? 'Ya' : 'Tidak',
    Syahriyah: JSON.stringify(sy), BerlakuSampai: teks_(d.BerlakuSampai) || (tp.split('/')[1] + '-07-31') };
  let r;
  if (d.ID) { r = cari_('Periode', d.ID, rows); Object.keys(o).forEach(function (k) { r[k] = o[k]; }); ubah_('Periode', r); }
  else { r = Object.assign({ ID: uid_(), Aktif: rows.length ? 'Tidak' : 'Ya' }, o); tambah_('Periode', r); }
  if (d.jadikanAktif) {
    tulisBanyak_('Periode', baca_('Periode').filter(function (x) { const v = x.ID === r.ID ? 'Ya' : 'Tidak'; if (x.Aktif === v) return false; x.Aktif = v; return true; }), []);
  }
  catat_(u, 'Simpan periode', 'Periode', tp + ' · buka: ' + o.Buka);
  return state_(u);
}

function lihatLog_(d, u) {
  return baca_('Log').sort(function (a, b) { return b.Waktu.localeCompare(a.Waktu); }).slice(0, 500)
    .map(function (l) { return pilih_(l, ['Waktu', 'Nama', 'Aksi', 'Objek', 'Ket']); });
}


/* ============================================================
 *  IMPOR DATA LAMA (Admin) — ditempel dari Excel/Google Sheets
 * ============================================================ */

function cariAtauBuatSantri_(o, santriList, baru) {
  const nis = teks_(o.NIS), nama = teks_(o.Nama);
  let s = (nis && santriList.filter(function (x) { return x.NIS === nis; })[0]) ||
    santriList.filter(function (x) { return x.Nama.toLowerCase() === nama.toLowerCase(); })[0] ||
    baru.filter(function (x) { return (nis && x.NIS === nis) || x.Nama.toLowerCase() === nama.toLowerCase(); })[0];
  if (s) return s;
  s = { ID: uid_(), NIS: nis, Nama: nama, JK: teks_(o.JK), Jenjang: teks_(o.Jenjang), Kelas: teks_(o.Kelas), Kampus: '', Status: o.Status || 'Aktif', Dibuat: sekarang_(), Diubah: sekarang_(), Impor: o.Impor || '' };
  baru.push(s);
  return s;
}

function periodeUntuk_(tp, rows, baruPer, kode) {
  let p = rows.concat(baruPer).filter(function (x) { return x.TahunPelajaran === tp; })[0];
  if (!p) { p = { ID: uid_(), TahunPelajaran: tp, Mulai: '', Selesai: '', Buka: 'Tidak', Aktif: 'Tidak', Syahriyah: '{}', BerlakuSampai: tp.split('/')[1] + '-07-31', Impor: kode || '' }; baruPer.push(p); }
  return p;
}

function imporLama_(d, u) {
  const jenis = d.jenis, baris = (d.baris || []).slice(0, 3000);
  if (!baris.length) throw galat_('Tidak ada baris yang diimpor.');
  const kodeImpor = jenis + ':' + uid_();
  const santri = baca_('Santri'), baruSantri = [];
  let n = 0, lewat = 0;
  if (jenis === 'formulir') {
    const per = periodeAktif_();
    if (!per) throw galat_('Belum ada periode aktif.');
    const jb = baca_('JenisBantuan').sort(urutNo_)[0];
    const aj = baca_('Pengajuan'), baru = [];
    baris.forEach(function (b) {
      const is = b.Isian || {};
      if (!teks_(is.Nama)) { lewat++; return; }
      const s = cariAtauBuatSantri_({ NIS: is.NIS, Nama: is.Nama, JK: is.JK, Jenjang: is.Jenjang, Kelas: is.Kelas, Status: 'Calon', Impor: kodeImpor }, santri, baruSantri);
      if (aj.concat(baru).some(function (p) { return p.SantriID === s.ID && p.PeriodeID === per.ID; })) { lewat++; return; }
      const isian = {};
      Object.keys(is).forEach(function (k) { if (/^[A-Za-z0-9]{1,30}$/.test(k)) isian[k] = Array.isArray(is[k]) ? is[k].map(teks_) : teks_(is[k]).slice(0, 2000); });
      KOLOM_PROFIL.forEach(function (k) { if (isian[k] && !s[k] && typeof isian[k] === 'string') { s[k] = isian[k]; if (s._row) s._ubah = true; } });
      const tgl = /^\d{4}-\d{2}-\d{2}/.test(b.Tanggal || '') ? b.Tanggal : sekarang_();
      baru.push({ ID: uid_(), PeriodeID: per.ID, SantriID: s.ID, WaliID: '', JenisID: jb ? jb.ID : '', Tanggal: tgl, Status: 'Diajukan', Isian: JSON.stringify(isian),
        Pesan: '', Verifikasi: 'Diimpor dari Google Form', BerkasFisik: '{}', JadwalWawancara: '', CaraWawancara: '', Skor: '{}', SyahriyahNormal: '', Rekomendasi: '',
        CatatanWawancara: '', Ditetapkan: '', TanggalKeputusan: '', SKNomor: '', SKTanggal: '', SKKode: '', Riwayat: tambahRiwayat_('[]', u, 'Diimpor dari Google Form'), Diubah: sekarang_(), Oleh: u.Nama, Impor: kodeImpor });
      n++;
    });
    tulisBanyak_('Santri', santri.filter(function (s) { return s._ubah; }), baruSantri);
    tulisBanyak_('Pengajuan', [], baru);
  } else if (jenis === 'penerima') {
    const perRows = baca_('Periode'), baruPer = [];
    const aj = baca_('Pengajuan'), baru = [];
    const jb = baca_('JenisBantuan').sort(urutNo_)[0];
    baris.forEach(function (b) {
      const tp = teks_(b.TahunPelajaran), nomor = teks_(b.NomorSK);
      if (!/^\d{4}\/\d{4}$/.test(tp) || !teks_(b.Nama)) { lewat++; return; }
      const per = periodeUntuk_(tp, perRows, baruPer, kodeImpor);
      const s = cariAtauBuatSantri_({ NIS: b.NIS, Nama: b.Nama, Jenjang: b.Jenjang, Kelas: b.Kelas, Impor: kodeImpor }, santri, baruSantri);
      if (aj.concat(baru).some(function (p) { return p.SantriID === s.ID && p.PeriodeID === per.ID; })) { lewat++; return; }
      const tgl = /^\d{4}-\d{2}-\d{2}$/.test(b.Tanggal || '') ? b.Tanggal : '';
      baru.push({ ID: uid_(), PeriodeID: per.ID, SantriID: s.ID, WaliID: '', JenisID: jb ? jb.ID : '', Tanggal: tgl || sekarang_(), Status: 'SK terbit',
        Isian: JSON.stringify({ Nama: s.Nama, Jenjang: s.Jenjang, Kelas: s.Kelas }), Pesan: '', Verifikasi: 'Diimpor dari data penerima lama', BerkasFisik: '{}',
        JadwalWawancara: '', CaraWawancara: '', Skor: '{}', SyahriyahNormal: rupiahAngka_(b.Normal), Rekomendasi: '', CatatanWawancara: '', Ditetapkan: rupiahAngka_(b.Bayar),
        TanggalKeputusan: tgl, SKNomor: nomor, SKTanggal: tgl, SKKode: uid_() + uid_(), Riwayat: tambahRiwayat_('[]', u, 'Diimpor: SK ' + nomor), Diubah: sekarang_(), Oleh: u.Nama, Impor: kodeImpor });
      n++;
    });
    tulisBanyak_('Periode', [], baruPer);
    tulisBanyak_('Santri', [], baruSantri);
    tulisBanyak_('Pengajuan', [], baru);
  } else if (jenis === 'suratMasuk') {
    const rows = baca_('SuratMasuk'), baru = [];
    baris.forEach(function (b) {
      if (!teks_(b.Perihal) && !teks_(b.Pengirim)) { lewat++; return; }
      const tg = /^\d{4}-\d{2}-\d{2}$/.test(b.TanggalTerima || '') ? b.TanggalTerima : '';
      baru.push({ ID: uid_(), NoAgenda: teks_(b.NoAgenda).slice(0, 30) || ('L' + (rows.length + baru.length + 1)), TanggalTerima: tg, TanggalSurat: /^\d{4}-\d{2}-\d{2}$/.test(b.TanggalSurat || '') ? b.TanggalSurat : '',
        NomorSurat: teks_(b.NomorSurat).slice(0, 120), Pengirim: teks_(b.Pengirim).slice(0, 200), Perihal: teks_(b.Perihal).slice(0, 500), Kategori: teks_(b.Kategori).slice(0, 60) || 'Lainnya',
        Status: 'Selesai', Dicatat: sekarang_(), Oleh: 'Impor buku agenda', Impor: kodeImpor });
      n++;
    });
    tulisBanyak_('SuratMasuk', [], baru);
  } else if (jenis === 'suratKeluar') {
    const js = baca_('JenisSurat').sort(urutNo_), baru = [];
    const umum = js.filter(function (j) { return /umum/i.test(j.Nama) && /keluar/i.test(j.Nama); })[0] || js[js.length - 1];
    baris.forEach(function (b) {
      if (!teks_(b.Nomor) && !teks_(b.Perihal)) { lewat++; return; }
      const nmJ = teks_(b.Jenis).toLowerCase();
      const j = (nmJ && js.filter(function (x) { return x.Nama.toLowerCase().indexOf(nmJ) >= 0 || (x.Kode && x.Kode.toLowerCase() === nmJ); })[0]) || umum;
      const tg = /^\d{4}-\d{2}-\d{2}$/.test(b.Tanggal || '') ? b.Tanggal : '';
      baru.push({ ID: uid_(), JenisID: j ? j.ID : '', Perihal: teks_(b.Perihal).slice(0, 500) || '(tanpa perihal)', Tujuan: teks_(b.Tujuan).slice(0, 300), BidangID: '', PengonsepID: u.ID,
        Status: 'Final', CatatanRevisi: '', Nomor: teks_(b.Nomor).slice(0, 120), NoUrut: '', TanggalNomor: tg, Riwayat: tambahRiwayat_('[]', u, 'Diimpor dari buku agenda lama'), Dibuat: sekarang_(), Diubah: sekarang_(), Impor: kodeImpor });
      n++;
    });
    tulisBanyak_('SuratKeluar', [], baru);
  } else throw galat_('Jenis impor tidak dikenal.');
  catat_(u, 'Impor data lama', jenis, n + ' baris' + (lewat ? ', ' + lewat + ' dilewati' : ''));
  return { pesan: n + ' baris diimpor' + (lewat ? ', ' + lewat + ' dilewati (kosong/ganda)' : '') + (baruSantri.length ? '; ' + baruSantri.length + ' santri baru dibuat' : '') + '. Bila keliru, hapus lewat Riwayat impor.', riwayat: riwayatImpor_({}, u), state: state_(u) };
}


/* ---------- Hapus data yang salah input (Admin) ----------
 * Data yang sudah dipakai data lain tidak dihapus agar riwayat tetap utuh; Admin diarahkan untuk menonaktifkannya.
 * Berkas unggahan ikut dijadwalkan terhapus (dibersihkan cron harian dari penyimpanan). */
function jadwalHapusBerkas_(pemilik, id) {
  const hari = hariIni_();
  const daftar = baca_('Berkas').filter(function (b) { return pemilik.indexOf(b.Pemilik) >= 0 && b.PemilikID === id; });
  daftar.forEach(function (b) { b.HapusSetelah = hari; b.PemilikID = 'dihapus:' + b.PemilikID; });
  tulisBanyak_('Berkas', daftar, []);
  return daftar.length;
}

function hapusData_(d, u) {
  const jenis = teks_(d.jenis), id = teks_(d.ID);
  const pakai = function (sheet, kolom) { return baca_(sheet).filter(function (r) { return r[kolom] === id; }).length; };
  let ket = '', hasil = {};
  if (jenis === 'santri') {
    const s = cari_('Santri', id);
    const n = pakai('Pengajuan', 'SantriID');
    if (n) throw galat_(s.Nama + ' sudah punya ' + n + ' pengajuan. Hapus pengajuannya dulu, atau ubah status santri menjadi Keluar/Lulus.');
    hapusBanyak_('WaliSantri', baca_('WaliSantri').filter(function (w) { return w.SantriID === id; }));
    hapus_('Santri', s._row); ket = s.Nama + ' (' + (s.NIS || '-') + ')';
  } else if (jenis === 'jenisSurat') {
    const j = cari_('JenisSurat', id);
    if (j.Kode === 'KEP.BSW') throw galat_('Jenis surat ini dipakai untuk nomor SK subsidi, tidak dapat dihapus.');
    const n = pakai('SuratKeluar', 'JenisID');
    if (n) throw galat_('Jenis surat ini sudah dipakai ' + n + ' surat. Nonaktifkan saja.');
    hapus_('JenisSurat', j._row); ket = j.Nama;
  } else if (jenis === 'jenisBantuan') {
    const j = cari_('JenisBantuan', id);
    const n = pakai('Pengajuan', 'JenisID');
    if (n) throw galat_('Jenis bantuan ini sudah dipakai ' + n + ' pengajuan. Ubah statusnya menjadi Ditutup saja.');
    hapus_('JenisBantuan', j._row); ket = j.Nama;
  } else if (jenis === 'periode') {
    const p = cari_('Periode', id);
    if (p.Aktif === 'Ya') throw galat_('Periode aktif tidak dapat dihapus. Jadikan periode lain aktif lebih dulu.');
    const n = pakai('Pengajuan', 'PeriodeID');
    if (n) throw galat_('Periode ini sudah berisi ' + n + ' pengajuan.');
    hapus_('Periode', p._row); ket = p.TahunPelajaran;
  } else if (jenis === 'suratMasuk') {
    const x = cari_('SuratMasuk', id);
    hapusBanyak_('Disposisi', baca_('Disposisi').filter(function (y) { return y.SuratID === id; }));
    jadwalHapusBerkas_(['surat-masuk'], id);
    hapus_('SuratMasuk', cari_('SuratMasuk', id)._row); ket = x.NoAgenda + ' · ' + x.Perihal;
    hasil.surat = daftarSurat_({}, u);
  } else if (jenis === 'suratKeluar') {
    const x = cari_('SuratKeluar', id);
    if (x.NoUrut) throw galat_('Surat ini sudah mendapat nomor ' + x.Nomor + ' dari aplikasi; gunakan Batalkan agar nomornya tetap tercatat.');
    jadwalHapusBerkas_(['surat'], id);
    hapus_('SuratKeluar', cari_('SuratKeluar', id)._row); ket = (x.Nomor || 'tanpa nomor') + ' · ' + x.Perihal;
    hasil.surat = daftarSurat_({}, u);
  } else if (jenis === 'user') {
    const x = cari_('Users', id);
    if (x.ID === u.ID) throw galat_('Tidak dapat menghapus akun sendiri.');
    if (/Admin/.test(x.Peran) && baca_('Users').filter(function (y) { return /Admin/.test(y.Peran) && y.Aktif === 'Ya'; }).length < 2) throw galat_('Ini satu-satunya Admin aktif.');
    const n = pakai('Pengajuan', 'WaliID') + pakai('SuratKeluar', 'PengonsepID') + pakai('Disposisi', 'DariID') + pakai('Disposisi', 'KepadaID');
    if (n) throw galat_(x.Nama + ' sudah tercatat di ' + n + ' pengajuan/surat/disposisi. Ubah statusnya menjadi Nonaktif agar tidak bisa masuk lagi.');
    hapusBanyak_('WaliSantri', baca_('WaliSantri').filter(function (w) { return w.WaliID === id; }));
    hapusBanyak_('Notifikasi', baca_('Notifikasi').filter(function (w) { return w.UserID === id; }));
    hapus_('Users', cari_('Users', id)._row); ket = x.Nama + ' (' + x.Username + ')';
  } else throw galat_('Jenis data tidak dikenal.');
  catat_(u, 'Hapus data', jenis, ket);
  hasil.state = state_(u); hasil.pesan = 'Dihapus: ' + ket;
  return hasil;
}

/* ---------- Riwayat & pembatalan impor ---------- */
const LABEL_IMPOR = { formulir: 'Jawaban Google Form', penerima: 'Penerima & SK lama', suratMasuk: 'Buku agenda surat masuk', suratKeluar: 'Buku agenda surat keluar' };

/** Kode impor sebuah baris. Baris hasil impor versi lama (sebelum ada penanda) dikenali dari ciri & waktunya. */
function kodeImporBaris_(sheet, r) {
  if (r.Impor) return r.Impor;
  if (sheet === 'Pengajuan') {
    if (r.Verifikasi === 'Diimpor dari Google Form') return 'formulir:lama' + r.Diubah;
    if (r.Verifikasi === 'Diimpor dari data penerima lama') return 'penerima:lama' + r.Diubah;
  }
  if (sheet === 'SuratMasuk' && r.Oleh === 'Impor buku agenda') return 'suratMasuk:lama' + r.Dicatat;
  if (sheet === 'SuratKeluar' && /Diimpor dari buku agenda lama/.test(r.Riwayat || '')) return 'suratKeluar:lama' + r.Dibuat;
  return '';
}

function kelompokImpor_() {
  const g = {};
  const tambah = function (kode, sheet, r, contoh, waktu) {
    if (!kode) return;
    const x = g[kode] = g[kode] || { ID: kode, Jenis: LABEL_IMPOR[kode.split(':')[0]] || kode.split(':')[0], Waktu: '', Pengajuan: [], SuratMasuk: [], SuratKeluar: [], Contoh: [] };
    x[sheet].push(r);
    if (contoh && x.Contoh.length < 5) x.Contoh.push(contoh);
    if (waktu && waktu > x.Waktu) x.Waktu = waktu;
  };
  const santri = {};
  baca_('Santri').forEach(function (s) { santri[s.ID] = s; });
  baca_('Pengajuan').forEach(function (p) { const s = santri[p.SantriID] || {}; tambah(kodeImporBaris_('Pengajuan', p), 'Pengajuan', p, (s.Nama || '?') + (p.SKNomor ? ' · ' + p.SKNomor : ''), p.Diubah); });
  baca_('SuratMasuk').forEach(function (r) { tambah(kodeImporBaris_('SuratMasuk', r), 'SuratMasuk', r, r.NoAgenda + ' · ' + r.Perihal, r.Dicatat); });
  baca_('SuratKeluar').forEach(function (r) { tambah(kodeImporBaris_('SuratKeluar', r), 'SuratKeluar', r, r.Nomor + ' · ' + r.Perihal, r.Dibuat); });
  return g;
}

function riwayatImpor_(d, u) {
  const g = kelompokImpor_();
  return Object.keys(g).map(function (k) {
    const x = g[k];
    const diproses = x.Pengajuan.filter(function (p) { return !/^Diimpor/.test(p.Verifikasi || '') || ['Diajukan', 'SK terbit'].indexOf(p.Status) < 0 || p.WaliID; }).length;
    return { ID: k, Jenis: x.Jenis, Waktu: x.Waktu, Jumlah: x.Pengajuan.length + x.SuratMasuk.length + x.SuratKeluar.length, Contoh: x.Contoh, Diproses: diproses };
  }).sort(function (a, b) { return b.Waktu.localeCompare(a.Waktu); });
}

/** Menghapus semua baris dari satu kali impor, beserta santri & periode yang dibuat impor itu bila tidak dipakai data lain. */
function hapusImpor_(d, u) {
  const g = kelompokImpor_()[teks_(d.ID)];
  if (!g) throw galat_('Data impor tidak ditemukan. Muat ulang halaman.');
  const berkas = baca_('Berkas');
  const adaBerkas = g.Pengajuan.filter(function (p) { return berkas.some(function (b) { return b.Pemilik === 'pengajuan' && b.PemilikID === p.ID; }); });
  if (adaBerkas.length) throw galat_(adaBerkas.length + ' pengajuan dari impor ini sudah berisi berkas unggahan wali. Hapus berkasnya dulu atau hapus pengajuan satu per satu.');
  const idAju = g.Pengajuan.map(function (p) { return p.ID; });
  const santriIds = unik_(g.Pengajuan.map(function (p) { return p.SantriID; }));
  const perIds = unik_(g.Pengajuan.map(function (p) { return p.PeriodeID; }));
  hapusBanyak_('Pengajuan', g.Pengajuan);
  hapusBanyak_('SuratMasuk', g.SuratMasuk);
  hapusBanyak_('SuratKeluar', g.SuratKeluar);
  // Santri yang dibuat oleh impor ini (atau impor lama di menit yang sama) dan tidak dipakai data lain
  const sisaAju = baca_('Pengajuan'), ws = baca_('WaliSantri');
  const waktuLama = d.ID.indexOf(':lama') > 0 ? d.ID.split(':lama')[1] : '';
  const santriHapus = baca_('Santri').filter(function (s) {
    if (santriIds.indexOf(s.ID) < 0) return false;
    const dariImpor = s.Impor === d.ID || (!s.Impor && waktuLama && s.Dibuat === waktuLama);
    return dariImpor && !sisaAju.some(function (p) { return p.SantriID === s.ID; }) && !ws.some(function (w) { return w.SantriID === s.ID; });
  });
  hapusBanyak_('Santri', santriHapus);
  const perHapus = baca_('Periode').filter(function (p) {
    return perIds.indexOf(p.ID) >= 0 && p.Aktif !== 'Ya' && (p.Impor === d.ID || (!p.Impor && waktuLama)) && !sisaAju.some(function (a) { return a.PeriodeID === p.ID; });
  });
  hapusBanyak_('Periode', perHapus);
  const n = idAju.length + g.SuratMasuk.length + g.SuratKeluar.length;
  catat_(u, 'Hapus hasil impor', g.Jenis, n + ' baris, ' + santriHapus.length + ' santri, ' + perHapus.length + ' periode');
  return { pesan: n + ' data dihapus' + (santriHapus.length ? ', ' + santriHapus.length + ' santri hasil impor ikut dihapus' : '') + (perHapus.length ? ', ' + perHapus.length + ' periode kosong dihapus' : '') + '.',
    riwayat: riwayatImpor_({}, u), state: state_(u) };
}

/** Hapus satu pengajuan yang salah masuk (Admin). SK terbitan aplikasi tidak bisa dihapus; berkas harus dihapus dulu. */
function hapusPengajuan_(d, u) {
  const p = cari_('Pengajuan', d.ID);
  if (p.Status === 'SK terbit' && !kodeImporBaris_('Pengajuan', p)) throw galat_('SK yang diterbitkan aplikasi tidak dapat dihapus karena nomornya sudah terpakai.');
  if (baca_('Berkas').some(function (b) { return b.Pemilik === 'pengajuan' && b.PemilikID === p.ID; })) throw galat_('Hapus dulu berkas unggahan pengajuan ini.');
  const s = baca_('Santri').filter(function (x) { return x.ID === p.SantriID; })[0] || {};
  hapus_('Pengajuan', p._row);
  catat_(u, 'Hapus pengajuan', 'Pengajuan', (s.Nama || '') + ' · ' + p.Status + (p.SKNomor ? ' · ' + p.SKNomor : ''));
  return { state: state_(u) };
}

/* ============================================================
 *  NOTIFIKASI, LOG, BERKAS
 * ============================================================ */

function tambahNotif_(ids, pesan, tautan) {
  const baru = unik_(ids.filter(String)).map(function (id) {
    return { ID: uid_(), UserID: id, Pesan: String(pesan).slice(0, 300), Tautan: tautan || '', Dibaca: 'Tidak', Waktu: sekarang_() };
  });
  tulisBanyak_('Notifikasi', [], baru);
}

function notifPeran_(peran, pesan, tautan) {
  tambahNotif_(baca_('Users').filter(function (x) { return x.Aktif === 'Ya' && peran.some(function (p) { return punya_(x, p); }); })
    .map(function (x) { return x.ID; }), pesan, tautan);
}

function bacaNotif_(d, u) {
  tulisBanyak_('Notifikasi', baca_('Notifikasi').filter(function (n) {
    if (n.UserID !== u.ID || n.Dibaca === 'Ya') return false;
    if (d.ID && n.ID !== d.ID) return false;
    n.Dibaca = 'Ya'; return true;
  }), []);
  return state_(u);
}

function catat_(u, aksi, objek, ket) {
  tambah_('Log', { ID: uid_(), Waktu: sekarang_(), UserID: u.ID || '', Nama: u.Nama || '', Aksi: aksi, Objek: objek, Ket: String(ket || '').slice(0, 300) });
}

function daftarBerkas_(pemilik, id) {
  return baca_('Berkas').filter(function (b) { return b.Pemilik === pemilik && b.PemilikID === id; })
    .map(function (b) { return pilih_(b, ['ID', 'Jenis', 'Nama', 'Ukuran', 'Mime', 'Diunggah', 'Oleh', 'HapusSetelah']); });
}

/* ============================================================
 *  ASET (logo, tanda tangan, stempel) — dipotong per sel
 * ============================================================ */

const POTONG_ASET = 40000;

function simpanAset_(kunci, data) {
  data = String(data || '');
  if (data) {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(data)) throw galat_('Format gambar tidak dikenali. Gunakan PNG atau JPG.');
    if (data.length > 600000) throw galat_('Ukuran gambar terlalu besar.');
  }
  hapusBanyak_('Aset', baca_('Aset').filter(function (r) { return r.Kunci === kunci; }));
  const baru = [];
  for (let i = 0; i * POTONG_ASET < data.length; i++) baru.push({ Kunci: kunci, Bagian: i, Data: data.substr(i * POTONG_ASET, POTONG_ASET) });
  tulisBanyak_('Aset', [], baru);
}

function ambilAset_(kunci) {
  return baca_('Aset').filter(function (r) { return r.Kunci === kunci; })
    .sort(function (a, b) { return Number(a.Bagian) - Number(b.Bagian); }).map(function (r) { return r.Data; }).join('');
}

/* ============================================================
 *  PEMBANTU DATA
 * ============================================================ */

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(nama) { const sh = ss_().getSheetByName(nama); if (!sh) throw galat_('Tabel "' + nama + '" tidak ditemukan.'); return sh; }

function kepala_(sh) {
  const n = sh.getName();
  if (!MEMO_KEPALA[n]) MEMO_KEPALA[n] = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  return MEMO_KEPALA[n].slice();
}

function baca_(nama) {
  if (MEMO[nama] === undefined) MEMO[nama] = JSON.stringify(bacaSheet_(nama));
  return JSON.parse(MEMO[nama]);
}

function bacaSheet_(nama) {
  const sh = sheet_(nama);
  const last = sh.getLastRow(), lc = sh.getLastColumn();
  if (last < 2 || lc < 1) return [];
  const vals = sh.getRange(1, 1, last, lc).getValues();
  const head = vals[0].map(function (h) { return String(h).trim(); });
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    if (r.every(function (v) { return v === '' || v === null; })) continue;
    const o = { _row: i + 1 };
    head.forEach(function (h, j) { if (h) o[h] = teks_(r[j]); });
    out.push(o);
  }
  return out;
}

function keBaris_(head, o) { return head.map(function (h) { return o[h] == null ? '' : String(o[h]); }); }

function tambah_(nama, obj) {
  const sh = sheet_(nama); const head = kepala_(sh); const row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, head.length).setValues([keBaris_(head, obj)]);
  obj._row = row; bersihkan_(nama); return obj;
}

function ubah_(nama, obj) {
  const sh = sheet_(nama); const head = kepala_(sh);
  sh.getRange(obj._row, 1, 1, head.length).setValues([keBaris_(head, obj)]);
  bersihkan_(nama);
}

function hapus_(nama, row) { sheet_(nama).deleteRow(row); bersihkan_(nama); }

function tulisBanyak_(nama, ubahList, tambahList) {
  if (!ubahList.length && !tambahList.length) return;
  const sh = sheet_(nama); const head = kepala_(sh);
  ubahList.forEach(function (o) { sh.getRange(o._row, 1, 1, head.length).setValues([keBaris_(head, o)]); });
  if (tambahList.length) { const r = sh.getLastRow() + 1; sh.getRange(r, 1, tambahList.length, head.length).setValues(tambahList.map(function (o) { return keBaris_(head, o); })); }
  bersihkan_(nama);
}

function hapusBanyak_(nama, list) {
  if (!list.length) return;
  const sh = sheet_(nama);
  list.map(function (r) { return r._row; }).sort(function (a, b) { return b - a; }).forEach(function (row) { sh.deleteRow(row); });
  bersihkan_(nama);
}

function bersihkan_(nama) { delete MEMO[nama]; delete MEMO_KEPALA[nama]; }

function cari_(nama, id, rows) {
  const r = (rows || baca_(nama)).filter(function (x) { return x.ID === id; })[0];
  if (!r) throw galat_('Data tidak ditemukan. Muat ulang halaman.');
  return r;
}

function maxUrut_(rows) { return rows.reduce(function (m, r) { return Math.max(m, Number(r.Urutan) || 0); }, 0); }
function urutNo_(a, b) { return (Number(a.Urutan) || 0) - (Number(b.Urutan) || 0); }
function pilih_(o, kolom) { const r = {}; kolom.forEach(function (k) { r[k] = o[k] == null ? '' : o[k]; }); return r; }
function unik_(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
function jsonAman_(s, cadangan) { try { const v = JSON.parse(s); return v == null ? cadangan : v; } catch (e) { return cadangan; } }

function configObj_() {
  const o = {};
  Object.keys(CONFIG_DEFAULT).forEach(function (k) { o[k] = CONFIG_DEFAULT[k]; });
  baca_('Config').forEach(function (r) { o[r.Kunci] = r.Nilai; });
  if (!o.tahunAktif) o.tahunAktif = tahunPelajaranSekarang_();
  ['kampus', 'jenjang', 'kelas', 'aspekWawancara', 'berkasWajib', 'instruksiDisposisi', 'kategoriSurat'].forEach(function (k) { o[k] = jsonAman_(o[k], jsonAman_(CONFIG_DEFAULT[k], [])); });
  o.sk = jsonAman_(o.sk, SK_DEFAULT);
  o.kop = jsonAman_(o.kop, KOP_DEFAULT);
  return o;
}

function periodeAktif_() { return baca_('Periode').filter(function (p) { return p.Aktif === 'Ya'; })[0] || null; }

/* ---------- Sesi & keamanan ---------- */

function sesi_(token) {
  if (!token) throw galat_('Sesi berakhir, silakan masuk kembali.', 'SESI');
  siapkan_();
  const cache = CacheService.getScriptCache();
  const v = cache.get('tok_' + token);
  if (!v) throw galat_('Sesi berakhir, silakan masuk kembali.', 'SESI');
  const id = JSON.parse(v).id;
  const u = baca_('Users').filter(function (x) { return x.ID === id; })[0];
  if (!u || u.Aktif !== 'Ya') throw galat_('Akun tidak aktif.', 'SESI');
  cache.put('tok_' + token, v, LAMA_SESI);
  return u;
}

function daftarPeran_(s) { return String(s || '').split(',').map(function (p) { return p.trim(); }).filter(function (p) { return PERAN.indexOf(p) >= 0; }); }
function punya_(u, peran) { return daftarPeran_(u.Peran).indexOf(peran) >= 0; }

function denganKunci_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw galat_('Server sedang sibuk, silakan coba lagi.');
  try { return fn(); } finally { lock.releaseLock(); }
}

function hash_(pw, salt) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 0xff).toString(16)).slice(-2); }).join('');
}

const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function tglIndo_(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? Number(m[3]) + ' ' + BULAN_ID[Number(m[2]) - 1] + ' ' + m[1] : ''; }
function uid_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function sekarang_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); }
function hariIni_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function tanggalTambah_(tgl, hari) {
  const d = new Date(tgl + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}
function teks_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function wajib_(v, label) { const s = teks_(v); if (!s) throw galat_(label + ' wajib diisi.'); return s; }
function galat_(pesan, kode) { const e = new Error(pesan); e.kode = kode || ''; return e; }
