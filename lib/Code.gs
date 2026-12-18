/**
 * ============================================================
 *  E-RAPOR PONDOK — PONDOK PESANTREN AL I'TISHAM
 *  Yayasan Islam Al-I'tisham Gunungkidul
 *  Marhalah MTs, MA, SMK, Pendalaman, Pengabdian · kelas A/B = putra, C/D = putri
 *
 *  TAHAP 1 : FONDASI
 *    - Pembuatan sheet otomatis, login & peran
 *      (Admin, Ustadz Mapel, Ustadz Tahfidz, Wali Kelas)
 *    - Pengaturan lembaga, istilah, keterangan nilai (kata), cetak (F4)
 *    - Tahun ajaran & semester (aktif, kunci)
 *    - Marhalah & kelas (khusus putra/putri, urutan naik/turun),
 *      susunan bawaan sekali klik
 *    - Mata pelajaran berkelompok & berlaku per kelas, daftar mapel contoh
 *    - Pengguna, data santri (singkat + identitas), import Excel santri
 *  Tahap berikutnya: penilaian (2), cetak & laporan (3), penyempurnaan (4).
 *  Dasar mesin: E-Rapor PP Mardhotullah Al Islamy.
 *  Platform : Google Apps Script + Google Sheets (runtime V8)
 * ============================================================
 */

const VERSI = 'AI-5.0';
const PERAN = ['Admin', 'Ustadz Mapel', 'Ustadz Tahfidz', 'Wali Kelas'];
const PASSWORD_AWAL = 'admin123';
const LAMA_SESI = 21600;   // 6 jam (detik)
const CACHE_DETIK = 600;   // data sheet disimpan di cache server 10 menit
const POTONG = 40000;      // panjang potongan cache (batas Google 100 KB per kunci)

/** Memori per eksekusi: sheet yang sudah dibaca tidak dibaca ulang dalam satu permintaan. */
const MEMO = {};
const MEMO_KEPALA = {};

/** Struktur sheet. Kolom dicari berdasarkan nama judul, bukan posisi. */
const SKEMA = {
  Config:      ['Kunci', 'Nilai', 'Keterangan'],
  Users:       ['ID', 'Username', 'Nama', 'Peran', 'PasswordHash', 'Salt', 'Aktif', 'Dibuat', 'WajibGanti'],
  TahunAjaran: ['ID', 'TahunAjaran', 'Semester', 'Aktif', 'Terkunci', 'Dibuat'],
  Tingkat:     ['ID', 'Nama', 'NamaArab', 'Urutan'],
  Kelas:       ['ID', 'TingkatID', 'Nama', 'NamaArab', 'WaliKelasID', 'Urutan', 'Gender', 'Target', 'Kampus'],
  Mapel:       ['ID', 'Nama', 'NamaArab', 'Jenis', 'Kitab', 'KelasIDs', 'Urutan'],
  Santri:      ['ID', 'NIS', 'Nama', 'JK', 'KelasID', 'Status', 'Dibuat', 'MusyrifID',
                'TempatLahir', 'TanggalLahir', 'AnakKe', 'Alamat', 'AsalSekolah', 'TanggalMasuk',
                'NamaAyah', 'PekerjaanAyah', 'NamaIbu', 'PekerjaanIbu', 'AlamatOrtu', 'HPOrtu',
                'NamaWali', 'PekerjaanWali', 'AlamatWali', 'HPWali', 'Foto', 'TahunLulus', 'NaikTA', 'DiterimaKelas', 'HafalanAwal'],
  Penugasan:   ['ID', 'Jenis', 'MapelID', 'KelasID', 'UstadzID'],
  Nilai_Mapel:    ['ID', 'TAID', 'SantriID', 'MapelID', 'Nilai', 'Diubah', 'Oleh'],
  Capaian:        ['ID', 'TAID', 'KelasID', 'MapelID', 'Capaian', 'Diubah', 'Oleh'],
  Nilai_Tahfidz:  ['ID', 'TAID', 'SantriID', 'Juz', 'Kelancaran', 'Makhraj', 'Tajwid', 'Diubah', 'Oleh'],
  Target_Hafalan: ['ID', 'TAID', 'SantriID', 'Target', 'Diubah', 'Oleh'],
  Ujian_Tahfidz:  ['ID', 'TAID', 'SantriID', 'Lisan', 'Tulis', 'Diubah', 'Oleh'],
  // Riwayat total hafalan per slot jenjang-semester (isian manual, lintas tahun ajaran)
  Hafalan_Total:  ['ID', 'SantriID', 'JenjangID', 'Semester', 'Total', 'TAID', 'Diubah', 'Oleh'],
  // Slot jenjang-semester tiap kelas pada satu tahun ajaran (dipilih pengampu tahfidz)
  Slot_Kelas:     ['ID', 'TAID', 'KelasID', 'JenjangID', 'Semester', 'Diubah', 'Oleh'],
  Data_Wali:      ['ID', 'TAID', 'SantriID', 'Sakit', 'Izin', 'Alpa', 'PredAkhlak', 'Akhlak', 'PredPengamalan', 'Pengamalan', 'Keputusan', 'Diubah', 'Oleh'],
  Aset:          ['Kunci', 'Bagian', 'Data'],
  Foto:          ['SantriID', 'Bagian', 'Data'],
  Riwayat_Kelas: ['ID', 'TAID', 'SantriID', 'KelasID']
};

/** Keterangan nilai berupa kata (sesuai rapor Excel PP Al-I'tisham). */
const PREDIKAT_DEFAULT = [
  { huruf: 'Istimewa',      min: 100, ket: 'Istimewa',      arab: '' },
  { huruf: 'Sangat Baik',   min: 86,  ket: 'Sangat Baik',   arab: '' },
  { huruf: 'Baik',          min: 71,  ket: 'Baik',          arab: '' },
  { huruf: 'Cukup',         min: 61,  ket: 'Cukup',         arab: '' },
  { huruf: 'Kurang',        min: 51,  ket: 'Kurang',        arab: '' },
  { huruf: 'Sangat Kurang', min: 0,   ket: 'Sangat Kurang', arab: '' }
];

const PREDIKAT_AKHLAK_DEFAULT = [
  { huruf: 'A', ket: 'Sangat Baik', arab: 'ممتاز' },
  { huruf: 'B', ket: 'Baik',        arab: 'جيد جدا' },
  { huruf: 'C', ket: 'Cukup',       arab: 'جيد' },
  { huruf: 'D', ket: 'Kurang',      arab: 'مقبول' }
];

/** Jenjang pendidikan untuk grafik peningkatan hafalan. lanjut = berlanjut ke urutan berikutnya. */
const JENJANG_DEFAULT = [
  { id: 'mts', nama: "MTs Al I'tisham", urutan: 1, semester: 6, lanjut: true },
  { id: 'ma', nama: "MA Al I'tisham", urutan: 2, semester: 6, lanjut: true },
  { id: 'smk', nama: 'SMK Mardhatullah Playen', urutan: 2, semester: 6, lanjut: true },
  { id: 'pendalaman', nama: 'Pendalaman', urutan: 2, semester: 2, lanjut: false },
  { id: 'pengabdian', nama: 'Pengabdian', urutan: 3, semester: 2, lanjut: false }
];

const CONFIG_DEFAULT = [
  ['namaPondok',         "Pondok Pesantren Al I'tisham", 'Nama pondok'],
  ['namaPondokArab',     '',                          'Nama pondok (tulisan Arab)'],
  ['yayasan',            "Yayasan Islam Al-I'tisham Gunungkidul", 'Nama yayasan penaung'],
  ['alamat',             'Gg. Wijayakusuma No. 140, Kepek 1, Kepek, Wonosari, Gunungkidul, DIY', 'Alamat lengkap pondok'],
  ['kampus',             '[]',                        'Daftar kampus (nama & alamat), dipilih per kelas'],
  ['kota',               'Wonosari',                  'Kota/tempat penandatanganan rapor'],
  ['telepon',            '(0274) 2901560',            'Telepon/HP lembaga'],
  ['website',            'www.alitisham.com',         'Website lembaga'],
  ['motto',              'Bermartabat dan Bermanfaat', 'Motto di cover rapor'],
  ['mudir',              '',                          'Nama Pimpinan Pesantren'],
  ['jabatanMudir',       'Pimpinan Pesantren',        'Sebutan jabatan penandatangan'],
  ['ketuaLajnah',        '',                          'Nama Ketua Lajnah Pendidikan (leger)'],
  ['logoUrl',            '',                          'Tautan gambar logo (opsional)'],
  ['istilahTingkat',     'Marhalah',                  'Sebutan tingkat (Latin)'],
  ['istilahTingkatArab', '',                          'Sebutan tingkat (Arab)'],
  ['istilahKelas',       'Kelas',                     'Sebutan kelas (Latin)'],
  ['istilahKelasArab',   '',                          'Sebutan kelas (Arab)'],
  ['kkm',                '61',                        'Batas nilai minimal (tanda merah)'],
  ['bobotHarian',        '40',                        'Bobot nilai harian (%)'],
  ['bobotUjian',         '60',                        'Bobot nilai ujian (%)'],
  ['predikat',           JSON.stringify(PREDIKAT_DEFAULT), 'Tabel predikat (JSON)'],
  ['predikatAkhlak',     JSON.stringify(PREDIKAT_AKHLAK_DEFAULT), 'Predikat akhlak (JSON)'],
  ['fontLatin',          'Times New Roman',           'Font Latin default rapor'],
  ['fontArab',           'Traditional Arabic',        'Font Arab default rapor'],
  ['ukuranKertas',       'F4',                        'A4 / F4 / Letter'],
  ['margin',             '2',                         'Margin kertas (cm)'],
  ['tahfidzTarget',      'Ya',                        'Putra: pakai target hafalan (Ya/Tidak)'],
  ['tahfidzUjian',       'keduanya',                  'Putra: ujian tahfidz keduanya / lisan / tulis / tidak'],
  ['tahfidzTargetP',     'Ya',                        'Putri: pakai target hafalan (Ya/Tidak)'],
  ['tahfidzUjianP',      'keduanya',                  'Putri: ujian tahfidz keduanya / lisan / tulis / tidak'],
  ['jenjang',            JSON.stringify(JENJANG_DEFAULT), 'Jenjang pendidikan untuk grafik hafalan (JSON)']
];
const KUNCI_CONFIG = CONFIG_DEFAULT.map(function (r) { return r[0]; });

/* ============================================================
 *  PINTU MASUK
 * ============================================================ */

function doGet() {
  siapkan_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('E-Rapor Pondok')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('E-Rapor')
    .addItem('Siapkan / perbaiki sheet', 'setup')
    .addItem('Bersihkan cache data', 'bersihkanSemuaCache')
    .addToUi();
}

/** Bila sheet diedit langsung di Spreadsheet, cache sheet itu dibuang agar aplikasi memakai data terbaru. */
function onEdit(e) {
  try { bersihkanCache_(e.range.getSheet().getName()); } catch (err) { /* abaikan */ }
}

function bersihkanSemuaCache() {
  ss_().getSheets().forEach(function (sh) { bersihkanCache_(sh.getName()); });
  CacheService.getScriptCache().remove('siap_' + VERSI);
  try { ss_().toast('Cache dibersihkan.', 'E-Rapor', 4); } catch (e) {}
}

/** Jalankan sekali dari editor (atau menu E-Rapor) untuk membuat semua sheet. */
function setup() {
  CacheService.getScriptCache().remove('siap_' + VERSI);
  siapkan_();
  try {
    ss_().toast('Sheet siap. Login awal: admin / ' + PASSWORD_AWAL, 'E-Rapor', 8);
  } catch (e) { /* dijalankan dari editor tanpa tampilan sheet */ }
}

/** Info yang boleh dilihat sebelum login (judul halaman login). */
function infoAwal() {
  siapkan_();
  const c = configObj_();
  return { namaPondok: c.namaPondok, motto: c.motto, logoUrl: c.logoUrl, logo: ambilAset_('logo'), versi: VERSI };
}

function login(username, password) {
  try {
    siapkan_();
    const un = String(username || '').trim().toLowerCase();
    const u = baca_('Users').filter(function (x) { return x.Username.toLowerCase() === un; })[0];
    if (!u || u.Aktif !== 'Ya' || hash_(String(password || ''), u.Salt) !== u.PasswordHash) {
      throw galat_('Username atau password salah.');
    }
    const token = Utilities.getUuid();
    CacheService.getScriptCache().put('tok_' + token, JSON.stringify({ id: u.ID }), LAMA_SESI);
    return {
      ok: true,
      data: {
        token: token,
        wajibGanti: hash_(PASSWORD_AWAL, u.Salt) === u.PasswordHash || u.WajibGanti === 'Ya'
      }
    };
  } catch (e) {
    return { ok: false, pesan: e.message, kode: e.kode || '' };
  }
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('tok_' + token);
  return { ok: true };
}

/**
 * Satu pintu untuk semua aksi dari antarmuka.
 * admin: true  -> hanya untuk peran Admin
 * tulis: true  -> dijalankan di dalam kunci (aman bila banyak pengguna menyimpan bersamaan)
 */
const AKSI = {
  muat:          { f: function (d, u) { return state_(u); } },
  monitoring:    { f: monitoring_ },
  segarkan:      { f: function (d, u) { bersihkanSemuaCache(); return state_(u); } },
  gantiPassword: { tulis: true, f: gantiPassword_ },

  simpanConfig:  { admin: true, tulis: true, f: simpanConfig_ },
  simpanLogo:    { admin: true, tulis: true, f: function (d, u) { simpanAset_('logo', d.data); return state_(u); } },
  hapusLogo:     { admin: true, tulis: true, f: function (d, u) { simpanAset_('logo', ''); return state_(u); } },
  simpanTtd:     { admin: true, tulis: true, f: function (d, u) { simpanAset_('ttdMudir', d.data); return state_(u); } },
  hapusTtd:      { admin: true, tulis: true, f: function (d, u) { simpanAset_('ttdMudir', ''); return state_(u); } },

  simpanTA:      { admin: true, tulis: true, f: simpanTA_ },
  aktifkanTA:    { admin: true, tulis: true, f: aktifkanTA_ },
  hapusTA:       { admin: true, tulis: true, f: hapusTA_ },

  simpanTingkat: { admin: true, tulis: true, f: simpanTingkat_ },
  hapusTingkat:  { admin: true, tulis: true, f: hapusTingkat_ },
  geserTingkat:  { admin: true, tulis: true, f: function (d, u) { geser_('Tingkat', d.ID, d.arah, null); return state_(u); } },

  simpanKelas:   { admin: true, tulis: true, f: simpanKelas_ },
  isiStrukturContoh: { admin: true, tulis: true, f: isiStrukturContoh_ },
  isiMapelContoh:    { admin: true, tulis: true, f: isiMapelContoh_ },
  hapusKelas:    { admin: true, tulis: true, f: hapusKelas_ },
  geserKelas:    { admin: true, tulis: true, f: function (d, u) { geser_('Kelas', d.ID, d.arah, 'TingkatID'); return state_(u); } },

  simpanMapel:   { admin: true, tulis: true, f: simpanMapel_ },
  hapusMapel:    { admin: true, tulis: true, f: hapusMapel_ },
  geserMapel:    { admin: true, tulis: true, f: function (d, u) { geser_('Mapel', d.ID, d.arah, null); return state_(u); } },

  simpanUser:    { admin: true, tulis: true, f: simpanUser_ },
  hapusUser:     { admin: true, tulis: true, f: hapusUser_ },
  resetPassword: { admin: true, tulis: true, f: resetPassword_ },
  imporUser:     { admin: true, tulis: true, f: imporUser_ },
  resetMassal:   { admin: true, tulis: true, f: resetMassal_ },

  simpanSantri:  { admin: true, tulis: true, f: simpanSantri_ },
  hapusSantri:   { admin: true, tulis: true, f: hapusSantri_ },
  imporSantri:   { admin: true, tulis: true, f: imporSantri_ },

  simpanPenugasan: { admin: true, tulis: true, f: simpanPenugasan_ },

  muatLembar:    { f: muatLembar_ },
  simpanIdentitas: { tulis: true, f: simpanIdentitas_ },
  imporIdentitas:  { tulis: true, f: imporIdentitas_ },
  ambilFoto:     { f: function (d, u) { bolehSantri_(u, cari_('Santri', d.ID)); return { data: ambilFoto_(d.ID) }; } },
  simpanFoto:    { tulis: true, f: simpanFoto_ },
  kunciTA:       { admin: true, tulis: true, f: kunciTA_ },
  salinCapaian:  { admin: true, tulis: true, f: salinCapaian_ },
  kenaikan:      { admin: true, tulis: true, f: kenaikan_ },
  keputusanKelas: { admin: true, f: keputusanKelas_ },
  dataRapor:     { f: dataRapor_ },
  simpanLembar:  { tulis: true, f: simpanLembar_ },
  simpanTargetKelas: { tulis: true, f: simpanTargetKelas_ },
  simpanSlotKelas:   { tulis: true, f: simpanSlotKelas_ }
};

