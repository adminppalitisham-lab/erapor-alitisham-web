/**
 * Menjalankan satu fungsi Code.gs: muat data → jalankan di emulator → simpan perubahan.
 */
'use strict';
const gas = require('./gas');
const db = require('./db');

/** Aksi yang perlu seluruh riwayat Pengajuan / Program (jarang dipakai). */
const AKSI_SEMUA = ['imporLama', 'riwayatImpor', 'hapusImpor', 'hapusPengajuan', 'hapusData'];

/** Menentukan data mana yang dimuat untuk satu panggilan (agar tetap cepat walau data bertahun-tahun). */
function opsiMuat(fn, args) {
  const o = {};
  if (fn === 'login' || fn === 'infoAwal' || fn === 'daftarWali') o.siapkan = true;
  if (fn === 'api') {
    const aksi = String(args[1] || ''), d = args[2] || {};
    if (AKSI_SEMUA.indexOf(aksi) >= 0) o.semua = true;
    if (aksi === 'lihatLog') o.log = true;
    if (typeof d.PeriodeID === 'string' && d.PeriodeID) o.periode = [d.PeriodeID];
    if (typeof d.Tahun === 'string' && d.Tahun) o.tahun = [d.Tahun];
    if (aksi === 'detailPengajuan' || aksi === 'dataSK' || aksi === 'prosesPengajuan') o.semua = true;
  }
  if (fn === 'verifikasiSK') o.semua = true;
  return o;
}

/** opsi.siapkan: penanda (hanya di memori) bahwa isi bawaan boleh disiapkan pada permintaan ini. */
async function jalankan(fn, args, opsi) {
  opsi = opsi || opsiMuat(fn, args);
  const snap = await db.muat({ periode: opsi.periode, tahun: opsi.tahun, semua: !!opsi.semua, log: !!opsi.log });
  if (opsi.siapkan) snap.kv = Object.assign({}, snap.kv, { muat_semua: '1' });
  const h = gas.jalankan(snap, fn, args);
  if (h.perubahan && h.perubahan.ada) await db.simpan(h.perubahan);
  if (h.galat !== undefined) throw new Error(h.galat);
  return h.nilai;
}

module.exports = { jalankan, opsiMuat };
