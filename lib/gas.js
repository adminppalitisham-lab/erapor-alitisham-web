/**
 * Emulator Google Apps Script untuk menjalankan Code.gs apa adanya di Node.js (Vercel).
 *
 * - SpreadsheetApp : sheet di memori, diisi dari Supabase (erapor_kepala + erapor_baris).
 * - CacheService   : sesi login (tok_*) & penanda siap_* disimpan ke Supabase (erapor_kv);
 *                    cache data lainnya cukup di memori selama satu permintaan.
 * - LockService, Utilities, Session : pengganti sederhana.
 *
 * Setelah fungsi selesai, `perubahan()` menghitung baris yang berubah/ditambah/dihapus
 * untuk disimpan sekaligus dalam satu transaksi (lihat db.js).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const KODE = fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8');
const SKRIP = new vm.Script(KODE, { filename: 'Code.gs' });
// Fungsi tambahan khusus versi web (tidak ada di Code.gs)
const TAMBAHAN = new vm.Script(
  "function cekAdminMigrasi_(token) {\n" +
  "  const u = sesi_(token);\n" +
  "  if (!punya_(u, 'Admin')) throw galat_('Fitur ini khusus Admin.');\n" +
  "  return true;\n" +
  "}\n", { filename: 'tambahan.js' });
const ZONA = 'Asia/Jakarta';
const KUNCI_TETAP = /^(tok_|siap_)/; // kunci cache yang harus bertahan antar-permintaan

function ridBaru() { return 'r' + crypto.randomBytes(8).toString('hex'); }
function sel(v) { return v === null || v === undefined ? '' : (typeof v === 'string' ? v : String(v)); }
function kosong(arr) { return arr.every(function (v) { return v === '' || v === null || v === undefined; }); }

class PerluFoto extends Error {}

/* ---------------- Spreadsheet ---------------- */

class Lembar {
  constructor(nama, kepala, dimuat) {
    this.nama = nama;
    this.kepala = (kepala || []).map(sel);
    this.baris = [];        // [{rid, vals}]
    this.dimuat = dimuat !== false;
  }
  cekMuat() { if (!this.dimuat) throw new PerluFoto('Sheet ' + this.nama + ' belum dimuat'); }
  getName() { return this.nama; }
  getMaxRows() { return 1000; }
  setFrozenRows() { return this; }
  getLastRow() {
    this.cekMuat();
    for (let i = this.baris.length - 1; i >= 0; i--) if (!kosong(this.baris[i].vals)) return i + 2;
    return kosong(this.kepala) ? 0 : 1;
  }
  getLastColumn() {
    let n = 0;
    const ukur = function (a) { for (let i = a.length - 1; i >= 0; i--) if (a[i] !== '' && a[i] != null) return i + 1; return 0; };
    n = ukur(this.kepala);
    if (this.dimuat) this.baris.forEach(function (b) { n = Math.max(n, ukur(b.vals)); });
    return n;
  }
  getRange(r, c, nr, nc) { return new Rentang(this, r, c, nr || 1, nc || 1); }
  deleteRow(r) {
    if (r < 2) { this.kepala = []; return; }
    this.cekMuat();
    this.baris.splice(r - 2, 1);
  }
  barisKe(r) { // r >= 2
    while (this.baris.length < r - 1) this.baris.push({ rid: ridBaru(), vals: [] });
    return this.baris[r - 2];
  }
}