function api(token, aksi, data) {
  try {
    const user = sesi_(token);
    const a = AKSI[aksi];
    if (!a) throw galat_('Aksi tidak dikenal: ' + aksi);
    if (a.admin && !punya_(user, 'Admin')) throw galat_('Akses ditolak. Fitur ini khusus Admin.');
    const jalan = function () { return a.f(data || {}, user); };
    return { ok: true, data: a.tulis ? denganKunci_(jalan) : jalan() };
  } catch (e) {
    return { ok: false, pesan: e.message, kode: e.kode || '' };
  }
}

/* ============================================================
 *  PENYIAPAN SHEET
 * ============================================================ */

function siapkan_() {
  // Pemeriksaan struktur cukup sekali per 6 jam
  const cache = CacheService.getScriptCache();
  if (cache.get('siap_' + VERSI)) return;
  const ss = ss_();
  Object.keys(SKEMA).forEach(function (nama) {
    const kolom = SKEMA[nama];
    let sh = ss.getSheetByName(nama);
    if (!sh) {
      sh = ss.insertSheet(nama);
      sh.getRange(1, 1, sh.getMaxRows(), kolom.length).setNumberFormat('@');
      sh.getRange(1, 1, 1, kolom.length).setValues([kolom])
        .setFontWeight('bold').setBackground('#0b1b3a').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    } else {
      // Tambahkan kolom yang belum ada (untuk pembaruan versi berikutnya)
      const ada = sh.getLastColumn() ? kepala_(sh) : [];
      kolom.forEach(function (k) {
        if (ada.indexOf(k) < 0) {
          const c = ada.length + 1;
          sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@');
          sh.getRange(1, c).setValue(k).setFontWeight('bold').setBackground('#0b1b3a').setFontColor('#ffffff');
          ada.push(k);
        }
      });
      bersihkanCache_(nama);
    }
  });

  // Hapus sheet kosong bawaan
  ['Sheet1', 'Lembar1', 'Lembar 1'].forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (sh && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });

  // Isi config yang belum ada
  const cfg = baca_('Config');
  CONFIG_DEFAULT.forEach(function (r) {
    if (!cfg.some(function (x) { return x.Kunci === r[0]; })) {
      tambah_('Config', { Kunci: r[0], Nilai: r[1], Keterangan: r[2] });
    }
  });

  // Akun admin awal
  if (!baca_('Users').length) {
    const salt = uid_();
    tambah_('Users', {
      ID: uid_(), Username: 'admin', Nama: 'Administrator', Peran: 'Admin',
      PasswordHash: hash_(PASSWORD_AWAL, salt), Salt: salt, Aktif: 'Ya', Dibuat: sekarang_()
    });
  }

  // Tahun ajaran awal sesuai tanggal hari ini
  if (!baca_('TahunAjaran').length) {
    const now = new Date();
    const y = now.getFullYear();
    const ganjil = now.getMonth() >= 6; // Juli–Desember
    const ta = ganjil ? (y + '/' + (y + 1)) : ((y - 1) + '/' + y);
    tambah_('TahunAjaran', {
      ID: uid_(), TahunAjaran: ta, Semester: ganjil ? 'Ganjil' : 'Genap',
      Aktif: 'Ya', Terkunci: 'Tidak', Dibuat: sekarang_()
    });
  }
  // Nama lama bawaan diganti nama resmi (hanya bila belum diubah admin)
  baca_('Config').forEach(function (r) {
    if (r.Kunci === 'namaPondok' && String(r.Nilai).trim() === "PP Al-I'tisham Wonosari") { r.Nilai = "Pondok Pesantren Al I'tisham"; ubah_('Config', r); }
  });
  cache.put('siap_' + VERSI, '1', LAMA_SESI);
}

/* ============================================================
 *  DATA UNTUK ANTARMUKA
 * ============================================================ */

function state_(u) {
  const admin = punya_(u, 'Admin');
  const urut = function (a, b) { return Number(a.Urutan || 0) - Number(b.Urutan || 0); };

  const tingkat = baca_('Tingkat').sort(urut);
  const posT = {};
  tingkat.forEach(function (t, i) { posT[t.ID] = i; });
  const pos = function (id) { return posT.hasOwnProperty(id) ? posT[id] : 999; };
  const kelas = baca_('Kelas').sort(function (a, b) { return (pos(a.TingkatID) - pos(b.TingkatID)) || urut(a, b); });

  const mapel = baca_('Mapel').sort(urut).map(function (m) {
    m.KelasIDs = m.KelasIDs ? String(m.KelasIDs).split(',').map(function (s) { return s.trim(); }).filter(String) : [];
    return m;
  });

  const users = baca_('Users').map(function (x) {
    return { ID: x.ID, Nama: x.Nama, Username: admin ? x.Username : '', Peran: daftarPeran_(x.Peran), Aktif: x.Aktif };
  });

  const ta = baca_('TahunAjaran').sort(function (a, b) {
    if (a.TahunAjaran !== b.TahunAjaran) return a.TahunAjaran < b.TahunAjaran ? 1 : -1;
    return (b.Semester === 'Genap') - (a.Semester === 'Genap');
  });

  return bersih_({
    versi: VERSI,
    user: { ID: u.ID, Nama: u.Nama, Username: u.Username, Peran: daftarPeran_(u.Peran) },
    config: Object.assign(configObj_(), { logo: ambilAset_('logo'), ttdMudir: ambilAset_('ttdMudir') }),
    ta: ta,
    taAktif: ta.filter(function (x) { return x.Aktif === 'Ya'; })[0] || null,
    tingkat: tingkat,
    kelas: kelas,
    mapel: mapel,
    users: users,
    santri: baca_('Santri'),
    penugasan: baca_('Penugasan'),
    progres: ta.length ? progres_(ta.filter(function (x) { return x.Aktif === 'Ya'; })[0]) : {}
  });
}

/* ============================================================
 *  AKUN
 * ============================================================ */

function gantiPassword_(d, u) {
  if (hash_(String(d.lama || ''), u.Salt) !== u.PasswordHash) throw galat_('Password lama salah.');
  const baru = String(d.baru || '');
  if (baru.length < 6) throw galat_('Password baru minimal 6 karakter.');
  if (baru === PASSWORD_AWAL) throw galat_('Gunakan password selain password awal.');
  const r = cari_('Users', u.ID);
  r.Salt = uid_();
  r.PasswordHash = hash_(baru, r.Salt);
  r.WajibGanti = '';
  ubah_('Users', r);
  return state_(u);
}

/* ============================================================
 *  PENGATURAN
 * ============================================================ */

function simpanConfig_(d, u) {
  if ('bobotHarian' in d || 'bobotUjian' in d) {
    const bh = Number(d.bobotHarian), bu = Number(d.bobotUjian);
    if (!(bh >= 0 && bu >= 0 && bh + bu === 100)) throw galat_('Bobot harian + ujian harus berjumlah 100.');
  }
  if ('kkm' in d) {
    const k = Number(d.kkm);
    if (String(d.kkm).trim() === '' || !(k >= 0 && k <= 100)) throw galat_('KKM harus angka 0–100.');
  }
  if ('margin' in d) {
    const m = Number(d.margin);
    if (!(m >= 0.5 && m <= 5)) throw galat_('Margin harus antara 0,5 dan 5 cm.');
  }
  if ('predikat' in d) d.predikat = JSON.stringify(cekPredikat_(d.predikat));
  if ('predikatAkhlak' in d) d.predikatAkhlak = JSON.stringify(cekPredikatAkhlak_(d.predikatAkhlak));
  if ('jenjang' in d) d.jenjang = JSON.stringify(cekJenjang_(d.jenjang));
  if ('kampus' in d) {
    const nama = {};
    d.kampus = JSON.stringify((Array.isArray(d.kampus) ? d.kampus : []).map(function (k) { return { nama: teks_(k.nama), alamat: teks_(k.alamat) }; })
      .filter(function (k) { return k.nama || k.alamat; }).map(function (k) {
        if (!k.nama) throw galat_('Nama kampus wajib diisi.');
        if (nama[k.nama.toLowerCase()]) throw galat_('Nama kampus "' + k.nama + '" ganda.');
        nama[k.nama.toLowerCase()] = 1; return k;
      }));
  }
  ['tahfidzTarget', 'tahfidzTargetP'].forEach(function (k) { if (k in d) d[k] = d[k] === 'Tidak' ? 'Tidak' : 'Ya'; });
  ['tahfidzUjian', 'tahfidzUjianP'].forEach(function (k) {
    if (k in d && ['keduanya', 'lisan', 'tulis', 'tidak'].indexOf(d[k]) < 0) throw galat_('Pilihan ujian tahfidz tidak dikenal.');
  });

  const rows = baca_('Config'), kembar = [];
  Object.keys(d).forEach(function (k) {
    if (KUNCI_CONFIG.indexOf(k) < 0) return;
    const val = String(d[k] == null ? '' : d[k]).trim();
    // Baris Config bisa kembar bila aplikasi dibuka bersamaan saat pembaruan versi; yang pertama dipakai, kembarannya dihapus
    const sama = rows.filter(function (x) { return x.Kunci === k; });
    if (sama.length) { sama[0].Nilai = val; ubah_('Config', sama[0]); Array.prototype.push.apply(kembar, sama.slice(1)); }
    else tambah_('Config', { Kunci: k, Nilai: val, Keterangan: '' });
  });
  if (kembar.length) hapusBanyak_('Config', kembar);
  return state_(u);
}

function cekPredikatAkhlak_(list) {
  if (!Array.isArray(list) || !list.length) throw galat_('Predikat akhlak tidak boleh kosong.');
  const hasil = list.map(function (p) {
    const h = String(p.huruf || '').trim().toUpperCase();
    if (!h) throw galat_('Huruf predikat akhlak wajib diisi.');
    return { huruf: h, ket: String(p.ket || '').trim(), arab: String(p.arab || '').trim() };
  });
  const hs = hasil.map(function (p) { return p.huruf; });
  if (hs.some(function (h, i) { return hs.indexOf(h) !== i; })) throw galat_('Huruf predikat akhlak tidak boleh kembar.');
  return hasil;
}

function cekPredikat_(list) {
  if (!Array.isArray(list) || !list.length) throw galat_('Tabel predikat tidak boleh kosong.');
  const hasil = list.map(function (p) {
    const huruf = String(p.huruf || '').trim();
    const min = Number(p.min);
    if (!huruf) throw galat_('Huruf predikat wajib diisi.');
    if (String(p.min).trim() === '' || !(min >= 0 && min <= 100)) throw galat_('Nilai minimal predikat ' + huruf + ' harus 0–100.');
    return { huruf: huruf, min: min, ket: String(p.ket || '').trim(), arab: String(p.arab || '').trim() };
  }).sort(function (a, b) { return b.min - a.min; });
  const huruf = hasil.map(function (p) { return p.huruf.toUpperCase(); });
  if (huruf.some(function (h, i) { return huruf.indexOf(h) !== i; })) throw galat_('Huruf predikat tidak boleh kembar.');
  const mins = hasil.map(function (p) { return p.min; });
  if (mins.some(function (m, i) { return mins.indexOf(m) !== i; })) throw galat_('Nilai minimal predikat tidak boleh sama.');
  if (hasil[hasil.length - 1].min !== 0) throw galat_('Predikat terendah harus mulai dari 0.');
  return hasil;
}

/* ============================================================
 *  TAHUN AJARAN & SEMESTER
 * ============================================================ */

function simpanTA_(d, u) {
  const t = String(d.TahunAjaran || '').trim();
  const m = t.match(/^(\d{4})\/(\d{4})$/);
  if (!m || Number(m[2]) !== Number(m[1]) + 1) throw galat_('Format tahun ajaran harus seperti 2026/2027.');
  if (['Ganjil', 'Genap'].indexOf(d.Semester) < 0) throw galat_('Pilih semester Ganjil atau Genap.');
  const rows = baca_('TahunAjaran');
  if (rows.some(function (r) { return r.TahunAjaran === t && r.Semester === d.Semester; })) {
    throw galat_('Tahun ajaran ' + t + ' semester ' + d.Semester + ' sudah ada.');
  }
  tambah_('TahunAjaran', {
    ID: uid_(), TahunAjaran: t, Semester: d.Semester,
    Aktif: rows.length ? 'Tidak' : 'Ya', Terkunci: 'Tidak', Dibuat: sekarang_()
  });
  return state_(u);
}

function aktifkanTA_(d, u) {
  const rows = baca_('TahunAjaran');
  if (!rows.some(function (r) { return r.ID === d.ID; })) throw galat_('Data tidak ditemukan.');
  // Rekam susunan kelas semester yang ditinggalkan (bila belum terekam)
  rows.forEach(function (r) { if (r.Aktif === 'Ya' && r.ID !== d.ID) rekamKelas_(r.ID); });
  rows.forEach(function (r) {
    const v = r.ID === d.ID ? 'Ya' : 'Tidak';
    if (r.Aktif !== v) { r.Aktif = v; ubah_('TahunAjaran', r); }
  });
  return state_(u);
}

function hapusTA_(d, u) {
  const r = cari_('TahunAjaran', d.ID);
  if (r.Aktif === 'Ya') throw galat_('Tahun ajaran yang sedang aktif tidak dapat dihapus. Aktifkan yang lain dulu.');
  const pakai = ['Nilai_Mapel', 'Nilai_Tahfidz', 'Target_Hafalan', 'Ujian_Tahfidz', 'Data_Wali', 'Hafalan_Total'].reduce(function (n, sh) { return n + hitungPemakaian_(sh, 'TAID', d.ID); }, 0);
  if (pakai > 0 && !d.paksa) throw galat_('Semester ini sudah memiliki ' + pakai + ' data penilaian. Jika dihapus, rapornya tidak bisa dicetak lagi.', 'KONFIRMASI');
  hapusBanyak_('Riwayat_Kelas', baca_('Riwayat_Kelas').filter(function (x) { return x.TAID === d.ID; }));
  hapus_('TahunAjaran', r._row);
  return state_(u);
}

/* ============================================================
 *  TINGKAT & KELAS
 * ============================================================ */

function simpanTingkat_(d, u) {
  const ist = configObj_().istilahTingkat || 'Tingkat';
  const nama = wajib_(d.Nama, 'Nama ' + ist);
  const rows = baca_('Tingkat');
  if (rows.some(function (r) { return r.ID !== d.ID && r.Nama.toLowerCase() === nama.toLowerCase(); })) {
    throw galat_('Nama ' + ist + ' "' + nama + '" sudah dipakai.');
  }
  if (d.ID) {
    const r = cari_('Tingkat', d.ID, rows);
    r.Nama = nama; r.NamaArab = teks_(d.NamaArab);
    ubah_('Tingkat', r);
  } else {
    tambah_('Tingkat', { ID: uid_(), Nama: nama, NamaArab: teks_(d.NamaArab), Urutan: maxUrut_(rows) + 1 });
  }
  return state_(u);
}

function hapusTingkat_(d, u) {
  const c = configObj_();
  const r = cari_('Tingkat', d.ID);
  const n = baca_('Kelas').filter(function (k) { return k.TingkatID === d.ID; }).length;
  if (n) throw galat_('Masih ada ' + n + ' ' + (c.istilahKelas || 'kelas') + ' di ' + r.Nama + '. Pindahkan atau hapus dulu.');
  hapus_('Tingkat', r._row);
  return state_(u);
}

function simpanKelas_(d, u) {
  const c = configObj_();
  const ist = c.istilahKelas || 'Kelas';
  const nama = wajib_(d.Nama, 'Nama ' + ist);
  const tid = wajib_(d.TingkatID, c.istilahTingkat || 'Tingkat');
  if (!baca_('Tingkat').some(function (t) { return t.ID === tid; })) throw galat_((c.istilahTingkat || 'Tingkat') + ' tidak ditemukan.');
  const wali = teks_(d.WaliKelasID);
  if (wali) {
    const w = baca_('Users').filter(function (x) { return x.ID === wali; })[0];
    if (!w || daftarPeran_(w.Peran).indexOf('Wali Kelas') < 0) throw galat_('Wali kelas harus pengguna yang memiliki peran Wali Kelas.');
  }
  const gender = ['L', 'P'].indexOf(d.Gender) >= 0 ? d.Gender : '';
  const rows = baca_('Kelas');
  // Nama kelas boleh sama di marhalah berbeda (X - A di MA dan di SMK), tetapi tidak di marhalah yang sama
  if (rows.some(function (r) { return r.ID !== d.ID && r.TingkatID === tid && r.Nama.toLowerCase() === nama.toLowerCase(); })) {
    throw galat_('Nama ' + ist + ' "' + nama + '" sudah ada di ' + (c.istilahTingkat || 'tingkat') + ' ini.');
  }
  if (d.ID && gender) {
    const beda = baca_('Santri').filter(function (s) { return s.KelasID === d.ID && s.Status === 'Aktif' && s.JK !== gender; }).length;
    if (beda) throw galat_('Ada ' + beda + ' santri ' + (gender === 'L' ? 'putri' : 'putra') + ' di ' + ist.toLowerCase() + ' ini. Pindahkan dulu sebelum menjadikannya khusus ' + (gender === 'L' ? 'putra' : 'putri') + '.');
  }
  const grup = function (t) { return rows.filter(function (x) { return x.TingkatID === t && x.ID !== d.ID; }); };
  if (d.ID) {
    const r = cari_('Kelas', d.ID, rows);
    if (r.TingkatID !== tid) r.Urutan = maxUrut_(grup(tid)) + 1;
    r.TingkatID = tid; r.Nama = nama; r.NamaArab = teks_(d.NamaArab); r.WaliKelasID = wali; r.Gender = gender; r.Kampus = teks_(d.Kampus);
    ubah_('Kelas', r);
  } else {
    tambah_('Kelas', {
      ID: uid_(), TingkatID: tid, Nama: nama, NamaArab: teks_(d.NamaArab),
      WaliKelasID: wali, Urutan: maxUrut_(grup(tid)) + 1, Gender: gender, Kampus: teks_(d.Kampus)
    });
  }
  return state_(u);
}

