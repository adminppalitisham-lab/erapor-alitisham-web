/**
 * Unggah, lihat, dan hapus berkas (Supabase Storage, bucket privat "berkas").
 * POST /api/berkas
 *   { fn: "unggah", token, meta: {Pemilik, PemilikID, Jenis, Nama, Mime, Ukuran}, data: "<base64>" }
 *   { fn: "lihat",  token, id }  → { url } tautan sementara (5 menit)
 *   { fn: "hapus",  token, id }
 * Izin diperiksa oleh Code.gs (cekUnggah_, izinBerkas_).
 */
'use strict';
const db = require('../lib/db');
const { jalankan } = require('../lib/jalan');

const TANDA = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/webp': [0x52, 0x49, 0x46, 0x46],
  'application/pdf': [0x25, 0x50, 0x44, 0x46]
};

function cocokTanda(buf, mime) {
  const t = TANDA[mime];
  return !!t && t.every(function (b, i) { return buf[i] === b; });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ ok: false, pesan: 'Gunakan POST.' }); return; }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  try {
    const token = String(body.token || '');
    if (body.fn === 'unggah') {
      const meta = body.meta || {};
      const buf = Buffer.from(String(body.data || ''), 'base64');
      meta.Ukuran = buf.length;
      if (!cocokTanda(buf, meta.Mime)) throw new Error('Isi berkas tidak sesuai jenisnya. Gunakan foto JPG/PNG atau PDF asli.');
      const izin = await jalankan('cekUnggah_', [token, meta], {});
      await db.unggahObjek(izin.path, buf, meta.Mime);
      let hasil;
      try {
        hasil = await jalankan('catatBerkas_', [token, meta, { id: izin.id, path: izin.path }], {});
      } catch (e) {
        await db.hapusObjek([izin.path]).catch(function () {});
        throw e;
      }
      res.status(200).json({ ok: true, hasil: hasil });
    } else if (body.fn === 'lihat') {
      const b = await jalankan('izinBerkas_', [token, String(body.id || ''), 'baca'], {});
      const url = await db.urlBertanda(b.path, 300);
      res.status(200).json({ ok: true, hasil: { url: url, nama: b.nama, mime: b.mime } });
    } else if (body.fn === 'hapus') {
      const b = await jalankan('izinBerkas_', [token, String(body.id || ''), 'hapus'], {});
      await db.hapusObjek([b.path]).catch(function (e) { console.error('[berkas] hapus objek', e.message); });
      res.status(200).json({ ok: true, hasil: true });
    } else {
      res.status(400).json({ ok: false, pesan: 'Fungsi tidak dikenal.' });
    }
  } catch (e) {
    console.error('[berkas]', body.fn, e && e.stack || e);
    res.status(200).json({ ok: false, pesan: (e && e.message) || 'Terjadi kesalahan server.' });
  }
};

module.exports.config = { api: { bodyParser: { sizeLimit: '4.5mb' } } };
