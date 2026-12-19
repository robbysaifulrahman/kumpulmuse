'use strict';
/* Uji perapihan tampilan dari tangkapan layar Windows (1.0.73):
 * pencarian tidak dobel, kolom kedua satu area gulir, kartu
 * angka ringkas, Monitor terisi tugas aktif dan daftar agent. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const akar = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(akar, 'src/renderer/index.html'), 'utf8');
const app = fs.readFileSync(path.join(akar, 'src/renderer/app.js'), 'utf8');
const css = fs.readFileSync(path.join(akar, 'src/renderer/styles.css'), 'utf8');

/* Pencarian hanya satu, di bilah atas. */
assert.strictEqual((html.match(/<kbd>Ctrl K<\/kbd>/g) || []).length, 1, 'satu petunjuk Ctrl K');
assert.ok(html.includes('id="bilah-cari"'), 'pencarian bilah atas ada');
assert.ok(!html.includes('btn-cari-global'), 'pencarian kolom kedua hilang');
assert.ok(!app.includes('btn-cari-global'), 'ikatan pencarian kolom kedua hilang');

/* Kolom kedua: satu area gulir, kaki di luar area gulir. */
const sidebar = html.slice(html.indexOf('<aside id="sidebar">'), html.indexOf('</aside>'));
assert.ok(sidebar.includes('class="side-scroll"'), 'area gulir kolom kedua');
assert.ok(sidebar.indexOf('class="side-scroll"') < sidebar.indexOf('id="member-list"'),
  'daftar agent di dalam area gulir');
assert.ok(sidebar.indexOf('id="group-list"') < sidebar.indexOf('class="side-foot"'),
  'kaki sesudah daftar grup');
assert.ok(css.includes('.side-scroll {'), 'gaya area gulir');
assert.ok(css.includes('overflow-y: auto; overflow-x: hidden;'), 'area gulir tegak');
assert.ok(css.includes('#sidebar .side-foot {'), 'kaki tetap di bawah');

/* Jumlah kategori memakai pencocokan id yang longgar tipe. */
assert.ok(app.includes('AgentKumpul.agentDalamKategori(m, k.id)'),
  'jumlah kategori dari agentDalamKategori');

/* Kartu angka ringkas sejajar, kisi mengikuti lebar. */
assert.ok(css.includes('grid-template-columns: repeat(auto-fit, minmax(168px, 252px));'),
  'kisi kartu mengikuti lebar');
assert.ok(css.includes('.ringkasan-card {\n  flex-direction: row;'), 'angka dan label sejajar');

/* Monitor terisi tugas aktif dan daftar agent. */
['monitor-tugas', 'monitor-agent', 'monitor-tugas-count', 'monitor-agent-count',
 'btn-monitor-ke-kanban', 'btn-monitor-ke-beranda2'].forEach((id) => {
  assert.ok(html.includes('id="' + id + '"'), id + ' ada di Monitor');
});
assert.ok(app.includes("$('#monitor-tugas')"), 'tugas aktif digambar');
assert.ok(app.includes("$('#monitor-agent')"), 'daftar agent digambar');
assert.ok(css.includes('.monitor-bawah {'), 'dua kolom bawah Monitor');

/* Halaman daftar tidak melebar sampai tepi layar lebar. */
assert.ok(css.includes('#view-pengaturan .page-body { max-width: 1080px; }'),
  'lebar isi halaman daftar dibatasi');
console.log('tampilan-rapi.test.js lulus');
