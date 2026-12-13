/**
 * Pengganti google.script.run untuk versi web (Vercel).
 * Setiap pemanggilan diteruskan ke POST /api/rpc, sehingga Index.html tidak perlu diubah.
 */
(function () {
  function panggil(fn, args, ok, gagal) {
    fetch('/api/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fn: fn, args: args })
    })
      .then(function (r) {
        if (!r.ok && r.status !== 200) throw new Error('Server error ' + r.status);
        return r.json();
      })
      .then(function (j) {
        if (j && j.ok) { if (ok) ok(j.hasil); }
        else if (gagal) gagal(new Error((j && j.pesan) || 'Terjadi kesalahan.'));
      })
      .catch(function (e) {
        if (gagal) gagal(new Error(/fetch|network|Failed/i.test(e.message) ? 'Tidak dapat terhubung ke server. Periksa koneksi internet.' : e.message));
      });
  }
  function runner(ok, gagal) {
    return new Proxy({}, {
      get: function (t, p) {
        if (p === 'withSuccessHandler') return function (f) { return runner(f, gagal); };
        if (p === 'withFailureHandler') return function (f) { return runner(ok, f); };
        if (p === 'withUserObject') return function () { return runner(ok, gagal); };
        return function () { panggil(String(p), Array.prototype.slice.call(arguments), ok, gagal); };
      }
    });
  }
  window.google = window.google || {};
  window.google.script = { run: runner(null, null), host: { close: function () {}, setHeight: function () {} } };
})();