function hapusKelas_(d, u) {
  const c = configObj_();
  const r = cari_('Kelas', d.ID);
  const n = baca_('Santri').filter(function (s) { return s.KelasID === d.ID; }).length;
  if (n) throw galat_('Masih ada ' + n + ' santri di ' + (c.istilahKelas || 'kelas') + ' ' + r.Nama + '. Pindahkan santri dulu.');
  // Lepaskan kelas ini dari daftar berlaku mapel
  baca_('Mapel').forEach(function (m) {
    const ids = String(m.KelasIDs || '').split(',').filter(String);
    if (ids.indexOf(d.ID) >= 0) {
      m.KelasIDs = ids.filter(function (x) { return x !== d.ID; }).join(',');
      ubah_('Mapel', m);
    }
  });
  hapus_('Kelas', r._row);
  hapusBanyak_('Penugasan', baca_('Penugasan').filter(function (p) { return p.KelasID === d.ID; }));
  return state_(u);
}

/* ============================================================
 *  MAPEL
 * ============================================================ */

function simpanMapel_(d, u) {
  const nama = wajib_(d.Nama, 'Nama mapel');
  const semuaKelas = baca_('Kelas').map(function (k) { return k.ID; });
  const kelasIDs = (Array.isArray(d.KelasIDs) ? d.KelasIDs : [])
    .map(String).filter(function (id, i, a) { return semuaKelas.indexOf(id) >= 0 && a.indexOf(id) === i; });
  const rows = baca_('Mapel');
  if (rows.some(function (r) { return r.ID !== d.ID && r.Nama.toLowerCase() === nama.toLowerCase(); })) {
    throw galat_('Mapel "' + nama + '" sudah ada.');
  }
  const isi = {
    Nama: nama, NamaArab: teks_(d.NamaArab), Jenis: teks_(d.Jenis),
    Kitab: teks_(d.Kitab), KelasIDs: kelasIDs.join(',')
  };
  if (d.ID) {
    const r = cari_('Mapel', d.ID, rows);
    Object.keys(isi).forEach(function (k) { r[k] = isi[k]; });
    ubah_('Mapel', r);
    // Penugasan di kelas yang tidak lagi dicentang ikut dilepas
    hapusBanyak_('Penugasan', baca_('Penugasan').filter(function (p) {
      return p.MapelID === d.ID && kelasIDs.indexOf(p.KelasID) < 0;
    }));
  } else {
    isi.ID = uid_();
    isi.Urutan = maxUrut_(rows) + 1;
    tambah_('Mapel', isi);
  }
  return state_(u);
}

function hapusMapel_(d, u) {
  const r = cari_('Mapel', d.ID);
  const pakai = hitungPemakaian_('Nilai_Mapel', 'MapelID', d.ID);
  if (pakai > 0 && !d.paksa) {
    throw galat_('Mapel "' + r.Nama + '" sudah memiliki ' + pakai + ' data nilai. Jika dihapus, nilai tersebut tidak akan tampil di rapor.', 'KONFIRMASI');
  }
  hapus_('Mapel', r._row);
  hapusBanyak_('Penugasan', baca_('Penugasan').filter(function (p) { return p.MapelID === d.ID; }));
  return state_(u);
}

/** Dipakai mulai Tahap 2 (sheet nilai). Aman bila sheet belum ada. */
function hitungPemakaian_(namaSheet, kolom, id) {
  const sh = ss_().getSheetByName(namaSheet);
  if (!sh || sh.getLastRow() < 2) return 0;
  return baca_(namaSheet).filter(function (r) { return r[kolom] === id; }).length;
}

/* ============================================================
 *  PENGGUNA
 * ============================================================ */

function simpanUser_(d, u) {
  const nama = wajib_(d.Nama, 'Nama');
  const username = wajib_(d.Username, 'Username').toLowerCase();
  if (!/^[a-z0-9._]{3,30}$/.test(username)) {
    throw galat_('Username 3–30 karakter, hanya huruf kecil, angka, titik, atau garis bawah (tanpa spasi).');
  }
  const peran = (Array.isArray(d.Peran) ? d.Peran : []).filter(function (p, i, a) { return PERAN.indexOf(p) >= 0 && a.indexOf(p) === i; });
  if (!peran.length) throw galat_('Pilih minimal satu peran.');
  const aktif = d.Aktif === 'Tidak' ? 'Tidak' : 'Ya';
  const rows = baca_('Users');
  if (rows.some(function (r) { return r.ID !== d.ID && r.Username.toLowerCase() === username; })) {
    throw galat_('Username "' + username + '" sudah dipakai.');
  }
  if (d.ID) {
    const r = cari_('Users', d.ID, rows);
    if (r.ID === u.ID && (peran.indexOf('Admin') < 0 || aktif === 'Tidak')) {
      throw galat_('Anda tidak dapat mencabut peran Admin atau menonaktifkan akun Anda sendiri.');
    }
    r.Nama = nama; r.Username = username; r.Peran = peran.join(', '); r.Aktif = aktif;
    ubah_('Users', r);
    if (peran.indexOf('Wali Kelas') < 0) lepasWali_(r.ID);
    if (peran.indexOf('Ustadz Mapel') < 0) lepasPenugasan_(r.ID, 'Mapel');
    if (peran.indexOf('Ustadz Tahfidz') < 0) lepasPenugasan_(r.ID, 'Tahfidz');
  } else {
    const pw = String(d.Password || '');
    if (pw.length < 6) throw galat_('Password minimal 6 karakter.');
    const salt = uid_();
    tambah_('Users', {
      ID: uid_(), Username: username, Nama: nama, Peran: peran.join(', '),
      PasswordHash: hash_(pw, salt), Salt: salt, Aktif: aktif, Dibuat: sekarang_()
    });
  }
  return state_(u);
}

function hapusUser_(d, u) {
  if (d.ID === u.ID) throw galat_('Anda tidak dapat menghapus akun Anda sendiri.');
  const r = cari_('Users', d.ID);
  lepasWali_(r.ID);
  lepasPenugasan_(r.ID);
  lepasMusyrif_(r.ID);
  hapus_('Users', cari_('Users', d.ID)._row);
  return state_(u);
}

function resetPassword_(d, u) {
  const pw = String(d.Password || '');
  if (pw.length < 6) throw galat_('Password minimal 6 karakter.');
  const r = cari_('Users', d.ID);
  r.Salt = uid_();
  r.PasswordHash = hash_(pw, r.Salt);
  if (r.ID !== u.ID) r.WajibGanti = 'Ya';
  ubah_('Users', r);
  return state_(u);
}

/** Password acak mudah dibaca (tanpa huruf/angka yang mirip: l, 1, o, 0, i). */
function passwordAcak_() {
  const huruf = 'abcdefghjkmnpqrstuvwxyz', angka = '23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += huruf.charAt(Math.floor(Math.random() * huruf.length));
  for (let i = 0; i < 3; i++) s += angka.charAt(Math.floor(Math.random() * angka.length));
  return s;
}

/**
 * Atur ulang password beberapa pengguna sekaligus dengan password acak baru.
 * Password baru hanya dikirim sekali di jawaban ini (untuk dicetak), tidak disimpan dalam bentuk asli.
 * Pengguna wajib mengganti password saat login pertama. Akun Admin yang sedang dipakai tidak ikut.
 */
function resetMassal_(d, u) {
  const ids = Array.isArray(d.IDs) ? d.IDs : [];
  if (!ids.length) throw galat_('Pilih pengguna yang passwordnya akan diatur ulang.');
  const ubah = [], kartu = [];
  baca_('Users').forEach(function (r) {
    if (ids.indexOf(r.ID) < 0 || r.ID === u.ID) return;
    const pw = passwordAcak_();
    r.Salt = uid_();
    r.PasswordHash = hash_(pw, r.Salt);
    r.WajibGanti = 'Ya';
    ubah.push(r);
    kartu.push({ ID: r.ID, Nama: r.Nama, Username: r.Username, Peran: daftarPeran_(r.Peran), Password: pw, Aktif: r.Aktif });
  });
  if (!ubah.length) throw galat_('Tidak ada pengguna yang diatur ulang.');
  tulisBanyak_('Users', ubah, []);
  let url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) { url = ''; }
  const st = state_(u);
  st.kartuAkun = { daftar: kartu, url: url };
  return st;
}

/**
 * Impor pengguna dari template Excel.
 * d = { baris: [{ _baris, ID?, Nama, Username, Password, Peran: [], WaliKelas (nama kelas), Aktif }] }
 * Dicocokkan lewat ID lalu username. Semua baris diperiksa dulu; bila ada yang salah, tidak ada yang disimpan.
 */
function imporUser_(d, u) {
  const baris = Array.isArray(d.baris) ? d.baris : [];
  if (!baris.length) throw galat_('Tidak ada data untuk diimpor.');
  if (baris.length > 500) throw galat_('Maksimal 500 pengguna sekali impor.');
  const rows = baca_('Users');
  const kelasNama = petaKelas_();
  const salah = [], rencana = [], unameFile = {}, waliFile = {};
  baris.forEach(function (b) {
    const no = 'Baris ' + (b._baris || '?') + ': ';
    const nama = teks_(b.Nama), username = teks_(b.Username).toLowerCase();
    if (!nama) return salah.push(no + 'nama kosong');
    if (!/^[a-z0-9._]{3,30}$/.test(username)) return salah.push(no + 'username "' + username + '" tidak valid (3–30 huruf kecil/angka/titik/garis bawah)');
    if (unameFile[username]) return salah.push(no + 'username "' + username + '" ganda di file');
    unameFile[username] = true;
    const lama = (b.ID && rows.filter(function (r) { return r.ID === b.ID; })[0]) || rows.filter(function (r) { return r.Username.toLowerCase() === username; })[0];
    if (rows.some(function (r) { return r.Username.toLowerCase() === username && (!lama || r.ID !== lama.ID); })) return salah.push(no + 'username "' + username + '" sudah dipakai pengguna lain');
    const peran = (Array.isArray(b.Peran) ? b.Peran : []).filter(function (p, i, a) { return PERAN.indexOf(p) >= 0 && a.indexOf(p) === i; });
    if (!peran.length) return salah.push(no + 'pilih minimal satu peran');
    const pw = String(b.Password == null ? '' : b.Password);
    if (!lama && pw.length < 6) return salah.push(no + 'password akun baru minimal 6 karakter');
    if (lama && pw && pw.length < 6) return salah.push(no + 'password minimal 6 karakter');
    const aktif = teks_(b.Aktif) === 'Tidak' ? 'Tidak' : 'Ya';
    if (lama && lama.ID === u.ID && (peran.indexOf('Admin') < 0 || aktif === 'Tidak')) return salah.push(no + 'tidak dapat mencabut peran Admin / menonaktifkan akun Anda sendiri');
    // Wali untuk kelas: boleh lebih dari satu, dipisah titik koma
    const kelasIDs = [];
    const daftarKls = String(b.WaliKelas || '').split(';').map(function (x) { return x.trim(); }).filter(String);
    for (let i = 0; i < daftarKls.length; i++) {
      const nk = daftarKls[i], kid = kelasNama[normalKelas_(nk)];
      if (kid === '?') return salah.push(no + 'kelas "' + nk + '" ada di beberapa marhalah, tulis lengkap misalnya "MA · X - A"');
      if (!kid) return salah.push(no + 'kelas "' + nk + '" tidak ada');
      if (peran.indexOf('Wali Kelas') < 0) return salah.push(no + 'centang peran Wali Kelas bila menjadi wali ' + nk);
      if (waliFile[kid]) return salah.push(no + 'kelas ' + nk + ' sudah diberi wali di baris lain');
      waliFile[kid] = true;
      kelasIDs.push(kid);
    }
    rencana.push({ lama: lama, nama: nama, username: username, pw: pw, peran: peran, aktif: aktif, kelasIDs: kelasIDs });
  });
  if (salah.length) throw galat_('Ada ' + salah.length + ' baris bermasalah: ' + salah.slice(0, 5).join('; ') + (salah.length > 5 ? '; …' : ''));

  const ubah = [], tambah = [];
  let baru = 0, diubah = 0;
  rencana.forEach(function (x) {
    if (x.lama) {
      const r = x.lama, p = x.peran.join(', ');
      const beda = r.Nama !== x.nama || r.Username !== x.username || r.Peran !== p || r.Aktif !== x.aktif || x.pw;
      if (!beda) { x.ID = r.ID; return; }
      r.Nama = x.nama; r.Username = x.username; r.Peran = p; r.Aktif = x.aktif;
      if (x.pw) { r.Salt = uid_(); r.PasswordHash = hash_(x.pw, r.Salt); if (r.ID !== u.ID) r.WajibGanti = 'Ya'; }
      ubah.push(r); diubah++; x.ID = r.ID;
    } else {
      const salt = uid_();
      x.ID = uid_();
      tambah.push({ ID: x.ID, Username: x.username, Nama: x.nama, Peran: x.peran.join(', '), PasswordHash: hash_(x.pw, salt), Salt: salt, Aktif: x.aktif, Dibuat: sekarang_(), WajibGanti: 'Ya' });
      baru++;
    }
  });
  tulisBanyak_('Users', ubah, tambah);
  rencana.forEach(function (x) {
    if (!x.lama) return;
    if (x.peran.indexOf('Wali Kelas') < 0) lepasWali_(x.ID);
    if (x.peran.indexOf('Ustadz Mapel') < 0) lepasPenugasan_(x.ID, 'Mapel');
    if (x.peran.indexOf('Ustadz Tahfidz') < 0) lepasPenugasan_(x.ID, 'Tahfidz');
  });
  // Wali kelas dari file
  const kelasById = {};
  baca_('Kelas').forEach(function (k) { kelasById[k.ID] = k; });
  const kelasUbah = [];
  rencana.forEach(function (x) {
    x.kelasIDs.forEach(function (kid) {
      const k = kelasById[kid];
      if (k.WaliKelasID !== x.ID) { k.WaliKelasID = x.ID; kelasUbah.push(k); }
    });
  });
  tulisBanyak_('Kelas', kelasUbah, []);
  const st = state_(u);
  st.hasilImpor = { baru: baru, ubah: diubah, wali: kelasUbah.length };
  return st;
}

function lepasWali_(userID) {
  baca_('Kelas').forEach(function (k) {
    if (k.WaliKelasID === userID) { k.WaliKelasID = ''; ubah_('Kelas', k); }
  });
}

/* ============================================================
 *  SANTRI (VERSI SINGKAT)
 * ============================================================ */

function simpanSantri_(d, u) {
  const nama = wajib_(d.Nama, 'Nama santri');
  const nis = teks_(d.NIS);
  if (['L', 'P'].indexOf(d.JK) < 0) throw galat_('Pilih jenis kelamin.');
  const kelasID = teks_(d.KelasID);
  const kls = kelasID ? baca_('Kelas').filter(function (k) { return k.ID === kelasID; })[0] : null;
  if (kelasID && !kls) throw galat_('Kelas tidak ditemukan.');
  const pesanGender = cekGenderKelas_(kls, d.JK);
  if (pesanGender) throw galat_(nama + ': ' + pesanGender);
  const status = ['Aktif', 'Alumni', 'Keluar'].indexOf(d.Status) >= 0 ? d.Status : 'Aktif';
  const rows = baca_('Santri');
  const kembar = nis && rows.filter(function (r) { return r.ID !== d.ID && r.NIS === nis; })[0];
  if (kembar) throw galat_('NIS ' + nis + ' sudah dipakai oleh ' + kembar.Nama + '.');
  if (d.ID) {
    const r = cari_('Santri', d.ID, rows);
    r.NIS = nis; r.Nama = nama; r.JK = d.JK; r.KelasID = kelasID; r.Status = status;
    ubah_('Santri', r);
  } else {
    tambah_('Santri', { ID: uid_(), NIS: nis, Nama: nama, JK: d.JK, KelasID: kelasID, Status: status, Dibuat: sekarang_() });
  }
  return state_(u);
}

