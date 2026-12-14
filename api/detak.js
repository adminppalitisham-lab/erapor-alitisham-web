/**
 * Detak harian (Vercel Cron): menjaga project Supabase gratis tidak dijeda,
 * sekaligus menghapus berkas yang sudah melewati masa simpan (2 tahun).
 */
'use strict';
const db = require('../lib/db');
const { jalankan } = require('../lib/jalan');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const rahasia = process.env.CRON_SECRET;
  if (rahasia && req.headers.authorization !== 'Bearer ' + rahasia) { res.status(401).json({ ok: false }); return; }
  try {
    const h = await db.detak();
    let dihapus = 0;
    try {
      const daftar = await jalankan('berkasKedaluwarsa_', [], {});
      if (daftar && daftar.length) {
        await db.hapusObjek(daftar.map(function (b) { return b.path; }));
        dihapus = await jalankan('hapusCatatanBerkas_', [daftar.map(function (b) { return b.id; })], {});
      } else {
        await jalankan('hapusCatatanBerkas_', [[]], {});
      }
    } catch (e) { console.error('[detak] bersih berkas', e.message); }
    res.status(200).json({ ok: true, waktu: h && h.waktu, berkasDihapus: dihapus });
  } catch (e) {
    res.status(500).json({ ok: false, pesan: e.message });
  }
};
