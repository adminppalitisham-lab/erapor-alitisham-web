/**
 * Detak harian (Vercel Cron, lihat vercel.json): menyentuh database sekali sehari
 * agar project Supabase paket gratis tidak dijeda karena tidak ada aktivitas (mis. saat libur).
 * Tidak membaca atau mengubah data rapor.
 */
'use strict';
const db = require('../lib/db');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // Bila CRON_SECRET diisi di Vercel, hanya Vercel Cron yang boleh memanggil
  const rahasia = process.env.CRON_SECRET;
  if (rahasia && req.headers.authorization !== 'Bearer ' + rahasia) { res.status(401).json({ ok: false }); return; }
  try {
    const h = await db.detak();
    res.status(200).json({ ok: true, waktu: (h && h.waktu) || h });
  } catch (e) {
    console.error('[detak]', e && e.message);
    res.status(500).json({ ok: false, pesan: e && e.message });
  }
};