function hapusSantri_(d, u) {
  const r = cari_('Santri', d.ID);
  const pakai = ['Nilai_Mapel', 'Nilai_Tahfidz', 'Target_Hafalan', 'Ujian_Tahfidz', 'Data_Wali', 'Hafalan_Total'].reduce(function (n, sh) {
    return n + hitungPemakaian_(sh, 'SantriID', d.ID);
  }, 0);
  if (pakai > 0 && !d.paksa) {
    throw galat_('Santri "' + r.Nama + '" sudah memiliki ' + pakai + ' data penilaian. Untuk santri yang keluar, sebaiknya ubah statusnya menjadi "Keluar". Tetap hapus?', 'KONFIRMASI');
  }
  hapus_('Santri', r._row);
  hapusBanyak_('Foto', baca_('Foto').filter(function (x) { return x.SantriID === d.ID; }));
  return state_(u);
}

/* ============================================================
 *  TAHAP 2 — PENUGASAN
 * ============================================================ */

/**
 * Simpan pengampu untuk satu kelas.
 * d = { KelasID, daftar: [{ Jenis: 'Mapel'|'Tahfidz', MapelID, UstadzID }] }
 * UstadzID kosong berarti belum ditetapkan (baris penugasan dihapus).
 */
function simpanPenugasan_(d, u) {
  const kelas = cari_('Kelas', d.KelasID);
  const users = baca_('Users');
  const mapelKelas = baca_('Mapel').filter(function (m) { return String(m.KelasIDs || '').split(',').indexOf(kelas.ID) >= 0; })
    .map(function (m) { return m.ID; });
  const ingin = {};
  (Array.isArray(d.daftar) ? d.daftar : []).forEach(function (x) {
    const jenis = x.Jenis === 'Tahfidz' ? 'Tahfidz' : 'Mapel';
    const mid = jenis === 'Tahfidz' ? '' : teks_(x.MapelID);
    const uid = teks_(x.UstadzID);
    if (jenis === 'Mapel' && mapelKelas.indexOf(mid) < 0) return;
    if (!uid) return;
    const usr = users.filter(function (z) { return z.ID === uid; })[0];
    const perlu = jenis === 'Tahfidz' ? 'Ustadz Tahfidz' : 'Ustadz Mapel';
    if (!usr || daftarPeran_(usr.Peran).indexOf(perlu) < 0) throw galat_('Pengampu ' + (jenis === 'Tahfidz' ? 'tahfidz' : 'mapel') + ' harus pengguna berperan ' + perlu + '.');
    ingin[jenis + '|' + mid] = { Jenis: jenis, MapelID: mid, KelasID: kelas.ID, UstadzID: uid };
  });

  const ada = baca_('Penugasan').filter(function (p) { return p.KelasID === kelas.ID; });
  const ubah = [], tambah = [], buang = [];
  ada.forEach(function (p) {
    const k = p.Jenis + '|' + (p.Jenis === 'Tahfidz' ? '' : p.MapelID);
    const w = ingin[k];
    if (!w) buang.push(p);
    else {
      if (p.UstadzID !== w.UstadzID) { p.UstadzID = w.UstadzID; ubah.push(p); }
      delete ingin[k];
    }
  });
  Object.keys(ingin).forEach(function (k) { const w = ingin[k]; w.ID = uid_(); tambah.push(w); });
  tulisBanyak_('Penugasan', ubah, tambah);
  hapusBanyak_('Penugasan', buang);
  return state_(u);
}

function lepasPenugasan_(userID, jenis) {
  hapusBanyak_('Penugasan', baca_('Penugasan').filter(function (p) { return p.UstadzID === userID && (!jenis || p.Jenis === jenis); }));
}

/* ============================================================
 *  TAHAP 2 — LEMBAR PENILAIAN
 *  diniyah : nilai mapel (satu nilai per mapel)
 *  tahfidz : nilai per juz (kelancaran, makhroj, tajwid)
 *  target  : target hafalan per santri (bawaan dari kelas)
 *  ujian   : ujian tahfidz lisan & tulis
 *  wali    : kehadiran, akhlak, pengamalan ilmu, keputusan
 * ============================================================ */

const LEMBAR = {
  diniyah: { sheet: 'Nilai_Mapel', kunci: 'MapelID', kolom: { Nilai: 'angka' } },
  // Tabel 30 juz: kolom J<juz>_<aspek>, disimpan satu baris per santri per juz per semester
  tahfidz: { sheet: 'Nilai_Tahfidz', grid: true, kolom: kolomJuz_() },
  // Riwayat total hafalan per slot jenjang-semester; kolom ditentukan jenjang kelas
  riwayat: { sheet: 'Hafalan_Total', riwayat: true, kolom: {} },
  target:  { sheet: 'Target_Hafalan', kolom: { Target: 'juz' } },
  ujian:   { sheet: 'Ujian_Tahfidz', kolom: { Lisan: 'angka', Tulis: 'angka' } },
  wali:    { sheet: 'Data_Wali', kolom: { Sakit: 'hari', Izin: 'hari', Alpa: 'hari', PredAkhlak: 'pred', Akhlak: 'narasi', PredPengamalan: 'pred', Pengamalan: 'narasi', Keputusan: 'teks' } }
};
const ASPEK_TAHFIDZ = ['Kelancaran', 'Makhraj', 'Tajwid'];
/** Kolom ujian tahfidz yang dipakai sesuai Pengaturan. */
/** Pengaturan tahfidz menurut jenis kelas: 'P' = putri, selain itu putra. */
function pakaiTarget_(gender, cf) { cf = cf || configObj_(); return (gender === 'P' ? cf.tahfidzTargetP : cf.tahfidzTarget) !== 'Tidak'; }
function kolomUjian_(gender) {
  const cf = configObj_();
  const m = gender === 'P' ? cf.tahfidzUjianP : cf.tahfidzUjian;
  return m === 'lisan' ? ['Lisan'] : m === 'tulis' ? ['Tulis'] : m === 'tidak' ? [] : ['Lisan', 'Tulis'];
}
function kolomJuz_() {
  const o = {};
  for (let j = 1; j <= 30; j++) ['Kelancaran', 'Makhraj', 'Tajwid'].forEach(function (k) { o['J' + j + '_' + k] = 'angka'; });
  return o;
}
const PRED_NARASI = ['Sangat Baik', 'Baik', 'Cukup', 'Kurang'];

function taAktif_() {
  const t = baca_('TahunAjaran').filter(function (x) { return x.Aktif === 'Ya'; })[0];
  if (!t) throw galat_('Belum ada tahun ajaran aktif. Atur di menu Tahun Ajaran.');
  return t;
}
/** Kunci urutan semester: "2026/2027-1" (Ganjil) < "2026/2027-2" (Genap). */
function urutTA_(t) { return String(t.TahunAjaran) + '-' + (t.Semester === 'Genap' ? '2' : '1'); }

/** Juz yang lengkap ketiga aspeknya, sampai dengan semester `ta` (kumulatif). Hasil: { SantriID: { juz: nilaiRata } } */
function juzTuntas_(ta, ids) {
  const urut = {};
  baca_('TahunAjaran').forEach(function (t) { urut[t.ID] = urutTA_(t); });
  const batas = urutTA_(ta);
  const hasil = {}, kapan = {};
  baca_('Nilai_Tahfidz').forEach(function (r) {
    if (ids && !ids[r.SantriID]) return;
    if (!urut[r.TAID] || urut[r.TAID] > batas) return;
    if (!ASPEK_TAHFIDZ.every(function (k) { return String(r[k] || '') !== ''; })) return;
    const key = r.SantriID + '|' + r.Juz;
    if (kapan[key] && kapan[key] > urut[r.TAID]) return; // pakai nilai terbaru
    kapan[key] = urut[r.TAID];
    const rata = Math.round(ASPEK_TAHFIDZ.reduce(function (n, k) { return n + Number(r[k]); }, 0) / 3 * 100) / 100;
    (hasil[r.SantriID] = hasil[r.SantriID] || {})[r.Juz] = rata;
  });
  return hasil;
}

/** Target hafalan efektif tiap santri: isian per santri semester ini, atau target kelas. */
function targetSantri_(ta, santri) {
  const kelas = {};
  baca_('Kelas').forEach(function (k) { kelas[k.ID] = k.Target || ''; });
  const isi = {};
  baca_('Target_Hafalan').forEach(function (r) { if (r.TAID === ta.ID && r.Target !== '') isi[r.SantriID] = r.Target; });
  const hasil = {};
  santri.forEach(function (s) { hasil[s.ID] = isi[s.ID] !== undefined ? isi[s.ID] : (kelas[s.KelasID] || ''); });
  return hasil;
}

/** Menentukan santri yang boleh diisi pengguna untuk satu lembar. Melempar galat bila tidak berhak. */
function izinLembar_(d, u) {
  const jenis = d.jenis;
  if (!LEMBAR[jenis]) throw galat_('Jenis lembar tidak dikenal.');
  const admin = punya_(u, 'Admin');
  const kelas = cari_('Kelas', teks_(d.KelasID));
  const konteks = { jenis: jenis, KelasID: kelas.ID, MapelID: '', Juz: '' };
  const tolak = function () { throw galat_('Anda tidak ditugaskan untuk lembar ini.'); };
  const peg = baca_('Penugasan');

  if (jenis === 'diniyah') {
    const m = cari_('Mapel', teks_(d.MapelID));
    if (String(m.KelasIDs || '').split(',').indexOf(kelas.ID) < 0) throw galat_('Mapel ' + m.Nama + ' tidak berlaku di ' + kelas.Nama + '.');
    konteks.MapelID = m.ID;
    if (!admin && !peg.some(function (p) { return p.Jenis === 'Mapel' && p.MapelID === m.ID && p.KelasID === kelas.ID && p.UstadzID === u.ID; })) tolak();
  } else if (jenis === 'wali') {
    if (!admin && kelas.WaliKelasID !== u.ID) tolak();
  } else { // tahfidz, riwayat, target, ujian
    if (!admin && !peg.some(function (p) { return p.Jenis === 'Tahfidz' && p.KelasID === kelas.ID && p.UstadzID === u.ID; })) tolak();
  }
  const santri = baca_('Santri').filter(function (s) { return s.Status === 'Aktif' && s.KelasID === kelas.ID; })
    .sort(function (a, b) { return a.Nama.localeCompare(b.Nama, 'id'); });
  return { konteks: konteks, santri: santri, kelas: kelas };
}

function cocokKunci_(def, r, konteks) { return !def.kunci || String(r[def.kunci]) === String(konteks[def.kunci]); }

function muatLembar_(d, u) {
  const ta = taAktif_();
  const iz = izinLembar_(d, u);
  const jenis = iz.konteks.jenis;
  const def = LEMBAR[jenis];
  const ids = {};
  iz.santri.forEach(function (s) { ids[s.ID] = true; });
  const nilai = {};
  let kolomLembar = Object.keys(def.kolom);
  const tambahan = {};
  if (def.grid) {
    // Tabel 30 juz: satu baris sheet per juz → kolom J<juz>_<aspek>
    baca_(def.sheet).forEach(function (r) {
      if (r.TAID !== ta.ID || !ids[r.SantriID]) return;
      const o = nilai[r.SantriID] = nilai[r.SantriID] || {};
      ASPEK_TAHFIDZ.forEach(function (k) { if (String(r[k] || '') !== '') o['J' + r.Juz + '_' + k] = r[k]; });
    });
  } else if (def.riwayat) {
    const slot = slotKelas_(ta, iz.kelas.ID);
    const kol = kolomRiwayat_(slot.JenjangID);
    kolomLembar = kol.map(function (c) { return c.k; });
    tambahan.slot = slot;
    tambahan.kolomRiwayat = kol;
    const boleh = {};
    kolomLembar.forEach(function (k) { boleh[k] = true; });
    iz.santri.forEach(function (s) { nilai[s.ID] = { Awal: s.HafalanAwal || '' }; });
    baca_(def.sheet).forEach(function (r) {
      const k = r.JenjangID + '_' + r.Semester;
      if (ids[r.SantriID] && boleh[k] && r.Total !== '') nilai[r.SantriID][k] = r.Total;
    });
  } else {
    baca_(def.sheet).forEach(function (r) {
      if (r.TAID !== ta.ID || !ids[r.SantriID] || !cocokKunci_(def, r, iz.konteks)) return;
      const o = {};
      Object.keys(def.kolom).forEach(function (k) { o[k] = r[k] || ''; });
      nilai[r.SantriID] = o;
    });
  }

  if (jenis === 'target') {
    const jumlah = jumlahHafalan_(ta, iz.santri);
    const target = targetSantri_(ta, iz.santri);
    tambahan.hafalan = {};
    iz.santri.forEach(function (s) { tambahan.hafalan[s.ID] = { jumlah: jumlah[s.ID], target: target[s.ID] }; });
    tambahan.targetKelas = iz.kelas.Target || '';
  }

  if (jenis === 'wali') tambahan.ringkasan = ringkasanSantri_(ta, iz.kelas, iz.santri);

  return bersih_(Object.assign({
    konteks: iz.konteks,
    ta: { ID: ta.ID, TahunAjaran: ta.TahunAjaran, Semester: ta.Semester, Terkunci: ta.Terkunci === 'Ya' },
    kolom: kolomLembar,
    santri: iz.santri.map(function (s) { return { ID: s.ID, NIS: s.NIS, Nama: s.Nama, JK: s.JK, KelasID: s.KelasID }; }),
    nilai: nilai
  }, tambahan));
}

/**
 * Bahan narasi wali kelas: rata-rata nilai mapel, jumlah juz & target, ujian tahfidz, peringkat.
 */
function ringkasanSantri_(ta, kelas, santri) {
  const ids = {};
  santri.forEach(function (s) { ids[s.ID] = true; });
  const mapel = baca_('Mapel').filter(function (m) { return String(m.KelasIDs || '').split(',').indexOf(kelas.ID) >= 0; });
  const berlaku = {};
  mapel.forEach(function (m) { berlaku[m.ID] = true; });
  const jml = {}, n = {};
  baca_('Nilai_Mapel').forEach(function (r) {
    if (r.TAID !== ta.ID || !ids[r.SantriID] || !berlaku[r.MapelID] || r.Nilai === '') return;
    jml[r.SantriID] = (jml[r.SantriID] || 0) + Number(r.Nilai);
    n[r.SantriID] = (n[r.SantriID] || 0) + 1;
  });
  const uji = {};
  const kolUji = kolomUjian_(kelas.Gender);
  baca_('Ujian_Tahfidz').forEach(function (r) {
    if (r.TAID !== ta.ID || !ids[r.SantriID] || !kolUji.length || !kolUji.every(function (k) { return r[k] !== ''; })) return;
    uji[r.SantriID] = Math.round(kolUji.reduce(function (n, k) { return n + Number(r[k]); }, 0) / kolUji.length * 100) / 100;
  });
  const jumlah = jumlahHafalan_(ta, santri);
  const target = targetSantri_(ta, santri);
  const cf = configObj_();
  const hasil = {};
  santri.forEach(function (s) {
    hasil[s.ID] = {
      rata: n[s.ID] ? Math.round(jml[s.ID] / n[s.ID] * 100) / 100 : null,
      terisi: n[s.ID] || 0, jumlahMapel: mapel.length,
      juz: jumlah[s.ID], target: pakaiTarget_(kelas.Gender, cf) ? target[s.ID] : '',
      ujian: uji[s.ID] !== undefined ? uji[s.ID] : null
    };
  });
  // Peringkat sementara dari rata-rata nilai yang sudah masuk (nilai sama = peringkat sama)
  const urut = santri.filter(function (s) { return hasil[s.ID].rata !== null; })
    .sort(function (a, b) { return hasil[b.ID].rata - hasil[a.ID].rata; });
  urut.forEach(function (s, i) {
    hasil[s.ID].peringkat = i > 0 && hasil[s.ID].rata === hasil[urut[i - 1].ID].rata ? hasil[urut[i - 1].ID].peringkat : i + 1;
  });
  return hasil;
}

/** Memeriksa & merapikan satu isian. Mengembalikan teks rapi atau melempar pesan. */
function rapikanIsian_(tipe, v) {
  let s = String(v == null ? '' : v).trim();
  if (s === '') return '';
  if (tipe === 'teks') { if (s.length > 300) throw 'maksimal 300 karakter'; return s; }
  if (tipe === 'narasi') { if (s.length > 1000) throw 'maksimal 1000 karakter'; return s; }
  if (tipe === 'pred') {
    const p = PRED_NARASI.filter(function (x) { return x.toLowerCase() === s.toLowerCase(); })[0];
    if (!p) throw 'harus salah satu dari ' + PRED_NARASI.join('/');
    return p;
  }
  const n = Number(s.replace(',', '.'));
  if (isNaN(n)) throw 'harus berupa angka';
  if (tipe === 'angka') { if (n < 0 || n > 100) throw 'harus 0–100'; return String(Math.round(n * 100) / 100); }
  if (tipe === 'juz')   { if (n < 0 || n > 30) throw 'harus 0–30'; return String(Math.round(n * 100) / 100); }
  if (tipe === 'hari')  { if (n < 0 || n > 200 || Math.floor(n) !== n) throw 'harus bilangan bulat 0–200'; return String(n); }
  return s;
}

