/**
 * Akses Supabase lewat REST (PostgREST) tanpa pustaka tambahan.
 * Butuh variabel lingkungan di Vercel:
 *   SUPABASE_URL         contoh: https://abcdefgh.supabase.co
 *   SUPABASE_SECRET_KEY  kunci rahasia (sb_secret_...) atau kunci service_role lama (eyJ...)
 */
'use strict';

function konfigurasi() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const kunci = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !kunci) throw new Error('Server belum dihubungkan ke Supabase. Isi SUPABASE_URL dan SUPABASE_SECRET_KEY di pengaturan Vercel.');
  return { url: url, kunci: kunci };
}

async function rpc(fungsi, isi) {
  const k = konfigurasi();
  const kepala = { 'Content-Type': 'application/json', apikey: k.kunci };
  // Kunci lama (JWT service_role) juga dikirim sebagai Bearer; kunci baru sb_secret_ cukup di apikey.
  if (/^eyJ/.test(k.kunci)) kepala.Authorization = 'Bearer ' + k.kunci;
  const res = await fetch(k.url + '/rest/v1/rpc/' + fungsi, { method: 'POST', headers: kepala, body: JSON.stringify(isi || {}) });
  const teks = await res.text();
  if (!res.ok) {
    let pesan = teks;
    try { const j = JSON.parse(teks); pesan = j.message || j.msg || j.error || teks; } catch (e) { /* biarkan */ }
    throw new Error('Database: ' + pesan + ' (HTTP ' + res.status + ')');
  }
  return teks ? JSON.parse(teks) : null;
}

/** Semua data sheet + sesi. Foto hanya bila diminta. */
function muat(denganFoto) { return rpc('erapor_muat', { dengan_foto: !!denganFoto }); }

/** Perubahan hasil emulator, dalam satu transaksi. */
function simpan(p) {
  return rpc('erapor_simpan', { p: { kepala: p.kepala, hapusSheet: p.hapusSheet, hapus: p.hapus, upsert: p.upsert, kv: p.kv } });
}

function impor(p) { return rpc('erapor_impor', { p: p }); }

function detak() { return rpc('erapor_detak', {}); }
function cadanganInfo() { return rpc('erapor_cadangan_info', {}); }
function cadangan(nama, mulai, batas) { return rpc('erapor_cadangan', { nama: nama, mulai: mulai, batas: batas }); }

module.exports = { muat, simpan, impor, detak, cadanganInfo, cadangan, rpc };
