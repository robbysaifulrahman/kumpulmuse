'use strict';
/*
 * Logika murni pembaruan KumpulMuse (1.0.38).
 * Modul Node murni supaya bisa diuji tanpa Electron.
 * Pembaruan diambil dari GitHub Releases repo privat
 * robbysaifulrahman/kumpulmuse lewat electron-updater.
 * Repo privat butuh token GitHub milik pengguna sendiri.
 * Token tidak pernah ditanam di kode atau paket aplikasi.
 */
const REPO_OWNER = 'robbysaifulrahman';
const REPO_NAME = 'kumpulmuse';

function bersihVersi(v) {
  return String(v || '').trim().replace(/^v/i, '');
}

function bandingVersi(a, b) {
  const pa = bersihVersi(a).split('.').map((x) => parseInt(x, 10) || 0);
  const pb = bersihVersi(b).split('.').map((x) => parseInt(x, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

/* Hasil cek dari feed, diterjemahkan jadi keadaan yang jelas. */
function keadaanDariFeed(versiSekarang, info) {
  if (!info || !info.version) {
    return { keadaan: 'galat', pesan: 'Feed pembaruan tidak memberi versi yang terbaca.' };
  }
  const versiBaru = bersihVersi(info.version);
  if (bandingVersi(versiBaru, versiSekarang) > 0) {
    return {
      keadaan: 'tersedia',
      versiBaru,
      catatan: catatanTeks(info.releaseNotes),
      pesan: 'Versi ' + versiBaru + ' tersedia. Kamu memakai versi ' + bersihVersi(versiSekarang) + '.'
    };
  }
  return {
    keadaan: 'terbaru',
    versiBaru,
    pesan: 'Kamu sudah memakai versi terbaru, yaitu ' + bersihVersi(versiSekarang) + '.'
  };
}

function catatanTeks(catatan) {
  if (!catatan) return '';
  if (typeof catatan === 'string') return catatan;
  if (Array.isArray(catatan)) {
    return catatan.map((c) => (c && c.note) || '').filter(Boolean).join('\n\n');
  }
  return '';
}

function pesanButuhToken() {
  return {
    keadaan: 'butuh-token',
    pesan: 'Repo rilis KumpulMuse bersifat privat, jadi cek pembaruan butuh token GitHub milikmu sendiri. ' +
      'Isi token pada kolom di bawah, lalu klik Cek pembaruan lagi. Token tersimpan terenkripsi di perangkat ini dan tidak ditampilkan lagi sesudah disimpan.'
  };
}

/* Windows NSIS dan Linux AppImage bisa memasang sendiri.
 * Paket deb dan zip hanya diberi tahu, lalu pengguna mengunduh
 * berkas barunya dari halaman rilis. */
function dukungPasangOtomatis(lingkungan) {
  const e = lingkungan || {};
  if (e.platform === 'win32') return !!e.adaUninstaller;
  if (e.platform === 'linux') return !!e.appImage;
  return false;
}

function pesanFormatManual() {
  return 'Format paket ini tidak bisa memasang pembaruan sendiri. Unduh berkas versi baru dari halaman rilis, lalu pasang seperti biasa. Data dan sesi loginmu tetap tersimpan.';
}

function formatProgres(progres) {
  const p = progres || {};
  const persen = Math.max(0, Math.min(100, Math.round(p.percent || 0)));
  const mb = (n) => (Number(n || 0) / 1048576).toFixed(1).replace('.', ',') + ' MB';
  return {
    persen,
    teks: 'Mengunduh pembaruan: ' + persen + '% (' + mb(p.transferred) + ' dari ' + mb(p.total) + ').'
  };
}

function tautanRelease(versi) {
  const dasar = 'https://github.com/' + REPO_OWNER + '/' + REPO_NAME + '/releases';
  return versi ? dasar + '/tag/v' + bersihVersi(versi) : dasar;
}

module.exports = {
  REPO_OWNER,
  REPO_NAME,
  bersihVersi,
  bandingVersi,
  keadaanDariFeed,
  catatanTeks,
  pesanButuhToken,
  dukungPasangOtomatis,
  pesanFormatManual,
  formatProgres,
  tautanRelease
};
