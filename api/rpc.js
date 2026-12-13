/**
 * Satu pintu API: menggantikan google.script.run.
 * Permintaan: POST /api/rpc  { fn: "api" | "login" | "infoAwal" | "logout" | "migrasi", args: [...] }
 * Jawaban   : { ok: true, hasil } atau { ok: false, pesan }
 */
'use strict';
const gas = require('../lib/gas');
const db = require('../lib/db');

const BOLEH = ['api', 'login', 'infoAwal', 'logout'];
// Aksi yang pasti membaca foto santri: Foto langsung dimuat agar tidak perlu ulang
const AKSI_FOTO = ['ambilFoto', 'simpanFoto', 'dataRapor', 'hapusSantri'];

async function jalankanFungsi(fn, args) {
  let foto = fn === 'api' && AKSI_FOTO.indexOf(args[1]) >= 0;
  let snap = await db.muat(foto);
  let h = gas.jalankan(snap, fn, args);
  if (h.perluFoto && !foto) {
    snap = await db.muat(true);
    h = gas.jalankan(snap, fn, args);
  }
  if (h.perubahan && h.perubahan.ada) await db.simpan(h.perubahan);
  if (h.galat !== undefined) throw new Error(h.galat);
  return h.nilai;
}

/** Impor satu potongan sheet dari halaman migrasi (khusus Admin). */
async function migrasi(token, p) {
  const snap = await db.muat(false);
  const cek = gas.jalankan(snap, 'cekAdminMigrasi_', [token]);
  if (cek.galat !== undefined) throw new Error(cek.galat);
  if (!p || typeof p.sheet !== 'string' || !/^[A-Za-z0-9_ ]{1,60}$/.test(p.sheet)) throw new Error('Nama sheet tidak valid.');
  if (!Array.isArray(p.kolom) || !Array.isArray(p.baris)) throw new Error('Data sheet tidak valid.');
  const n = await db.impor({ sheet: p.sheet, kolom: p.kolom.map(String), baris: p.baris, mulai: !!p.mulai });
  return { sheet: p.sheet, baris: n };
}

/** Cadangan: tanpa sheet = daftar sheet & jumlah baris; dengan sheet = isi per halaman (khusus Admin). */
async function cadangan(token, p) {
  const snap = await db.muat(false);
  const cek = gas.jalankan(snap, 'cekAdminMigrasi_', [token]);
  if (cek.galat !== undefined) throw new Error(cek.galat);
  p = p || {};
  if (!p.sheet) return await db.cadanganInfo();
  return await db.cadangan(String(p.sheet), Number(p.mulai) || 0, Math.min(Number(p.batas) || 1000, 5000));
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ ok: false, pesan: 'Gunakan POST.' }); return; }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const fn = String(body.fn || '');
  const args = Array.isArray(body.args) ? body.args : [];
  try {
    let hasil;
    if (fn === 'migrasi') hasil = await migrasi(args[0], args[1]);
    else if (fn === 'cadangan') hasil = await cadangan(args[0], args[1]);
    else if (BOLEH.indexOf(fn) >= 0) hasil = await jalankanFungsi(fn, args);
    else { res.status(400).json({ ok: false, pesan: 'Fungsi tidak dikenal.' }); return; }
    res.status(200).json({ ok: true, hasil: hasil });
  } catch (e) {
    console.error('[rpc]', fn, e && e.stack || e);
    res.status(200).json({ ok: false, pesan: (e && e.message) || 'Terjadi kesalahan server.' });
  }
};

