'use strict';
/* Uji kepala chat satu baris dan logo bilah atas (1.0.71). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const akar = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(akar, 'src/renderer/index.html'), 'utf8');
const app = fs.readFileSync(path.join(akar, 'src/renderer/app.js'), 'utf8');
const css = fs.readFileSync(path.join(akar, 'src/renderer/styles.css'), 'utf8');

/* Logo bilah atas mengikuti tema, aksen Muse teal. */
assert.ok(css.includes('.bilah-judul { color: var(--text); }'), 'teks logo mengikuti tema');
assert.ok(css.includes('.bilah-judul span { color: var(--teal); }'), 'aksen Muse teal');
assert.ok(css.includes('background: var(--rail); color: var(--text);'), 'bilah atas mengikuti tema');

/* Kepala grup: tombol utama tampil, sekunder di menu. */
const grup = html.slice(html.indexOf('id="view-grup"'), html.indexOf('id="grup-topic"'));
const menuGrup = grup.slice(grup.indexOf('id="menu-grup"'));
const luarMenu = grup.slice(0, grup.indexOf('id="menu-grup"'));
['btn-grup-topic', 'btn-panel-anggota', 'btn-grup-ruang', 'btn-menu-grup'].forEach((id) => {
  assert.ok(luarMenu.includes('id="' + id + '"'), id + ' tampil di kepala grup');
});
['btn-owner-edit', 'btn-notif', 'btn-router', 'btn-hub', 'btn-stop-rantai',
 'filter-grup-kategori', 'pilih-ruang-akun'].forEach((id) => {
  assert.ok(menuGrup.includes('id="' + id + '"'), id + ' di dalam menu grup');
  assert.ok(!luarMenu.includes('id="' + id + '"'), id + ' tidak tampil di luar menu');
});

/* Judul dan jumlah anggota satu baris, tab di bawahnya. */
assert.ok(grup.includes('kepala-judul-baris'), 'baris judul grup');
assert.ok(grup.indexOf('id="grup-meta"') < grup.indexOf('chat-tabs'), 'tab sesudah baris judul');
assert.ok(css.includes('margin: 12px 0 0'), 'jarak tab dari judul');
assert.ok(css.includes('border-bottom-color: var(--teal)'), 'garis bawah tab aktif');

/* Chat pribadi pola sama. */
const pribadi = html.slice(html.indexOf('id="view-pribadi"'), html.indexOf('id="pribadi-feed"'));
assert.ok(pribadi.includes('kepala-judul-baris'), 'baris judul pribadi');
assert.ok(pribadi.includes('id="menu-pribadi"'), 'menu chat pribadi');
assert.ok(pribadi.slice(pribadi.indexOf('id="menu-pribadi"')).includes('btn-pribadi-simpan-laporan'),
  'simpan laporan di menu pribadi');

/* Satu baris dan ikon lebar sempit berlabel aksesibel. */
assert.ok(css.includes('.head-actions.kepala-aksi'), 'aksi kepala satu baris');
assert.ok(css.includes('@media (max-width: 1279px)'), 'ikon lebar sempit');
assert.ok(grup.includes('aria-label="Atur topik"'), 'label aksesibel atur topik');
assert.ok(grup.includes('aria-label="Buka ruang akun"'), 'label aksesibel ruang akun');
assert.ok(app.includes("'btn-menu-grup', 'menu-grup'"), 'menu grup terikat');
assert.ok(app.includes("'btn-menu-pribadi', 'menu-pribadi'"), 'menu pribadi terikat');
console.log('kepala.test.js lulus');