/**
 * d = { jenis, KelasID, MapelID?, Juz?, baris: [{ SantriID, <kolom>: nilai }] }
 * Hanya kolom yang dikirim yang diubah. Isian kosong yang dikirim = dikosongkan.
 */
function simpanLembar_(d, u) {
  const ta = taAktif_();
  if (ta.Terkunci === 'Ya') throw galat_('Semester ' + ta.TahunAjaran + ' ' + ta.Semester + ' sudah dikunci. Nilai tidak dapat diubah.');
  const iz = izinLembar_(d, u);
  const jenis = iz.konteks.jenis;
  const def = LEMBAR[jenis];
  const boleh = {};
  iz.santri.forEach(function (s) { boleh[s.ID] = s; });
  if (def.grid) return simpanGridJuz_(d, u, ta, iz, boleh);
  if (def.riwayat) return simpanRiwayat_(d, u, ta, iz, boleh);

  const salah = [], bersihBaris = [];
  (Array.isArray(d.baris) ? d.baris : []).forEach(function (b) {
    const s = boleh[b.SantriID];
    if (!s) { salah.push('Santri tidak ada di lembar ini (' + b.SantriID + ')'); return; }
    const o = { SantriID: s.ID };
    Object.keys(def.kolom).forEach(function (k) {
      if (!(k in b)) return;
      try { o[k] = rapikanIsian_(def.kolom[k], b[k]); }
      catch (pesan) { salah.push(s.Nama + ' – ' + k + ' ' + pesan); }
    });
    bersihBaris.push(o);
  });
  if (salah.length) throw galat_('Ada ' + salah.length + ' isian tidak valid: ' + salah.slice(0, 5).join('; ') + (salah.length > 5 ? '; …' : ''));

  const ada = {};
  baca_(def.sheet).forEach(function (r) { if (r.TAID === ta.ID && cocokKunci_(def, r, iz.konteks)) ada[r.SantriID] = r; });
  const waktu = sekarang_();
  const ubah = [], tambah = [];
  bersihBaris.forEach(function (o) {
    const r = ada[o.SantriID];
    const kolomDikirim = Object.keys(o).filter(function (k) { return k !== 'SantriID'; });
    if (r) {
      if (!kolomDikirim.some(function (k) { return (r[k] || '') !== o[k]; })) return;
      kolomDikirim.forEach(function (k) { r[k] = o[k]; });
      r.Diubah = waktu; r.Oleh = u.Nama;
      ubah.push(r);
    } else {
      if (!kolomDikirim.some(function (k) { return o[k] !== ''; })) return;
      const n = { ID: uid_(), TAID: ta.ID, SantriID: o.SantriID, Diubah: waktu, Oleh: u.Nama };
      if (def.kunci) n[def.kunci] = iz.konteks[def.kunci];
      Object.keys(def.kolom).forEach(function (k) { n[k] = k in o ? o[k] : ''; });
      tambah.push(n);
    }
  });
  tulisBanyak_(def.sheet, ubah, tambah);
  return { lembar: muatLembar_(d, u), state: state_(u), tersimpan: ubah.length + tambah.length };
}

/** Simpan tabel 30 juz: kolom J<juz>_<aspek> dipecah menjadi baris per juz di Nilai_Tahfidz. */
function simpanGridJuz_(d, u, ta, iz, boleh) {
  const salah = [], perubahan = {}; // SantriID|Juz -> {aspek: nilai}
  (Array.isArray(d.baris) ? d.baris : []).forEach(function (b) {
    const s = boleh[b.SantriID];
    if (!s) { salah.push('Santri tidak ada di lembar ini (' + b.SantriID + ')'); return; }
    Object.keys(b).forEach(function (k) {
      const m = /^J(\d{1,2})_(Kelancaran|Makhraj|Tajwid)$/.exec(k);
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 30) return;
      try {
        const v = rapikanIsian_('angka', b[k]);
        (perubahan[s.ID + '|' + Number(m[1])] = perubahan[s.ID + '|' + Number(m[1])] || {})[m[2]] = v;
      } catch (pesan) { salah.push(s.Nama + ' – Juz ' + m[1] + ' ' + m[2] + ' ' + pesan); }
    });
  });
  if (salah.length) throw galat_('Ada ' + salah.length + ' isian tidak valid: ' + salah.slice(0, 5).join('; ') + (salah.length > 5 ? '; …' : ''));
  const ada = {};
  baca_('Nilai_Tahfidz').forEach(function (r) { if (r.TAID === ta.ID && boleh[r.SantriID]) ada[r.SantriID + '|' + Number(r.Juz)] = r; });
  const waktu = sekarang_(), ubah = [], tambah = [], santriBerubah = {};
  Object.keys(perubahan).forEach(function (key) {
    const o = perubahan[key], r = ada[key], bag = key.split('|');
    if (r) {
      if (!Object.keys(o).some(function (k) { return (r[k] || '') !== o[k]; })) return;
      Object.keys(o).forEach(function (k) { r[k] = o[k]; });
      r.Diubah = waktu; r.Oleh = u.Nama;
      ubah.push(r);
    } else {
      if (!Object.keys(o).some(function (k) { return o[k] !== ''; })) return;
      const n = { ID: uid_(), TAID: ta.ID, SantriID: bag[0], Juz: bag[1], Diubah: waktu, Oleh: u.Nama };
      ASPEK_TAHFIDZ.forEach(function (k) { n[k] = o[k] || ''; });
      tambah.push(n);
    }
    santriBerubah[bag[0]] = true;
  });
  tulisBanyak_('Nilai_Tahfidz', ubah, tambah);
  return { lembar: muatLembar_(d, u), state: state_(u), tersimpan: Object.keys(santriBerubah).length };
}

/** Simpan riwayat total hafalan: kolom Awal → Santri.HafalanAwal, kolom <jenjang>_<semester> → Hafalan_Total. */
function simpanRiwayat_(d, u, ta, iz, boleh) {
  const slot = slotKelas_(ta, iz.kelas.ID);
  const kol = {};
  kolomRiwayat_(slot.JenjangID).forEach(function (c) { kol[c.k] = c; });
  const salah = [], isian = [];
  (Array.isArray(d.baris) ? d.baris : []).forEach(function (b) {
    const s = boleh[b.SantriID];
    if (!s) { salah.push('Santri tidak ada di lembar ini (' + b.SantriID + ')'); return; }
    Object.keys(b).forEach(function (k) {
      if (!kol[k]) return;
      try { isian.push({ s: s, k: k, v: rapikanIsian_('juz', b[k]) }); }
      catch (pesan) { salah.push(s.Nama + ' – ' + kol[k].label + ' ' + pesan); }
    });
  });
  if (salah.length) throw galat_('Ada ' + salah.length + ' isian tidak valid: ' + salah.slice(0, 5).join('; ') + (salah.length > 5 ? '; …' : ''));
  const ada = {};
  baca_('Hafalan_Total').forEach(function (r) { if (boleh[r.SantriID]) ada[r.SantriID + '|' + r.JenjangID + '_' + r.Semester] = r; });
  const waktu = sekarang_(), ubah = [], tambah = [], santriUbah = [], berubah = {};
  isian.forEach(function (x) {
    if (x.k === 'Awal') {
      if ((x.s.HafalanAwal || '') !== x.v) { x.s.HafalanAwal = x.v; santriUbah.push(x.s); berubah[x.s.ID] = true; }
      return;
    }
    const c = kol[x.k], r = ada[x.s.ID + '|' + x.k];
    if (r) {
      if ((r.Total || '') === x.v) return;
      r.Total = x.v; r.Diubah = waktu; r.Oleh = u.Nama;
      ubah.push(r);
    } else {
      if (x.v === '') return;
      tambah.push({ ID: uid_(), SantriID: x.s.ID, JenjangID: c.jenjang, Semester: String(c.semester), Total: x.v, TAID: ta.ID, Diubah: waktu, Oleh: u.Nama });
    }
    berubah[x.s.ID] = true;
  });
  tulisBanyak_('Hafalan_Total', ubah, tambah);
  if (santriUbah.length) tulisBanyak_('Santri', santriUbah, []);
  return { lembar: muatLembar_(d, u), state: state_(u), tersimpan: Object.keys(berubah).length };
}

/**
 * Slot jenjang-semester kelas pada satu tahun ajaran. Bila belum dipilih, disarankan dari
 * semester sebelumnya (semester + 1). Hasil: { JenjangID, Semester, tersimpan }
 */
function slotKelas_(ta, kelasID) {
  const semua = baca_('Slot_Kelas');
  const r = semua.filter(function (x) { return x.TAID === ta.ID && x.KelasID === kelasID; })[0];
  if (r) return { JenjangID: r.JenjangID, Semester: Number(r.Semester), tersimpan: true };
  const urut = {};
  baca_('TahunAjaran').forEach(function (t) { urut[t.ID] = urutTA_(t); });
  const batas = urutTA_(ta);
  const lalu = semua.filter(function (x) { return x.KelasID === kelasID && urut[x.TAID] && urut[x.TAID] < batas; })
    .sort(function (a, b) { return urut[a.TAID] < urut[b.TAID] ? 1 : -1; })[0];
  if (lalu) {
    const j = daftarJenjang_().filter(function (x) { return x.id === lalu.JenjangID; })[0];
    if (j && Number(lalu.Semester) < j.semester) return { JenjangID: j.id, Semester: Number(lalu.Semester) + 1, tersimpan: false };
  }
  return { JenjangID: '', Semester: '', tersimpan: false };
}

/**
 * Jalur jenjang yang tampil untuk satu jenjang aktif: jenjang urutan sebelumnya (yang berlanjut),
 * jenjang aktif, lalu urutan berikutnya bila berlanjut dan hanya ada satu pilihan (mis. Pengabdian).
 */
function jalurJenjang_(jenjangID, daftar) {
  daftar = daftar || daftarJenjang_();
  const aktif = daftar.filter(function (j) { return j.id === jenjangID; })[0];
  if (!aktif) return [];
  const urutan = [];
  daftar.forEach(function (j) { if (urutan.indexOf(j.urutan) < 0) urutan.push(j.urutan); });
  urutan.sort(function (a, b) { return a - b; });
  const jalur = [];
  let lanjut = true;
  urutan.forEach(function (ur) {
    const di = daftar.filter(function (j) { return j.urutan === ur; });
    if (ur < aktif.urutan) di.filter(function (j) { return j.lanjut; }).forEach(function (j) { jalur.push(j); });
    else if (ur === aktif.urutan) { jalur.push(aktif); lanjut = aktif.lanjut; }
    else if (lanjut && di.length === 1) { jalur.push(di[0]); lanjut = di[0].lanjut; }
    else lanjut = false;
  });
  return jalur;
}

/** Kolom lembar riwayat: Awal masuk + setiap semester jenjang pada jalur kelas. */
function kolomRiwayat_(jenjangID) {
  const kol = [{ k: 'Awal', label: 'Awal masuk', jenjang: '', semester: 0, nama: '' }];
  jalurJenjang_(jenjangID).forEach(function (j) {
    for (let n = 1; n <= j.semester; n++) kol.push({ k: j.id + '_' + n, label: j.nama + ' ' + romawi_(n), jenjang: j.id, semester: n, nama: j.nama });
  });
  return kol;
}

function romawi_(n) { return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n] || String(n); }

/** d = { KelasID, JenjangID, Semester } — slot kelas untuk semester aktif. */
function simpanSlotKelas_(d, u) {
  const ta = taAktif_();
  if (ta.Terkunci === 'Ya') throw galat_('Semester ini sudah dikunci.');
  const iz = izinLembar_({ jenis: 'riwayat', KelasID: d.KelasID }, u);
  const j = daftarJenjang_().filter(function (x) { return x.id === teks_(d.JenjangID); })[0];
  if (!j) throw galat_('Pilih jenjang.');
  const sm = Number(d.Semester);
  if (!(sm >= 1 && sm <= j.semester && Math.floor(sm) === sm)) throw galat_('Semester ' + j.nama + ' harus 1–' + j.semester + '.');
  const r = baca_('Slot_Kelas').filter(function (x) { return x.TAID === ta.ID && x.KelasID === iz.kelas.ID; })[0];
  if (r) { r.JenjangID = j.id; r.Semester = String(sm); r.Diubah = sekarang_(); r.Oleh = u.Nama; ubah_('Slot_Kelas', r); }
  else tambah_('Slot_Kelas', { ID: uid_(), TAID: ta.ID, KelasID: iz.kelas.ID, JenjangID: j.id, Semester: String(sm), Diubah: sekarang_(), Oleh: u.Nama });
  return { lembar: muatLembar_({ jenis: 'riwayat', KelasID: iz.kelas.ID }, u), state: state_(u) };
}

/**
 * Jumlah hafalan santri pada semester `ta`: total manual di slot kelasnya (riwayat),
 * atau, bila belum diisi, jumlah juz yang lengkap nilainya sampai semester itu.
 */
function jumlahHafalan_(ta, santri, kelasPer) {
  const ids = {};
  santri.forEach(function (s) { ids[s.ID] = true; });
  const tuntas = juzTuntas_(ta, ids);
  const slot = {};
  const total = {};
  baca_('Hafalan_Total').forEach(function (r) { if (ids[r.SantriID] && r.Total !== '') total[r.SantriID + '|' + r.JenjangID + '_' + r.Semester] = Number(r.Total); });
  const hasil = {};
  santri.forEach(function (s) {
    const kid = (kelasPer && kelasPer[s.ID]) || s.KelasID;
    if (!(kid in slot)) slot[kid] = slotKelas_(ta, kid);
    const sl = slot[kid];
    const key = s.ID + '|' + sl.JenjangID + '_' + sl.Semester;
    hasil[s.ID] = sl.tersimpan && total[key] !== undefined ? total[key] : Object.keys(tuntas[s.ID] || {}).length;
  });
  return hasil;
}

/** d = { KelasID, Target } — target hafalan bawaan untuk satu kelas. */
function simpanTargetKelas_(d, u) {
  const kelas = cari_('Kelas', teks_(d.KelasID));
  const admin = punya_(u, 'Admin');
  if (!admin && !baca_('Penugasan').some(function (p) { return p.Jenis === 'Tahfidz' && p.KelasID === kelas.ID && p.UstadzID === u.ID; })) throw galat_('Anda tidak ditugaskan untuk kelas ini.');
  let t;
  try { t = rapikanIsian_('juz', d.Target); } catch (p) { throw galat_('Target ' + p + '.'); }
  if (kelas.Target !== t) { kelas.Target = t; ubah_('Kelas', kelas); }
  return { lembar: muatLembar_({ jenis: d.jenis || 'target', KelasID: kelas.ID, Juz: d.Juz }, u), state: state_(u) };
}

/**
 * Ringkasan kelengkapan isian semester aktif. Nilai: [terisi, jumlahSantri]
 * diniyah[MapelID|KelasID], tahfidz[KelasID] (santri dengan ≥1 juz semester ini), ujian[KelasID], wali[KelasID]
 */
function progres_(ta) {
  if (!ta) return {};
  const aktif = baca_('Santri').filter(function (s) { return s.Status === 'Aktif'; });
  const jmlKelas = {}, kelasSantri = {};
  aktif.forEach(function (s) { jmlKelas[s.KelasID] = (jmlKelas[s.KelasID] || 0) + 1; kelasSantri[s.ID] = s.KelasID; });
  const isi = function (r, kolom) { return kolom.every(function (k) { return String(r[k] || '') !== ''; }); };
  const hitung = function (sheet, kolom, kunciFn) {
    const wadah = {}, sudah = {};
    baca_(sheet).forEach(function (r) {
      if (r.TAID !== ta.ID || !(r.SantriID in kelasSantri) || !isi(r, kolom)) return;
      const k = kunciFn(r, kelasSantri[r.SantriID]);
      if (sudah[k + '#' + r.SantriID]) return;
      sudah[k + '#' + r.SantriID] = true;
      wadah[k] = (wadah[k] || 0) + 1;
    });
    return wadah;
    };
  const din = hitung('Nilai_Mapel', ['Nilai'], function (r, k) { return r.MapelID + '|' + k; });
  const tah = hitung('Nilai_Tahfidz', ASPEK_TAHFIDZ, function (r, k) { return k; });
  const genderKelas = {};
  baca_('Kelas').forEach(function (k) { genderKelas[k.ID] = k.Gender || ''; });
  const kolL = kolomUjian_('L'), kolP = kolomUjian_('P');
  const uji = {}, sudahUji = {};
  baca_('Ujian_Tahfidz').forEach(function (r) {
    if (r.TAID !== ta.ID || !(r.SantriID in kelasSantri) || sudahUji[r.SantriID]) return;
    const kid = kelasSantri[r.SantriID];
    const kol = genderKelas[kid] === 'P' ? kolP : kolL;
    if (!kol.length || !isi(r, kol)) return;
    sudahUji[r.SantriID] = true;
    uji[kid] = (uji[kid] || 0) + 1;
  });
  const wal = hitung('Data_Wali', ['Sakit', 'Izin', 'Alpa', 'Akhlak', 'Pengamalan'], function (r, k) { return k; });
  const hasil = { diniyah: {}, tahfidz: {}, ujian: {}, wali: {} };
  baca_('Kelas').forEach(function (k) {
    const n = jmlKelas[k.ID] || 0;
    hasil.tahfidz[k.ID] = [tah[k.ID] || 0, n];
    hasil.ujian[k.ID] = [uji[k.ID] || 0, n];
    hasil.wali[k.ID] = [wal[k.ID] || 0, n];
  });
  baca_('Mapel').forEach(function (m) {
    String(m.KelasIDs || '').split(',').filter(String).forEach(function (kid) {
      hasil.diniyah[m.ID + '|' + kid] = [din[m.ID + '|' + kid] || 0, jmlKelas[kid] || 0];
    });
  });
  return hasil;
}


