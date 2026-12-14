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

/** Muat data satu permintaan. opsi: { periode:[id], tahun:[tp], semua:bool, log:bool } */
function muat(opsi) { return rpc('erapor_muat_pp', { opsi: opsi || {} }); }

/** Perubahan hasil emulator, dalam satu transaksi. */
function simpan(p) {
  return rpc('erapor_simpan', { p: { kepala: p.kepala, hapusSheet: p.hapusSheet, hapus: p.hapus, upsert: p.upsert, kv: p.kv } });
}

function impor(p) { return rpc('erapor_impor', { p: p }); }

function detak() { return rpc('erapor_detak', {}); }
function cadanganInfo() { return rpc('erapor_cadangan_info', {}); }
function cadangan(nama, mulai, batas) { return rpc('erapor_cadangan', { nama: nama, mulai: mulai, batas: batas }); }

/* ---------- Supabase Storage (bucket privat "berkas") ---------- */
const BUCKET = 'berkas';

function kepalaStorage(k, tambahan) {
  const h = Object.assign({ apikey: k.kunci }, tambahan || {});
  if (/^eyJ/.test(k.kunci)) h.Authorization = 'Bearer ' + k.kunci;
  return h;
}
function jalurAman(path) { return String(path).split('/').map(encodeURIComponent).join('/'); }

async function bacaGalat(res) {
  const t = await res.text();
  try { const j = JSON.parse(t); return j.message || j.error || t; } catch (e) { return t; }
}

async function unggahObjek(path, buf, mime) {
  const k = konfigurasi();
  const res = await fetch(k.url + '/storage/v1/object/' + BUCKET + '/' + jalurAman(path), {
    method: 'POST', headers: kepalaStorage(k, { 'Content-Type': mime, 'x-upsert': 'false', 'cache-control': '3600' }), body: buf
  });
  if (!res.ok) throw new Error('Penyimpanan berkas: ' + (await bacaGalat(res)) + ' (HTTP ' + res.status + ')');
  return true;
}

async function urlBertanda(path, detik) {
  const k = konfigurasi();
  const res = await fetch(k.url + '/storage/v1/object/sign/' + BUCKET + '/' + jalurAman(path), {
    method: 'POST', headers: kepalaStorage(k, { 'Content-Type': 'application/json' }), body: JSON.stringify({ expiresIn: detik || 300 })
  });
  if (!res.ok) throw new Error('Penyimpanan berkas: ' + (await bacaGalat(res)) + ' (HTTP ' + res.status + ')');
  const j = await res.json();
  const rel = j.signedURL || j.signedUrl || '';
  return /^https?:/.test(rel) ? rel : k.url + '/storage/v1' + (rel.charAt(0) === '/' ? '' : '/') + rel;
}

async function hapusObjek(paths) {
  if (!paths.length) return true;
  const k = konfigurasi();
  const res = await fetch(k.url + '/storage/v1/object/' + BUCKET, {
    method: 'DELETE', headers: kepalaStorage(k, { 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: paths })
  });
  if (!res.ok) throw new Error('Penyimpanan berkas: ' + (await bacaGalat(res)) + ' (HTTP ' + res.status + ')');
  return true;
}

module.exports = { muat, simpan, impor, detak, cadanganInfo, cadangan, rpc, unggahObjek, urlBertanda, hapusObjek };
