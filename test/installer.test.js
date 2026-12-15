/* Uji konfigurasi installer NSIS: setup harus memasang aplikasi
 * sungguhan yang terdaftar dan bisa dihapus dari Settings Apps,
 * terpisah tegas dari portable yang tanpa pemasangan. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
assert.strictEqual(pkg.build.productName, 'KumpulMuse');
assert.ok(pkg.build.win.target.includes('nsis'), 'target nsis harus ada');
assert.ok(!pkg.build.win.target.includes('portable'), 'target portable sudah dihapus');
assert.ok(!pkg.build.portable, 'konfigurasi portable sudah dihapus');
assert.ok(!pkg.scripts['dist:win'].includes('portable'), 'skrip dist:win tanpa portable');
const nsis = pkg.build.nsis;
assert.strictEqual(nsis.oneClick, false, 'installer memakai wizard');
assert.strictEqual(nsis.perMachine, false, 'pemasangan per pengguna tanpa admin');
assert.strictEqual(nsis.allowToChangeInstallationDirectory, true, 'folder instalasi bisa dipilih');
assert.strictEqual(nsis.createDesktopShortcut, true, 'shortcut Desktop dibuat');
assert.strictEqual(nsis.createStartMenuShortcut, true, 'shortcut Start Menu dibuat');
assert.strictEqual(nsis.shortcutName, 'KumpulMuse', 'nama shortcut KumpulMuse');
assert.strictEqual(nsis.uninstallDisplayName, 'KumpulMuse', 'nama tampil di daftar aplikasi dan uninstaller KumpulMuse');
assert.ok(nsis.artifactName.includes('setup'), 'nama berkas setup jelas');
for (const f of ['README.md', 'PANDUAN.md', 'RELEASE-NOTES-v1.0.37.md']) {
  const teks = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(teks.includes('Settings'), f + ' menyebut penghapusan dari Settings');
  assert.ok(!/portable/i.test(teks), f + ' tidak lagi menyebut portable');
  assert.ok(teks.includes('tidak muncul di daftar aplikasi'), f + ' membedakan zip dari pemasangan');
}
const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
const mainJs = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
assert.ok(appJs.includes("classList.toggle('panel-agen', name === 'grup')"), 'panel agen hanya tampil di Ruang Grup');
assert.ok(css.includes('body.panel-agen #view-akun.hidden'), 'panel tampil hanya saat body.panel-agen');
assert.ok(css.includes('right: calc(-1 * var(--panel-w'), 'panel terparkir di luar layar, bukan display none');
assert.ok(!/#view-akun\.hidden \{[^}]*display: none/.test(css), 'panel tidak memakai display none yang membekukan guest');
assert.ok(mainJs.includes('autoHideMenuBar: true'), 'menu bar bawaan disembunyikan');
assert.ok(mainJs.includes('setMenuBarVisibility(false)'), 'menu bar dimatikan eksplisit');
console.log('SEMUA TES INSTALLER LOLOS: NSIS wizard per pengguna, pilihan folder, shortcut Desktop dan Start Menu bernama KumpulMuse, uninstaller terdaftar KumpulMuse, target portable terhapus dan zip terpisah tegas di dokumen.');