/* ============================================================
 *  MONITORING KELENGKAPAN (semester aktif)
 *  Admin melihat semuanya; pengguna lain hanya tugasnya sendiri.
 * ============================================================ */
function monitoring_(d, u) {
  const ta = taAktif_();
  if (!ta) return { ta: null, santri: {}, mapel: [], tahfidz: [], wali: [] };
  const admin = punya_(u, 'Admin'), cf = configObj_();
  const santriKelas = {}, aktif = {};
  baca_('Santri').filter(function (s) { return s.Status === 'Aktif'; }).forEach(function (s) {
    (santriKelas[s.KelasID] = santriKelas[s.KelasID] || []).push(s.ID);
    aktif[s.ID] = { n: s.Nama, i: s.NIS || '', k: s.KelasID };
  });
  const nama = {}; baca_('Users').forEach(function (x) { nama[x.ID] = x.Nama; });
  const tugas = baca_('Penugasan');
  const pengampu = function (jenis, kid, mid) { return tugas.filter(function (p) { return p.Jenis === jenis && p.KelasID === kid && (jenis === 'Tahfidz' || p.MapelID === mid); })[0]; };
  const terisi = function (v) { return String(v === undefined || v === null ? '' : v).trim() !== ''; };
  const kumpul = function (sheet, syarat) { const o = {}; baca_(sheet).forEach(function (r) { if (r.TAID === ta.ID && aktif[r.SantriID] && syarat(r)) o[r.SantriID + (r.MapelID ? '|' + r.MapelID : '')] = true; }); return o; };
  const belum = function (ids, ada) { return ids.filter(function (id) { return !ada(id); }); };

  // ---- Nilai mapel
  const nilai = kumpul('Nilai_Mapel', function (r) { return terisi(r.Nilai); });
  const capaian = {}; baca_('Capaian').forEach(function (r) { if (r.TAID === ta.ID && terisi(r.Capaian)) capaian[r.MapelID + '|' + r.KelasID] = true; });
  const mapel = [];
  baca_('Mapel').forEach(function (m) {
    String(m.KelasIDs || '').split(',').filter(String).forEach(function (kid) {
      const ids = santriKelas[kid] || [], p = pengampu('Mapel', kid, m.ID);
      if (!admin && !(p && p.UstadzID === u.ID)) return;
      const b = belum(ids, function (id) { return nilai[id + '|' + m.ID]; });
      mapel.push({ KelasID: kid, MapelID: m.ID, Mapel: m.Nama, Jenis: m.Jenis || '', UstadzID: p ? p.UstadzID : '', Ustadz: p ? nama[p.UstadzID] || '' : '',
        n: ids.length, isi: ids.length - b.length, belum: b, capaian: !!capaian[m.ID + '|' + kid] });
    });
  });

  // ---- Tahfidz
  const juz = kumpul('Nilai_Tahfidz', function (r) { return ASPEK_TAHFIDZ.every(function (k) { return terisi(r[k]); }); });
  const target = kumpul('Target_Hafalan', function (r) { return terisi(r.Target); });
  const ujianBaris = {}; baca_('Ujian_Tahfidz').forEach(function (r) { if (r.TAID === ta.ID && aktif[r.SantriID]) ujianBaris[r.SantriID] = r; });
  const totalH = baca_('Hafalan_Total');
  const kelasList = baca_('Kelas');
  const tahfidz = [];
  kelasList.forEach(function (k) {
    const ids = santriKelas[k.ID] || [], p = pengampu('Tahfidz', k.ID);
    if (!ids.length) return;
    if (!admin && !(p && p.UstadzID === u.ID)) return;
    const slot = slotKelas_(ta, k.ID);
    const kolU = kolomUjian_(k.Gender), pakaiT = pakaiTarget_(k.Gender, cf);
    const riw = {};
    if (slot.JenjangID) totalH.forEach(function (r) { if (r.JenjangID === slot.JenjangID && Number(r.Semester) === Number(slot.Semester) && aktif[r.SantriID] && terisi(r.Total)) riw[r.SantriID] = true; });
    tahfidz.push({ KelasID: k.ID, Gender: k.Gender || '', UstadzID: p ? p.UstadzID : '', Ustadz: p ? nama[p.UstadzID] || '' : '', n: ids.length,
      juz: belum(ids, function (id) { return juz[id]; }),
      target: pakaiT ? belum(ids, function (id) { return target[id]; }) : null,
      slot: !!slot.JenjangID, slotTersimpan: !!slot.tersimpan,
      riwayat: slot.JenjangID ? belum(ids, function (id) { return riw[id]; }) : ids.slice(),
      ujian: kolU.length ? belum(ids, function (id) { const r = ujianBaris[id]; return r && kolU.every(function (c) { return terisi(r[c]); }); }) : null, kolomUjian: kolU });
  });

  // ---- Wali kelas
  const genap = ta.Semester === 'Genap';
  const kolW = ['Sakit', 'Izin', 'Alpa', 'Akhlak', 'Pengamalan'].concat(genap ? ['Keputusan'] : []);
  const dw = {}; baca_('Data_Wali').forEach(function (r) { if (r.TAID === ta.ID && aktif[r.SantriID]) dw[r.SantriID] = r; });
  const wali = [];
  kelasList.forEach(function (k) {
    const ids = santriKelas[k.ID] || [];
    if (!ids.length) return;
    if (!admin && k.WaliKelasID !== u.ID) return;
    const kurang = {};
    const b = belum(ids, function (id) { const r = dw[id] || {}; const x = kolW.filter(function (c) { return !terisi(r[c]); }); if (x.length) kurang[id] = x; return !x.length; });
    wali.push({ KelasID: k.ID, Gender: k.Gender || '', WaliID: k.WaliKelasID || '', Wali: nama[k.WaliKelasID] || '', n: ids.length, belum: b, kurang: kurang });
  });

  // Hanya santri yang muncul di daftar "belum" yang dikirim namanya
  const perlu = {};
  mapel.forEach(function (x) { x.belum.forEach(function (id) { perlu[id] = 1; }); });
  tahfidz.forEach(function (x) { [x.juz, x.target || [], x.riwayat, x.ujian || []].forEach(function (a) { a.forEach(function (id) { perlu[id] = 1; }); }); });
  wali.forEach(function (x) { x.belum.forEach(function (id) { perlu[id] = 1; }); });
  const santri = {}; Object.keys(perlu).forEach(function (id) { santri[id] = aktif[id]; });
  return { ta: { TahunAjaran: ta.TahunAjaran, Semester: ta.Semester }, admin: admin, genap: genap, kolomWali: kolW, santri: santri, mapel: mapel, tahfidz: tahfidz, wali: wali };
}

/* ============================================================
 *  TAHAP 2 — IMPORT SANTRI
 * ============================================================ */

/**
 * d = { baris: [{ ID?, NIS, Nama, JK, Kelas (nama), Status }] }
 * Dicocokkan dengan ID (dari template), lalu NIS. Selain itu ditambahkan sebagai santri baru.
 */
function imporSantri_(d, u) {
  const baris = Array.isArray(d.baris) ? d.baris : [];
  if (!baris.length) throw galat_('Tidak ada data untuk diimpor.');
  if (baris.length > 2000) throw galat_('Maksimal 2000 baris sekali impor.');
  const kelasNama = petaKelas_();
  const kelasById = {};
  baca_('Kelas').forEach(function (k) { kelasById[k.ID] = k; });
  const rows = baca_('Santri');
  const byId = {}, byNis = {};
  rows.forEach(function (r) { byId[r.ID] = r; if (r.NIS) byNis[r.NIS] = r; });

  const salah = [], nisDipakai = {};
  const ubah = [], tambah = [];
  const waktu = sekarang_();
  baris.forEach(function (b, i) {
    const no = 'Baris ' + (b._baris || i + 1);
    const nama = teks_(b.Nama), nis = teks_(b.NIS);
    let jk = teks_(b.JK).toUpperCase();
    if (jk === 'LAKI-LAKI') jk = 'L';
    if (jk === 'PEREMPUAN') jk = 'P';
    const status = teks_(b.Status) || 'Aktif';
    const kNama = teks_(b.Kelas);
    if (!nama) { salah.push(no + ': nama kosong'); return; }
    if (['L', 'P'].indexOf(jk) < 0) { salah.push(no + ' (' + nama + '): JK harus L atau P'); return; }
    if (['Aktif', 'Alumni', 'Keluar'].indexOf(status) < 0) { salah.push(no + ' (' + nama + '): status tidak dikenal'); return; }
    let kid = '';
    if (kNama) {
      kid = kelasNama[normalKelas_(kNama)];
      if (kid === '?') { salah.push(no + ' (' + nama + '): kelas "' + kNama + '" ada di beberapa marhalah, tulis lengkap misalnya "MA X - A"'); return; }
      if (!kid) { salah.push(no + ' (' + nama + '): kelas "' + kNama + '" tidak ada'); return; }
      const pg = cekGenderKelas_(kelasById[kid], jk);
      if (pg) { salah.push(no + ' (' + nama + '): ' + pg); return; }
    }
    if (nis) {
      if (nisDipakai[nis]) { salah.push(no + ' (' + nama + '): NIS ' + nis + ' ganda di file'); return; }
      nisDipakai[nis] = true;
    }
    let r = (b.ID && byId[b.ID]) || (nis && byNis[nis]) || null;
    if (nis && byNis[nis] && r && byNis[nis] !== r) { salah.push(no + ' (' + nama + '): NIS ' + nis + ' sudah dipakai ' + byNis[nis].Nama); return; }
    if (r) {
      if (r.NIS === nis && r.Nama === nama && r.JK === jk && r.KelasID === kid && r.Status === status) return;
      r.NIS = nis; r.Nama = nama; r.JK = jk; r.KelasID = kid; r.Status = status;
      if (ubah.indexOf(r) < 0) ubah.push(r);
    } else {
      tambah.push({ ID: uid_(), NIS: nis, Nama: nama, JK: jk, KelasID: kid, Status: status, Dibuat: waktu, MusyrifID: '' });
    }
  });
  if (salah.length) throw galat_('Import dibatalkan, ' + salah.length + ' baris bermasalah: ' + salah.slice(0, 6).join('; ') + (salah.length > 6 ? '; …' : ''));
  tulisBanyak_('Santri', ubah, tambah);
  const st = state_(u);
  st.hasilImpor = { baru: tambah.length, ubah: ubah.length };
  return st;
}

/* ============================================================
 *  TAHAP 3 — DATA RAPOR
 * ============================================================ */

/**
 * d = { KelasID, TAID? }  (TAID kosong = tahun ajaran aktif)
 * Admin boleh semua kelas; Wali Kelas hanya kelasnya sendiri.
 */
function dataRapor_(d, u) {
  const kelas = cari_('Kelas', teks_(d.KelasID));
  if (!punya_(u, 'Admin') && kelas.WaliKelasID !== u.ID) {
    throw galat_('Rapor ' + kelas.Nama + ' hanya dapat dicetak oleh Admin atau wali kelasnya.');
  }
  const semuaTA = baca_('TahunAjaran');
  const ta = d.TAID ? semuaTA.filter(function (t) { return t.ID === d.TAID; })[0] : semuaTA.filter(function (t) { return t.Aktif === 'Ya'; })[0];
  if (!ta) throw galat_('Tahun ajaran tidak ditemukan.');
  const semuaTingkat = baca_('Tingkat'), semuaKelas = baca_('Kelas');
  const tingkat = semuaTingkat.filter(function (t) { return t.ID === kelas.TingkatID; })[0];
  const wali = baca_('Users').filter(function (x) { return x.ID === kelas.WaliKelasID; })[0];
  const mapel = baca_('Mapel')
    .filter(function (m) { return String(m.KelasIDs || '').split(',').indexOf(kelas.ID) >= 0; })
    .sort(function (a, b) { return Number(a.Urutan || 0) - Number(b.Urutan || 0); })
    .map(function (m) { return { ID: m.ID, Nama: m.Nama, Jenis: m.Jenis }; });

  // Anggota kelas: dari riwayat semester itu bila ada, selain itu susunan saat ini
  const riwayat = baca_('Riwayat_Kelas');
  const riwayatTA = riwayat.filter(function (r) { return r.TAID === ta.ID; });
  const semuaSantri = baca_('Santri');
  let santri;
  if (riwayatTA.length) {
    const anggota = {};
    riwayatTA.forEach(function (r) { if (r.KelasID === kelas.ID) anggota[r.SantriID] = true; });
    santri = semuaSantri.filter(function (s) { return anggota[s.ID]; });
  } else {
    santri = semuaSantri.filter(function (s) { return s.KelasID === kelas.ID && s.Status === 'Aktif'; });
  }
  santri.sort(function (a, b) { return a.Nama.localeCompare(b.Nama, 'id'); });
  const ids = {};
  santri.forEach(function (s) { ids[s.ID] = true; });

  const foto = {};
  if (d.foto !== false) {
    const potong = {};
    baca_('Foto').forEach(function (r) { if (ids[r.SantriID]) (potong[r.SantriID] = potong[r.SantriID] || []).push(r); });
    Object.keys(potong).forEach(function (id) {
      foto[id] = potong[id].sort(function (a, b) { return Number(a.Bagian) - Number(b.Bagian); }).map(function (r) { return r.Data; }).join('');
    });
  }

  // Nilai mapel, ujian, data wali (semester ini)
  const isi = {};
  santri.forEach(function (s) { isi[s.ID] = { nilai: {}, juz: {}, ujian: {}, wali: {} }; });
  baca_('Nilai_Mapel').forEach(function (r) { if (r.TAID === ta.ID && isi[r.SantriID] && r.Nilai !== '') isi[r.SantriID].nilai[r.MapelID] = r.Nilai; });
  baca_('Ujian_Tahfidz').forEach(function (r) { if (r.TAID === ta.ID && isi[r.SantriID]) isi[r.SantriID].ujian = { Lisan: r.Lisan || '', Tulis: r.Tulis || '' }; });
  const kolomWali = Object.keys(LEMBAR.wali.kolom);
  baca_('Data_Wali').forEach(function (r) {
    if (r.TAID !== ta.ID || !isi[r.SantriID]) return;
    const o = {};
    kolomWali.forEach(function (k) { o[k] = r[k] || ''; });
    isi[r.SantriID].wali = o;
  });

  // Tahfidz per juz: hanya juz yang diujikan pada semester rapor ini
  const urut = {};
  semuaTA.forEach(function (t) { urut[t.ID] = urutTA_(t); });
  const batas = urutTA_(ta);
  baca_('Nilai_Tahfidz').forEach(function (r) {
    if (!isi[r.SantriID] || r.TAID !== ta.ID) return;
    if (!ASPEK_TAHFIDZ.some(function (k) { return String(r[k] || '') !== ''; })) return;
    isi[r.SantriID].juz[r.Juz] = { Kelancaran: r.Kelancaran || '', Makhraj: r.Makhraj || '', Tajwid: r.Tajwid || '' };
  });

  // Grafik peningkatan hafalan: jalur jenjang dari slot kelas, jenjang disesuaikan riwayat santri
  const daftarJ = daftarJenjang_();
  const slotRapor = slotKelas_(ta, kelas.ID);
  const totalSantri = {};
  baca_('Hafalan_Total').forEach(function (r) {
    if (!isi[r.SantriID] || r.Total === '') return;
    (totalSantri[r.SantriID] = totalSantri[r.SantriID] || {})[r.JenjangID + '_' + r.Semester] = Number(r.Total);
  });
  const grafikSantri = function (s) {
    const t = totalSantri[s.ID] || {};
    const punya = {};
    Object.keys(t).forEach(function (k) { punya[k.slice(0, k.lastIndexOf('_'))] = true; });
    // Jenjang aktif: slot kelas; bila belum dipilih, jenjang terakhir yang punya isian
    let aktif = slotRapor.tersimpan ? slotRapor.JenjangID : '';
    if (!aktif) daftarJ.forEach(function (j) { if (punya[j.id]) aktif = j.id; });
    if (!aktif && daftarJ.length) aktif = daftarJ[0].id;
    let jalur = jalurJenjang_(aktif, daftarJ);
    // Ganti jenjang di jalur dengan jenjang seurutan yang benar-benar diisi untuk santri ini
    // Satu jenjang per urutan (mis. MA atau SMK): yang diisi untuk santri ini, bila tidak ada pakai yang pertama.
    const perUrutan = {}, urutanJalur = [];
    jalur.forEach(function (j) {
      if (!(j.urutan in perUrutan)) { urutanJalur.push(j.urutan); perUrutan[j.urutan] = j; }
      if (!punya[perUrutan[j.urutan].id] && punya[j.id]) perUrutan[j.urutan] = j;
    });
    jalur = urutanJalur.map(function (ur) {
      const j = perUrutan[ur];
      if (punya[j.id]) return j;
      return daftarJ.filter(function (x) { return x.urutan === ur && punya[x.id]; })[0] || j;
    });
    return {
      awal: s.HafalanAwal === '' || s.HafalanAwal == null ? null : Number(s.HafalanAwal),
      grup: jalur.map(function (j) {
        const titik = [];
        for (let n = 1; n <= j.semester; n++) titik.push(t[j.id + '_' + n] === undefined ? null : t[j.id + '_' + n]);
        return { id: j.id, nama: j.nama, nilai: titik };
      }),
      aktif: slotRapor.tersimpan ? { jenjang: slotRapor.JenjangID, semester: slotRapor.Semester } : null
    };
  };

  const ring = ringkasanSantri_(ta, kelas, santri);

  // Riwayat hafalan per semester untuk grafik
  const taUrut = semuaTA.filter(function (t) { return urutTA_(t) <= batas; }).sort(function (a, b) { return urutTA_(a) < urutTA_(b) ? -1 : 1; });
  const namaKelas = {};
  semuaKelas.forEach(function (k) {
    const t = semuaTingkat.filter(function (x) { return x.ID === k.TingkatID; })[0];
    namaKelas[k.ID] = { nama: k.Nama, tingkat: t ? t.Nama : '', target: k.Target || '' };
  });
  const kelasDi = {};
  riwayat.forEach(function (r) { if (ids[r.SantriID]) kelasDi[r.TAID + '|' + r.SantriID] = r.KelasID; });
  const adaTahfidz = {};
  baca_('Nilai_Tahfidz').forEach(function (r) { if (ids[r.SantriID]) adaTahfidz[r.TAID + '|' + r.SantriID] = true; });
  const targetTA = {};
  baca_('Target_Hafalan').forEach(function (r) { if (ids[r.SantriID] && r.Target !== '') targetTA[r.TAID + '|' + r.SantriID] = r.Target; });
  const riw = {};
  santri.forEach(function (s) { riw[s.ID] = []; });
  taUrut.forEach(function (t) {
    const tuntas = juzTuntas_(t, ids);
    santri.forEach(function (s) {
      const key = t.ID + '|' + s.ID;
      const kid = kelasDi[key] || (t.ID === ta.ID ? kelas.ID : (t.Aktif === 'Ya' ? s.KelasID : ''));
      if (!kid && !adaTahfidz[key]) return;
      const nk = namaKelas[kid] || { nama: '', tingkat: '', target: '' };
      riw[s.ID].push({
        ta: t.TahunAjaran, semester: t.Semester, kelas: nk.nama, tingkat: nk.tingkat,
        target: targetTA[key] !== undefined ? targetTA[key] : nk.target,
        jumlah: Object.keys(tuntas[s.ID] || {}).length
      });
    });
  });

  return bersih_({
    kelas: { ID: kelas.ID, Nama: kelas.Nama, Gender: kelas.Gender || '', Target: kelas.Target || '', Kampus: kelas.Kampus || '' },
    tingkat: { Nama: tingkat ? tingkat.Nama : '' },
    wali: wali ? wali.Nama : '',
    ta: { ID: ta.ID, TahunAjaran: ta.TahunAjaran, Semester: ta.Semester },
    mapel: mapel,
    jumlahSantri: santri.length,
    santri: santri.map(function (s, i) {
      const o = { absen: i + 1 };
      Object.keys(s).forEach(function (k) { if (['MusyrifID', 'Dibuat', 'NaikTA', '_row'].indexOf(k) < 0) o[k] = s[k]; });
      o.FotoData = foto[s.ID] || '';
      const r = ring[s.ID] || {};
      o.rata = r.rata === undefined ? null : r.rata;
      o.terisi = r.terisi || 0;
      o.peringkat = r.peringkat || '';
      o.hafalan = r.juz || 0;
      o.target = r.target || '';
      o.riwayat = riw[s.ID];
      o.grafik = grafikSantri(s);
      return Object.assign(o, isi[s.ID]);
    })
  });
}