class Rentang {
  constructor(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const r = this.r + i;
      let src;
      if (r === 1) src = this.sh.kepala;
      else { this.sh.cekMuat(); src = this.sh.baris[r - 2] ? this.sh.baris[r - 2].vals : []; }
      const row = [];
      for (let j = 0; j < this.nc; j++) row.push(sel(src[this.c - 1 + j]));
      out.push(row);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValues(v) {
    for (let i = 0; i < this.nr; i++) {
      const r = this.r + i;
      let dst;
      if (r === 1) dst = this.sh.kepala;
      else { this.sh.cekMuat(); dst = this.sh.barisKe(r).vals; }
      for (let j = 0; j < this.nc; j++) {
        while (dst.length < this.c - 1 + j) dst.push('');
        dst[this.c - 1 + j] = sel(v[i] ? v[i][j] : '');
      }
    }
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  setNumberFormat() { return this; }
  setFontWeight() { return this; }
  setBackground() { return this; }
  setFontColor() { return this; }
  getSheet() { return this.sh; }
}

/**
 * snap = { kepala: {sheet: [kolom]}, baris: [[sheet, rid, data]], foto: bool, kv: {kunci: nilai} }
 */
function buatLingkungan(snap) {
  const lembar = {};
  const asal = {};   // sheet -> Map(rid -> json)
  const kepalaAsal = {};
  Object.keys(snap.kepala || {}).forEach(function (n) {
    const kol = snap.kepala[n] || [];
    lembar[n] = new Lembar(n, kol, n !== 'Foto' || !!snap.foto);
    kepalaAsal[n] = JSON.stringify(lembar[n].kepala);
    asal[n] = new Map();
  });
  (snap.baris || []).forEach(function (b) {
    const sh = lembar[b[0]];
    if (!sh) return;
    const data = b[2] || {};
    const vals = sh.kepala.map(function (h) { return h ? sel(data[h]) : ''; });
    sh.baris.push({ rid: b[1], vals: vals });
  });
  Object.keys(lembar).forEach(function (n) {
    lembar[n].baris.forEach(function (b, i) { asal[n].set(b.rid, JSON.stringify([i + 2, dataDari(lembar[n], b)])); });
  });
  const dihapus = new Set();

  const ss = {
    getSheetByName: function (n) { return lembar[n] || null; },
    insertSheet: function (n) { const s = new Lembar(n, [], true); lembar[n] = s; dihapus.delete(n); return s; },
    deleteSheet: function (s) { delete lembar[s.nama]; dihapus.add(s.nama); },
    getSheets: function () { return Object.keys(lembar).map(function (n) { return lembar[n]; }); },
    toast: function () {},
    getId: function () { return 'supabase'; }
  };

  // Cache: kunci tetap -> dicatat untuk disimpan; lainnya cukup di memori
  const cache = Object.assign({}, snap.kv || {});
  const cacheUbah = {};
  const tulisCache = function (k, v, detik) {
    cache[k] = String(v);
    if (KUNCI_TETAP.test(k)) cacheUbah[k] = { nilai: String(v), detik: Math.min(Number(detik) || 600, 21600) };
  };
  const hapusCache = function (k) {
    delete cache[k];
    if (KUNCI_TETAP.test(k)) cacheUbah[k] = null;
  };
  const scriptCache = {
    get: function (k) { return Object.prototype.hasOwnProperty.call(cache, k) ? cache[k] : null; },
    getAll: function (ks) { const o = {}; ks.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(cache, k)) o[k] = cache[k]; }); return o; },
    put: function (k, v, d) { tulisCache(k, v, d); },
    putAll: function (o, d) { Object.keys(o).forEach(function (k) { tulisCache(k, o[k], d); }); },
    remove: function (k) { hapusCache(k); },
    removeAll: function (ks) { ks.forEach(hapusCache); }
  };

  const g = {
    SpreadsheetApp: { getActiveSpreadsheet: function () { return ss; }, getUi: function () { throw new Error('UI tidak tersedia'); } },
    CacheService: { getScriptCache: function () { return scriptCache; } },
    LockService: { getScriptLock: function () { return { tryLock: function () { return true; }, waitLock: function () {}, releaseLock: function () {}, hasLock: function () { return true; } }; } },
    Utilities: {
      getUuid: function () { return crypto.randomUUID(); },
      DigestAlgorithm: { SHA_256: 'sha256', MD5: 'md5', SHA_1: 'sha1' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: function (alg, s) {
        return Array.from(crypto.createHash(alg || 'sha256').update(String(s), 'utf8').digest()).map(function (b) { return b > 127 ? b - 256 : b; });
      },
      formatDate: formatTanggal,
      base64Encode: function (s) { return Buffer.from(s).toString('base64'); },
      base64Decode: function (s) { return Array.from(Buffer.from(s, 'base64')); },
      sleep: function () {}
    },
    Session: { getScriptTimeZone: function () { return ZONA; } },
    HtmlService: { XFrameOptionsMode: { ALLOWALL: 1 } },
    Logger: { log: function () {} },
    console: console
  };
  const ctx = vm.createContext(g);
  SKRIP.runInContext(ctx);
  TAMBAHAN.runInContext(ctx);

  function perubahan() {
    const p = { kepala: {}, hapusSheet: Array.from(dihapus), hapus: [], upsert: [], kv: cacheUbah };
    Object.keys(lembar).forEach(function (n) {
      const sh = lembar[n];
      const kj = JSON.stringify(sh.kepala);
      if (kepalaAsal[n] !== kj) p.kepala[n] = sh.kepala;
      if (!sh.dimuat) return;
      const lama = asal[n] || new Map();
      const ada = new Set();
      sh.baris.forEach(function (b, i) {
        ada.add(b.rid);
        const data = dataDari(sh, b);
        const j = JSON.stringify([i + 2, data]);
        if (lama.get(b.rid) !== j) p.upsert.push([n, b.rid, i + 2, data]);
      });
      lama.forEach(function (_, rid) { if (!ada.has(rid)) p.hapus.push([n, rid]); });
    });
    p.ada = p.hapusSheet.length || p.hapus.length || p.upsert.length || Object.keys(p.kepala).length || Object.keys(p.kv).length;
    return p;
  }

  return { ctx: ctx, perubahan: perubahan };
}

