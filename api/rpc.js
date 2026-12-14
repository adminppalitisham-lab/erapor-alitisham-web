/**
 * Satu pintu API: menggantikan google.script.run.
 * POST /api/rpc  { fn, args }  →  { ok: true, hasil } atau { ok: false, pesan }
 */
'use strict';
const gas = require('../lib/gas');
const db = require('../lib/db');
const { jalankan } = require('../lib/jalan');

const BOLEH = ['api', 'login', 'infoAwal', 'logout', 'daftarWali', 'verifikasiSK'];

async function cekAdmin(token) {
  const snap = await db.muat({});
  const cek = gas.jalankan(snap, 'cekAdminMigrasi_', [token]);
  if (cek.galat !== undefined) throw new Error(cek.galat);
}

/** Pulihkan satu potongan sheet dari file cadangan (khusus Admin). */
async function migrasi(token, p) {
  await cekAdmin(token);
  if (!p || typeof p.sheet !== 'string' || !/^[A-Za-z0-9_ ]{1,60}$/.test(p.sheet)) throw new Error('Nama sheet tidak valid.');
  if (!Array.isArray(p.kolom) || !Array.isArray(p.baris)) throw new Error('Data sheet tidak valid.');
  const n = await db.impor({ sheet: p.sheet, kolom: p.kolom.map(String), baris: p.baris, mulai: !!p.mulai });
  return { sheet: p.sheet, baris: n };
}

/** Cadangan: tanpa sheet = daftar sheet & jumlah baris; dengan sheet = isi per halaman (khusus Admin). */
async function cadangan(token, p) {
  await cekAdmin(token);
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
    else if (BOLEH.indexOf(fn) >= 0) hasil = await jalankan(fn, args);
    else { res.status(400).json({ ok: false, pesan: 'Fungsi tidak dikenal.' }); return; }
    res.status(200).json({ ok: true, hasil: hasil });
  } catch (e) {
    console.error('[rpc]', fn, e && e.stack || e);
    res.status(200).json({ ok: false, pesan: (e && e.message) || 'Terjadi kesalahan server.' });
  }
};