/* ============================================================
 *  TAHAP 4 — IDENTITAS LENGKAP & PAS FOTO
 * ============================================================ */

/** Kolom identitas yang boleh diisi wali kelas, beserta jenis isiannya. */
const IDENTITAS_KOLOM = {
  TempatLahir: 'teks', TanggalLahir: 'tanggal', AnakKe: 'anak', Alamat: 'teks', AsalSekolah: 'teks', TanggalMasuk: 'tanggal',
  NamaAyah: 'teks', PekerjaanAyah: 'teks', NamaIbu: 'teks', PekerjaanIbu: 'teks', AlamatOrtu: 'teks', HPOrtu: 'hp',
  NamaWali: 'teks', PekerjaanWali: 'teks', AlamatWali: 'teks', HPWali: 'hp',
  DiterimaKelas: 'teks', HafalanAwal: 'juz'
};

/** Admin boleh semua santri; wali kelas hanya santri di kelasnya. */
function bolehSantri_(u, s) {
  if (punya_(u, 'Admin')) return true;
  const k = baca_('Kelas').filter(function (x) { return x.ID === s.KelasID; })[0];
  if (k && k.WaliKelasID === u.ID) return true;
  throw galat_('Data ' + s.Nama + ' hanya dapat diubah oleh Admin atau wali kelasnya.');
}

/** Merapikan tanggal: 2010-03-12, 12/03/2010, 12-03-2010, 12.03.2010 -> 2010-03-12 */
function rapikanTanggal_(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  let y, m, d, x;
  if ((x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/))) { d = +x[1]; m = +x[2]; y = +x[3]; }
  else throw 'format tanggal tidak dikenal (gunakan tgl/bln/tahun)';
  const t = new Date(y, m - 1, d);
  if (t.getFullYear() !== y || t.getMonth() !== m - 1 || t.getDate() !== d || y < 1900 || y > 2100) throw 'tanggal tidak valid';
  return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
}

function rapikanIdentitas_(k, v) {
  const tipe = IDENTITAS_KOLOM[k];
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  if (tipe === 'tanggal') return rapikanTanggal_(s);
  if (tipe === 'anak') {
    const n = Number(s);
    if (!(n >= 1 && n <= 30 && Math.floor(n) === n)) throw 'harus bilangan bulat 1–30';
    return String(n);
  }
  if (tipe === 'hp') {
    if (!/^[0-9+\-\s()]{6,20}$/.test(s)) throw 'nomor telepon tidak valid';
    return s;
  }
  if (tipe === 'juz') {
    const n = Number(s.replace(',', '.'));
    if (isNaN(n) || n < 0 || n > 30) throw 'harus angka 0–30';
    return String(Math.round(n * 100) / 100);
  }
  if (s.length > 300) throw 'maksimal 300 karakter';
  return s;
}

/** d = { ID, <kolom identitas>... }  Hanya kolom yang dikirim yang diubah. */
function simpanIdentitas_(d, u) {
  const r = cari_('Santri', d.ID);
  bolehSantri_(u, r);
  const salah = [];
  Object.keys(IDENTITAS_KOLOM).forEach(function (k) {
    if (!(k in d)) return;
    try { r[k] = rapikanIdentitas_(k, d[k]); } catch (p) { salah.push(k + ': ' + p); }
  });
  if (salah.length) throw galat_('Isian tidak valid — ' + salah.join('; '));
  ubah_('Santri', r);
  return state_(u);
}

/**
 * d = { baris: [{ ID, <kolom>... }] }  Sel kosong tidak menghapus data lama.
 */
function imporIdentitas_(d, u) {
  const rows = baca_('Santri');
  const byId = {};
  rows.forEach(function (r) { byId[r.ID] = r; });
  const salah = [], ubah = [];
  (Array.isArray(d.baris) ? d.baris : []).forEach(function (b) {
    const r = byId[b.ID];
    if (!r) return;
    try { bolehSantri_(u, r); } catch (e) { salah.push(r.Nama + ': bukan santri kelas Anda'); return; }
    let beda = false;
    Object.keys(IDENTITAS_KOLOM).forEach(function (k) {
      if (!(k in b) || String(b[k]).trim() === '') return;
      try {
        const v = rapikanIdentitas_(k, b[k]);
        if (r[k] !== v) { r[k] = v; beda = true; }
      } catch (p) { salah.push(r.Nama + ' – ' + k + ': ' + p); }
    });
    if (beda) ubah.push(r);
  });
  if (salah.length) throw galat_('Import dibatalkan, ' + salah.length + ' isian bermasalah: ' + salah.slice(0, 6).join('; ') + (salah.length > 6 ? '; …' : ''));
  tulisBanyak_('Santri', ubah, []);
  const st = state_(u);
  st.hasilImpor = { ubah: ubah.length };
  return st;
}

function ambilFoto_(santriID) {
  return baca_('Foto').filter(function (r) { return r.SantriID === santriID; })
    .sort(function (a, b) { return Number(a.Bagian) - Number(b.Bagian); })
    .map(function (r) { return r.Data; }).join('');
}

/** d = { ID, data } — data kosong berarti hapus foto. */
function simpanFoto_(d, u) {
  const r = cari_('Santri', d.ID);
  bolehSantri_(u, r);
  const data = String(d.data || '');
  if (data) {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(data)) throw galat_('Format foto tidak dikenali.');
    if (data.length > 200000) throw galat_('Ukuran foto terlalu besar.');
  }
  hapusBanyak_('Foto', baca_('Foto').filter(function (x) { return x.SantriID === r.ID; }));
  const baru = [];
  for (let i = 0; i * POTONG_ASET < data.length; i++) baru.push({ SantriID: r.ID, Bagian: i, Data: data.substr(i * POTONG_ASET, POTONG_ASET) });
  tulisBanyak_('Foto', [], baru);
  const s2 = cari_('Santri', r.ID);
  s2.Foto = data ? 'Ya' : '';
  ubah_('Santri', s2);
  return state_(u);
}

/* ============================================================
 *  TAHAP 4 — SEMESTER: KUNCI, SALIN CAPAIAN, RIWAYAT KELAS
 * ============================================================ */

/** Merekam susunan kelas santri aktif untuk satu semester (hanya bila belum pernah direkam). */
function rekamKelas_(taID, paksa) {
  const ada = baca_('Riwayat_Kelas').filter(function (r) { return r.TAID === taID; });
  if (ada.length && !paksa) return;
  if (ada.length) hapusBanyak_('Riwayat_Kelas', ada);
  const baru = baca_('Santri').filter(function (s) { return s.Status === 'Aktif' && s.KelasID; })
    .map(function (s) { return { ID: uid_(), TAID: taID, SantriID: s.ID, KelasID: s.KelasID }; });
  tulisBanyak_('Riwayat_Kelas', [], baru);
}

/** d = { ID, kunci: true|false } */
function kunciTA_(d, u) {
  const r = cari_('TahunAjaran', d.ID);
  r.Terkunci = d.kunci ? 'Ya' : 'Tidak';
  ubah_('TahunAjaran', r);
  if (d.kunci && r.Aktif === 'Ya') rekamKelas_(r.ID);
  return state_(u);
}

/** d = { dariTAID } — capaian disalin ke semester aktif, hanya untuk mapel/kelas yang masih kosong. */
function salinCapaian_(d, u) {
  const ta = taAktif_();
  if (ta.Terkunci === 'Ya') throw galat_('Semester aktif sudah dikunci.');
  if (d.dariTAID === ta.ID) throw galat_('Pilih semester sumber yang berbeda dari semester aktif.');
  cari_('TahunAjaran', d.dariTAID);
  const semua = baca_('Capaian');
  const sudah = {};
  semua.forEach(function (r) { if (r.TAID === ta.ID && r.Capaian) sudah[r.KelasID + '|' + r.MapelID] = true; });
  const berlaku = {};
  baca_('Mapel').forEach(function (m) { String(m.KelasIDs || '').split(',').forEach(function (k) { if (k) berlaku[k + '|' + m.ID] = true; }); });
  const waktu = sekarang_();
  const baru = semua.filter(function (r) {
    const k = r.KelasID + '|' + r.MapelID;
    return r.TAID === d.dariTAID && r.Capaian && !sudah[k] && berlaku[k];
  }).map(function (r) { return { ID: uid_(), TAID: ta.ID, KelasID: r.KelasID, MapelID: r.MapelID, Capaian: r.Capaian, Diubah: waktu, Oleh: u.Nama }; });
  // Baris kosong lama untuk pasangan yang sama dibuang agar tidak dobel
  const kosongLama = semua.filter(function (r) {
    return r.TAID === ta.ID && !r.Capaian && baru.some(function (b) { return b.KelasID === r.KelasID && b.MapelID === r.MapelID; });
  });
  hapusBanyak_('Capaian', kosongLama);
  tulisBanyak_('Capaian', [], baru);
  const st = state_(u);
  st.hasilSalin = baru.length;
  return st;
}

/* ============================================================
 *  TAHAP 4 — KENAIKAN KELAS & KELULUSAN
 * ============================================================ */

/**
 * d = { asal: KelasID, tujuan: KelasID | 'ALUMNI', santri: [SantriID] }
 * Santri yang tidak dikirim tetap di kelas asal (tinggal kelas).
 * Susunan kelas semester aktif direkam lebih dulu agar rapor lama tetap benar.
 */
/** Keputusan wali kelas (semester aktif) untuk santri satu kelas: { SantriID: teks } — bahan centang kenaikan. */
function keputusanKelas_(d, u) {
  const ta = taAktif_();
  const kelas = cari_('Kelas', teks_(d.KelasID));
  const ids = {};
  baca_('Santri').forEach(function (s) { if (s.KelasID === kelas.ID) ids[s.ID] = true; });
  const hasil = {};
  baca_('Data_Wali').forEach(function (r) { if (r.TAID === ta.ID && ids[r.SantriID] && r.Keputusan) hasil[r.SantriID] = r.Keputusan; });
  return { KelasID: kelas.ID, keputusan: hasil };
}

function kenaikan_(d, u) {
  const ta = taAktif_();
  const asal = cari_('Kelas', teks_(d.asal));
  const lulus = d.tujuan === 'ALUMNI';
  let tujuan = null;
  if (!lulus) {
    tujuan = cari_('Kelas', teks_(d.tujuan));
    if (tujuan.ID === asal.ID) throw galat_('Kelas tujuan harus berbeda dengan kelas asal.');
  }
  const ids = Array.isArray(d.santri) ? d.santri : [];
  if (!ids.length) throw galat_('Pilih santri yang naik/lulus.');
  if (tujuan && tujuan.Gender) {
    const salahG = baca_('Santri').filter(function (s) { return ids.indexOf(s.ID) >= 0 && s.KelasID === asal.ID && s.JK !== tujuan.Gender; });
    if (salahG.length) throw galat_(tujuan.Nama + ' khusus ' + (tujuan.Gender === 'L' ? 'putra' : 'putri') + '; ' + salahG.length + ' santri yang dipilih tidak sesuai.');
  }
  rekamKelas_(ta.ID);
  const ubah = [];
  baca_('Santri').forEach(function (s) {
    if (ids.indexOf(s.ID) < 0) return;
    if (s.KelasID !== asal.ID || s.Status !== 'Aktif') return;
    if (lulus) { s.Status = 'Alumni'; s.TahunLulus = ta.TahunAjaran; s.KelasID = ''; s.MusyrifID = ''; }
    else s.KelasID = tujuan.ID;
    s.NaikTA = ta.ID;
    ubah.push(s);
  });
  if (!ubah.length) throw galat_('Tidak ada santri yang dipindahkan. Muat ulang halaman.');
  tulisBanyak_('Santri', ubah, []);
  const st = state_(u);
  st.hasilKenaikan = { jumlah: ubah.length, tujuan: lulus ? 'Alumni' : tujuan.Nama };
  return st;
}

/* ============================================================
 *  ASET GAMBAR (logo) — disimpan sebagai data URL yang dipotong-potong
 *  karena satu sel Spreadsheet maksimal 50.000 karakter.
 * ============================================================ */

const POTONG_ASET = 40000;