function dataDari(sh, b) {
  const o = {};
  sh.kepala.forEach(function (h, j) { if (h && b.vals[j] !== '' && b.vals[j] != null) o[h] = sel(b.vals[j]); });
  return o;
}

/** Utilities.formatDate: pola yyyy MM dd HH mm ss pada zona waktu tertentu. */
function formatTanggal(d, zona, pola) {
  const bag = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone: zona || ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).formatToParts(d).forEach(function (x) { bag[x.type] = x.value; });
  if (bag.hour === '24') bag.hour = '00';
  return String(pola)
    .replace(/yyyy/g, bag.year).replace(/MM/g, bag.month).replace(/dd/g, bag.day)
    .replace(/HH/g, bag.hour).replace(/mm/g, bag.minute).replace(/ss/g, bag.second);
}

/**
 * Menjalankan satu fungsi Code.gs. Hasil: { nilai, galat, perubahan, perluFoto }
 */
function jalankan(snap, fungsi, args) {
  const L = buatLingkungan(snap);
  let perluFoto = false;
  // Tandai bila Code.gs mencoba membaca sheet Foto yang belum dimuat (meski galatnya ditangkap Code.gs)
  const asliCek = Lembar.prototype.cekMuat;
  Lembar.prototype.cekMuat = function () { if (!this.dimuat) perluFoto = true; return asliCek.call(this); };
  try {
    L.ctx.__args = JSON.parse(JSON.stringify(args || []));
    const nilai = vm.runInContext(fungsi + '.apply(null, __args)', L.ctx);
    return { nilai: nilai === undefined ? null : JSON.parse(JSON.stringify(nilai)), perubahan: L.perubahan(), perluFoto: perluFoto };
  } catch (e) {
    return { galat: (e && e.message) || String(e), perubahan: perluFoto ? null : L.perubahan(), perluFoto: perluFoto || e instanceof PerluFoto };
  } finally {
    Lembar.prototype.cekMuat = asliCek;
  }
}

module.exports = { jalankan, buatLingkungan, formatTanggal, ridBaru };
