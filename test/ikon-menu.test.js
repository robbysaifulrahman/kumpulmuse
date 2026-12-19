'use strict';
/* Ikon menu: Monitor dan Kanban sempat memakai glyph dashboard
 * yang sama (1.0.67). Provider API sempat terbaca gerigi sama
 * dengan Pengaturan dan Pengaturan tampil dobel (1.0.71). Uji
 * ini mengunci: satu menu satu ikon satu tempat di rel, Plugin
 * puzzle, Provider API colokan, Pengaturan gerigi satu saja. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/renderer/styles.css'), 'utf8');
const ikonKt = fs.readFileSync(
  path.join(root, 'android/app/src/main/java/id/kumpulmuse/app/IkonMenu.kt'), 'utf8');
const mainKt = fs.readFileSync(
  path.join(root, 'android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'), 'utf8');

/* Rel ikon desktop: ambil ikon tiap tombol menu. */
const navBlok = html.match(/<nav id="rail"[\s\S]*?<\/nav>/)[0];
const tombol = [...navBlok.matchAll(/data-nav="([a-z]+)"[^>]*>([\s\S]*?)<\/button>/g)];
assert.ok(tombol.length >= 9, 'menu rel terbaca');
const ikonPerMenu = {};
for (const [, menu, isi] of tombol) {
  const glyph = isi.match(/fi-rr-([a-z-]+)/);
  ikonPerMenu[menu] = glyph ? glyph[1]
    : isi.includes('nav-ikon-kanban') ? 'kanban-svg'
    : isi.includes('nav-ikon-plugin') ? 'plugin-svg'
    : isi.includes('nav-ikon-provider') ? 'provider-svg' : '';
  assert.ok(ikonPerMenu[menu], 'menu ' + menu + ' punya ikon');
}
const daftarIkon = Object.values(ikonPerMenu);
assert.strictEqual(new Set(daftarIkon).size, daftarIkon.length,
  'tidak ada ikon menu desktop yang kembar: ' + JSON.stringify(ikonPerMenu));
assert.strictEqual(ikonPerMenu.monitor, 'dashboard', 'Monitor tetap glyph dashboard');
assert.strictEqual(ikonPerMenu.kanban, 'kanban-svg', 'Kanban memakai ikon papan sendiri');
assert.strictEqual(ikonPerMenu.plugin, 'plugin-svg', 'Plugin memakai ikon puzzle sendiri');
assert.strictEqual(ikonPerMenu.provider, 'provider-svg', 'Provider API memakai ikon colokan sendiri');
assert.strictEqual(ikonPerMenu.pengaturan, 'settings', 'Pengaturan tetap gerigi');
assert.strictEqual(Object.keys(ikonPerMenu).length, tombol.length, 'tidak ada menu dobel di rel');
assert.ok(!html.includes('btn-settings'), 'Pengaturan tidak dobel di kaki sidebar');
assert.ok(!html.includes('side-nav'), 'navigasi sidebar dobel sudah dihapus');
assert.ok(css.includes('--rail-item-bg: #1a1a1a'), 'lingkaran rel gelap mengikuti tema');
assert.ok(css.includes('background: var(--rail-item-bg)'), 'lingkaran rel memakai variabel tema');

/* Ikon Kanban desktop: tiga kolom outline dengan garis kartu. */
const kanbanSvg = navBlok.match(/nav-ikon-kanban[\s\S]*?<\/svg>/)[0];
assert.strictEqual((kanbanSvg.match(/<rect/g) || []).length, 3, 'tiga kolom papan');
assert.ok(kanbanSvg.includes('stroke="currentColor"'), 'outline mengikuti warna menu');
assert.ok(css.includes('.nav-ikon-kanban svg'), 'ukuran ikon Kanban diatur CSS');

/* Navigasi bawah desktop juga tanpa ikon kembar. */
const bawahBlok = html.match(/<nav id="bottom-nav"[\s\S]*?<\/nav>/)[0];
const bawahIkon = [...bawahBlok.matchAll(/fi-rr-([a-z-]+)/g)].map((m) => m[1]);
assert.strictEqual(new Set(bawahIkon).size, bawahIkon.length,
  'tidak ada ikon navigasi bawah yang kembar');
assert.ok(bawahBlok.includes('data-nav="kanban"') &&
  bawahBlok.includes('nav-ikon-kanban'),
  'navigasi bawah memuat Kanban dengan ikon papan');

/* Android: tab memakai nama ikon berbeda, Kanban digambar
 * tiga kolom berkartu dan berbeda dari jalur Monitor. */
const tabBlok = mainKt.match(/val tab = listOf\(([\s\S]*?)\)\n/)[1];
const tabIkon = [...tabBlok.matchAll(/Triple\("[a-z]+", "([a-z]+)"/g)].map((m) => m[1]);
assert.ok(tabIkon.length >= 7, 'tab Android terbaca');
assert.strictEqual(new Set(tabIkon).size, tabIkon.length,
  'tidak ada ikon tab Android yang kembar: ' + tabIkon.join(','));
assert.ok(tabIkon.includes('monitor') && tabIkon.includes('kanban'),
  'tab Monitor dan Kanban ada');
const kanbanKt = ikonKt.match(/"kanban" -> \{([\s\S]*?)\n                \}/)[1];
assert.ok(kanbanKt.includes('kolom(18.0f, 275.0f, 3)'), 'kolom pertama berkartu');
assert.ok(kanbanKt.includes('kolom(114.0f, 195.0f, 1)'), 'kolom kedua berkartu');
assert.ok(kanbanKt.includes('kolom(210.0f, 235.0f, 2)'), 'kolom ketiga berkartu');
const monitorKt = ikonKt.match(/"monitor" -> \{([\s\S]*?)\n                \}/)[1];
assert.notStrictEqual(kanbanKt.trim(), monitorKt.trim(),
  'jalur ikon Kanban berbeda dari Monitor');

assert.ok(!html.includes('⋮'), 'tidak ada titik tiga vertikal');
assert.strictEqual((html.match(/<circle cx="5" cy="12"/g) || []).length, 3,
  'titik tiga mendatar di bilah atas, kepala grup, kepala pribadi');

console.log('ikon-menu.test.js lulus');