function simpanAset_(kunci, data) {
  data = String(data || '');
  if (data) {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(data)) throw galat_('Format gambar tidak dikenali. Gunakan PNG atau JPG.');
    if (data.length > 400000) throw galat_('Ukuran gambar terlalu besar.');
  }
  hapusBanyak_('Aset', baca_('Aset').filter(function (r) { return r.Kunci === kunci; }));
  const baru = [];
  for (let i = 0; i * POTONG_ASET < data.length; i++) {
    baru.push({ Kunci: kunci, Bagian: i, Data: data.substr(i * POTONG_ASET, POTONG_ASET) });
  }
  tulisBanyak_('Aset', [], baru);
}

function ambilAset_(kunci) {
  return baca_('Aset').filter(function (r) { return r.Kunci === kunci; })
    .sort(function (a, b) { return Number(a.Bagian) - Number(b.Bagian); })
    .map(function (r) { return r.Data; }).join('');
}

/* ============================================================
 *  TULIS BANYAK BARIS SEKALIGUS (hemat panggilan ke Spreadsheet)
 * ============================================================ */

/** ubahList: objek hasil baca_ (punya _row). tambahList: objek baru. */
function tulisBanyak_(nama, ubahList, tambahList) {
  if (!ubahList.length && !tambahList.length) return;
  const sh = sheet_(nama);
  const head = kepala_(sh);
  const keBaris = function (o) { return head.map(function (h) { return o[h] == null ? '' : String(o[h]); }); };
  if (ubahList.length) {
    const urut = ubahList.slice().sort(function (a, b) { return a._row - b._row; });
    let grup = [urut[0]];
    const tulis = function (g) {
      sh.getRange(g[0]._row, 1, g.length, head.length).setNumberFormat('@').setValues(g.map(keBaris));
    };
    for (let i = 1; i < urut.length; i++) {
      if (urut[i]._row === grup[grup.length - 1]._row + 1) grup.push(urut[i]);
      else { tulis(grup); grup = [urut[i]]; }
    }
    tulis(grup);
  }
  if (tambahList.length) {
    const r = sh.getLastRow() + 1;
    sh.getRange(r, 1, tambahList.length, head.length).setNumberFormat('@').setValues(tambahList.map(keBaris));
  }
  bersihkanCache_(nama);
}

/** Hapus beberapa baris (dari bawah ke atas agar nomor baris tidak bergeser). */
function hapusBanyak_(nama, list) {
  if (!list.length) return;
  const sh = sheet_(nama);
  list.map(function (r) { return r._row; }).sort(function (a, b) { return b - a; })
    .forEach(function (row) { sh.deleteRow(row); });
  bersihkanCache_(nama);
}

/* ============================================================
 *  KHUSUS PP AL-I'TISHAM: KELAS PUTRA/PUTRI, SUSUNAN & MAPEL BAWAAN
 * ============================================================ */

/** Kelas khusus putra (L) / putri (P). Mengembalikan pesan bila tidak cocok, atau ''. */
function cekGenderKelas_(kelas, jk) {
  if (!kelas || !kelas.Gender || !jk || kelas.Gender === jk) return '';
  return 'kelas ' + kelas.Nama + ' khusus ' + (kelas.Gender === 'L' ? 'putra' : 'putri') + '.';
}

function normalKelas_(t) { return String(t || '').toLowerCase().replace(/[·\-–]/g, ' ').replace(/\s+/g, ' ').trim(); }

/**
 * Peta nama kelas -> ID untuk import. Bisa ditulis lengkap "MA X - A" / "MA · X - A",
 * atau singkat "X - A" bila nama itu hanya ada di satu marhalah ('?' bila ganda).
 */
function petaKelas_() {
  const tingkat = {};
  baca_('Tingkat').forEach(function (t) { tingkat[t.ID] = t.Nama; });
  const peta = {};
  baca_('Kelas').forEach(function (k) {
    peta[normalKelas_((tingkat[k.TingkatID] || '') + ' ' + k.Nama)] = k.ID;
    const pendek = normalKelas_(k.Nama);
    peta[pendek] = peta.hasOwnProperty(pendek) && peta[pendek] !== k.ID ? '?' : k.ID;
  });
  return peta;
}

/** Susunan marhalah & kelas bawaan PP Al-I'tisham (hanya bila masih kosong). */
function isiStrukturContoh_(d, u) {
  if (baca_('Tingkat').length || baca_('Kelas').length) throw galat_('Susunan bawaan hanya bisa dibuat bila marhalah dan kelas masih kosong.');
  // Susunan nyata PP Al-I'tisham 2026/2027: putra A/B, putri C/D
  const L = function (n) { return [n, 'L']; }, P = function (n) { return [n, 'P']; };
  const susunan = [
    ['MTs', [L('VII - A'), L('VII - B'), P('VII - C'), P('VII - D'), L('VIII - A'), L('VIII - B'), P('VIII - C'), P('VIII - D'), L('IX - A'), L('IX - B'), P('IX - C'), P('IX - D')]],
    ['MA', [L('X - A'), P('X - C'), L('XI - A'), P('XI - C'), L('XII - A'), P('XII - C')]],
    ['SMK', [P('X - C'), P('XI - C'), P('XII - C')]],
    ['Pendalaman', [L('Pendalaman - A'), P('Pendalaman - C')]],
    ['Pengabdian', [L('Pengabdian - A'), P('Pengabdian - C')]]
  ];
  const tingkat = [], kelas = [];
  susunan.forEach(function (x, i) {
    const tid = uid_();
    tingkat.push({ ID: tid, Nama: x[0], NamaArab: '', Urutan: i + 1 });
    x[1].forEach(function (k, n) {
      kelas.push({ ID: uid_(), TingkatID: tid, Nama: k[0], NamaArab: '', WaliKelasID: '', Urutan: n + 1, Gender: k[1] });
    });
  });
  tulisBanyak_('Tingkat', [], tingkat);
  tulisBanyak_('Kelas', [], kelas);
  return state_(u);
}

/** 16 mapel dari rapor Excel PP Al-I'tisham, berkelompok (hanya bila daftar mapel masih kosong). */
function isiMapelContoh_(d, u) {
  if (baca_('Mapel').length) throw galat_('Daftar mapel contoh hanya bisa diisi bila mapel masih kosong.');
  const daftar = [
    ["Ilmu Al-Qur'an dan Hadis", ['Tafsir', 'Tajwid', 'Hadis', "Ilmu Al-Qur'an", 'Ilmu Hadis']],
    ['Ilmu Diniyah', ['Aqidah', 'Manhaj', 'Akhlak', 'Fikih', 'Ushul Fikih', 'Tarikh', 'Doa-Doa']],
    ['Ilmu Bahasa', ['Bahasa Arab', 'Nahwu', 'Shorof', "Imla' / Khot"]]
  ];
  const semuaKelas = d.semuaKelas ? baca_('Kelas').map(function (k) { return k.ID; }).join(',') : '';
  const baru = [];
  daftar.forEach(function (g) {
    g[1].forEach(function (n) {
      baru.push({ ID: uid_(), Nama: n, NamaArab: '', Jenis: g[0], Kitab: '', KelasIDs: semuaKelas, Urutan: baru.length + 1 });
    });
  });
  tulisBanyak_('Mapel', [], baru);
  return state_(u);
}

/* ============================================================
 *  PEMBANTU
 * ============================================================ */

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function sheet_(nama) {
  const sh = ss_().getSheetByName(nama);
  if (!sh) throw galat_('Sheet "' + nama + '" tidak ditemukan. Jalankan menu E-Rapor > Siapkan sheet.');
  return sh;
}

function kepala_(sh) {
  const n = sh.getName();
  if (!MEMO_KEPALA[n]) {
    MEMO_KEPALA[n] = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  }
  return MEMO_KEPALA[n].slice();
}

/**
 * Membaca sheet menjadi daftar objek {_row, Kolom: nilai}.
 * Urutan pencarian: memori eksekusi -> cache server -> Spreadsheet.
 * Selalu mengembalikan salinan baru, jadi aman diubah oleh pemanggil.
 */
function baca_(nama) {
  let teks = MEMO[nama];
  if (teks === undefined) {
    teks = cacheAmbil_('sh_' + nama);
    if (teks === null) {
      teks = JSON.stringify(bacaSheet_(nama));
      cacheSimpan_('sh_' + nama, teks);
    }
    MEMO[nama] = teks;
  }
  return JSON.parse(teks);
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

function tambah_(nama, obj) {
  const sh = sheet_(nama);
  const head = kepala_(sh);
  const row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, head.length).setNumberFormat('@')
    .setValues([head.map(function (h) { return obj[h] == null ? '' : String(obj[h]); })]);
  obj._row = row;
  bersihkanCache_(nama);
  return obj;
}

function ubah_(nama, obj) {
  const sh = sheet_(nama);
  const head = kepala_(sh);
  sh.getRange(obj._row, 1, 1, head.length).setNumberFormat('@')
    .setValues([head.map(function (h) { return obj[h] == null ? '' : String(obj[h]); })]);
  bersihkanCache_(nama);
}

function hapus_(nama, row) {
  sheet_(nama).deleteRow(row);
  bersihkanCache_(nama);
}

/* ---------- Cache server (dipotong-potong agar muat batas 100 KB) ---------- */

function bersihkanCache_(nama) {
  delete MEMO[nama];
  delete MEMO_KEPALA[nama];
  cacheHapus_('sh_' + nama);
}

function cacheSimpan_(kunci, teks) {
  const n = Math.max(1, Math.ceil(teks.length / POTONG));
  if (n > 200) return; // terlalu besar, baca langsung dari sheet saja
  const isi = {};
  for (let i = 0; i < n; i++) isi[kunci + '_' + i] = teks.substr(i * POTONG, POTONG);
  isi[kunci] = String(n);
  try { CacheService.getScriptCache().putAll(isi, CACHE_DETIK); } catch (e) { /* cache penuh: abaikan */ }
}

function cacheAmbil_(kunci) {
  const c = CacheService.getScriptCache();
  const n = Number(c.get(kunci) || 0);
  if (!n) return null;
  const kunciPotong = [];
  for (let i = 0; i < n; i++) kunciPotong.push(kunci + '_' + i);
  const m = c.getAll(kunciPotong);
  let teks = '';
  for (let i = 0; i < n; i++) {
    const v = m[kunciPotong[i]];
    if (v === undefined || v === null) return null;
    teks += v;
  }
  return teks;
}

function cacheHapus_(kunci) {
  const c = CacheService.getScriptCache();
  const n = Number(c.get(kunci) || 0);
  const daftar = [kunci];
  for (let i = 0; i < n; i++) daftar.push(kunci + '_' + i);
  c.removeAll(daftar);
}

function cari_(nama, id, rows) {
  const r = (rows || baca_(nama)).filter(function (x) { return x.ID === id; })[0];
  if (!r) throw galat_('Data tidak ditemukan. Muat ulang halaman.');
  return r;
}

function maxUrut_(rows) {
  return rows.reduce(function (m, r) { return Math.max(m, Number(r.Urutan) || 0); }, 0);
}

/** Tukar urutan dengan tetangga (naik/turun), di dalam grup bila ada. */
function geser_(nama, id, arah, kolomGrup) {
  let rows = baca_(nama);
  const t = cari_(nama, id, rows);
  if (kolomGrup) rows = rows.filter(function (r) { return r[kolomGrup] === t[kolomGrup]; });
  rows.sort(function (a, b) { return Number(a.Urutan || 0) - Number(b.Urutan || 0); });
  const i = rows.indexOf(t);
  const j = arah === 'naik' ? i - 1 : i + 1;
  if (j < 0 || j >= rows.length) return;
  const tmp = rows[i]; rows[i] = rows[j]; rows[j] = tmp;
  rows.forEach(function (r, k) {
    if (Number(r.Urutan) !== k + 1) { r.Urutan = k + 1; ubah_(nama, r); }
  });
}

function configObj_() {
  const o = {};
  CONFIG_DEFAULT.forEach(function (r) { o[r[0]] = r[1]; });
  baca_('Config').forEach(function (r) { o[r.Kunci] = r.Nilai; });
  try { o.predikat = JSON.parse(o.predikat); } catch (e) { o.predikat = PREDIKAT_DEFAULT; }
  if (!Array.isArray(o.predikat) || !o.predikat.length) o.predikat = PREDIKAT_DEFAULT;
  try { o.predikatAkhlak = JSON.parse(o.predikatAkhlak); } catch (e) { o.predikatAkhlak = PREDIKAT_AKHLAK_DEFAULT; }
  if (!Array.isArray(o.predikatAkhlak) || !o.predikatAkhlak.length) o.predikatAkhlak = PREDIKAT_AKHLAK_DEFAULT;
  try { o.kampus = JSON.parse(o.kampus); } catch (e) { o.kampus = []; }
  if (!Array.isArray(o.kampus)) o.kampus = [];
  try { o.jenjang = JSON.parse(o.jenjang); } catch (e) { o.jenjang = JENJANG_DEFAULT; }
  if (!Array.isArray(o.jenjang) || !o.jenjang.length) o.jenjang = JENJANG_DEFAULT;
  ['tahfidzUjian', 'tahfidzUjianP'].forEach(function (k) { if (['keduanya', 'lisan', 'tulis', 'tidak'].indexOf(o[k]) < 0) o[k] = 'keduanya'; });
  ['tahfidzTarget', 'tahfidzTargetP'].forEach(function (k) { if (o[k] !== 'Tidak') o[k] = 'Ya'; });
  return o;
}

/** Daftar jenjang tersimpan (terurut menurut urutan). */
function daftarJenjang_() {
  return configObj_().jenjang.slice().sort(function (a, b) { return a.urutan - b.urutan; });
}

/** Memeriksa daftar jenjang dari Pengaturan. ID jenjang lama dipertahankan agar riwayat tidak hilang. */
function cekJenjang_(list) {
  if (!Array.isArray(list) || !list.length) throw galat_('Daftar jenjang tidak boleh kosong.');
  const lama = {};
  configObj_().jenjang.forEach(function (j) { lama[j.id] = true; });
  const pakaiId = {}, pakaiNama = {};
  const hasil = list.map(function (j, i) {
    const nama = String(j.nama || '').trim();
    if (!nama) throw galat_('Nama jenjang baris ' + (i + 1) + ' masih kosong.');
    if (nama.length > 60) throw galat_('Nama jenjang maksimal 60 karakter.');
    if (pakaiNama[nama.toLowerCase()]) throw galat_('Nama jenjang "' + nama + '" ganda.');
    pakaiNama[nama.toLowerCase()] = true;
    const ur = Number(j.urutan), sm = Number(j.semester);
    if (!(ur >= 1 && ur <= 9 && Math.floor(ur) === ur)) throw galat_('Urutan jenjang ' + nama + ' harus 1–9.');
    if (!(sm >= 1 && sm <= 12 && Math.floor(sm) === sm)) throw galat_('Jumlah semester ' + nama + ' harus 1–12.');
    let id = String(j.id || '').trim();
    if (!id || pakaiId[id]) id = 'j' + Utilities.getUuid().slice(0, 8);
    pakaiId[id] = true;
    return { id: id, nama: nama, urutan: ur, semester: sm, lanjut: j.lanjut === true || j.lanjut === 'Ya' || j.lanjut === 'true' };
  });
  if (!hasil.some(function (j) { return j.urutan === 1; })) throw galat_('Harus ada jenjang dengan urutan 1.');
  // Riwayat yang sudah memakai jenjang yang dihapus tetap aman, tetapi beri tahu.
  const terpakai = {};
  baca_('Hafalan_Total').forEach(function (r) { terpakai[r.JenjangID] = true; });
  Object.keys(lama).forEach(function (id) {
    if (!pakaiId[id] && terpakai[id]) throw galat_('Jenjang yang dihapus sudah dipakai di riwayat hafalan. Ganti namanya saja, jangan dihapus.');
  });
  return hasil;
}

function sesi_(token) {
  if (!token) throw galat_('Sesi berakhir, silakan login kembali.', 'SESI');
  const cache = CacheService.getScriptCache();
  const v = cache.get('tok_' + token);
  if (!v) throw galat_('Sesi berakhir, silakan login kembali.', 'SESI');
  const id = JSON.parse(v).id;
  const u = baca_('Users').filter(function (x) { return x.ID === id; })[0];
  if (!u || u.Aktif !== 'Ya') throw galat_('Akun tidak aktif.', 'SESI');
  cache.put('tok_' + token, v, LAMA_SESI);
  return u;
}

function daftarPeran_(s) {
  return String(s || '').split(',').map(function (p) { return p.trim(); })
    .filter(function (p) { return PERAN.indexOf(p) >= 0; });
}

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

function uid_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 10); }

function sekarang_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); }

function teks_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  return v === null || v === undefined ? '' : String(v).trim();
}

function wajib_(v, label) {
  const s = teks_(v);
  if (!s) throw galat_(label + ' wajib diisi.');
  return s;
}

function galat_(pesan, kode) {
  const e = new Error(pesan);
  e.kode = kode || '';
  return e;
}

/** Buang kolom internal (_row) & pastikan aman dikirim ke browser. */
function bersih_(obj) {
  return JSON.parse(JSON.stringify(obj, function (k, v) { return k === '_row' ? undefined : v; }));
}
