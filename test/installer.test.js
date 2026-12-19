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
for (const f of ['README.md', 'PANDUAN.md', 'RELEASE-NOTES-v1.0.38.md']) {
  const teks = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(teks.includes('Settings'), f + ' menyebut penghapusan dari Settings');
  assert.ok(!/portable/i.test(teks), f + ' tidak lagi menyebut portable');
  assert.ok(teks.includes('tidak muncul di daftar aplikasi'), f + ' membedakan zip dari pemasangan');
}
const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
const mainJs = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
assert.ok(appJs.includes("panelAkunSelalu() || panelAkunTerbukaId != null"), 'panel agen tersembunyi secara bawaan, tampil saat dibuka atau pilihan selalu menyala');
assert.ok(css.includes('body.panel-agen #view-akun.hidden'), 'panel tampil hanya saat body.panel-agen');
assert.ok(css.includes('right: calc(-1 * var(--panel-w'), 'panel terparkir di luar layar, bukan display none');
assert.ok(!/#view-akun\.hidden \{[^}]*display: none/.test(css), 'panel tidak memakai display none yang membekukan guest');
assert.ok(mainJs.includes('autoHideMenuBar: true'), 'menu bar bawaan disembunyikan');
assert.ok(mainJs.includes('setMenuBarVisibility(false)'), 'menu bar dimatikan eksplisit');
// Redesign 1.0.38: tema terang konsep A, tiga mode tema, peran di bawah nama.
const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
assert.strictEqual(pkg.version, '1.0.86', 'versi 1.0.38');
assert.ok(css.includes('--bg: #f7f1e5'), 'tema Terang latar krem konsep A terpasang');
assert.ok(css.includes(':root[data-tema="gelap"]'), 'tema Gelap sekeluarga konsep A terpasang');
assert.ok(css.includes('.tema-pilih'), 'pilihan tema tampil di kaki sidebar');
for (const mode of ['terang', 'gelap', 'sistem']) {
  assert.ok(html.includes('data-tema-mode="' + mode + '"'), 'pilihan tema ' + mode + ' ada di UI');
}
assert.ok(appJs.includes("settings.temaMode"), 'mode tema tersimpan di settings.temaMode');
assert.ok(appJs.includes("prefers-color-scheme: dark"), 'mode Sistem mengikuti prefers-color-scheme');
assert.ok(appJs.includes("addEventListener('change', dengarTema)"), 'mode Sistem berubah otomatis saat tema OS berubah');
assert.ok(appJs.includes("state.settings.temaMode = 'sistem'"), 'bawaan mode tema Sistem');
assert.ok(appJs.includes('mc-who') && appJs.indexOf('mc-name') < appJs.indexOf('mc-role'), 'peran kartu akun tepat di bawah nama tampil');
assert.ok(appJs.includes('msg-who') && appJs.includes('msg-role'), 'peran feed grup di bawah nama pengirim');
assert.ok(appJs.includes('mention-who'), 'peran popup mention di bawah nama');
assert.ok(!/9router/i.test(appJs) && !/9router/i.test(html), 'preset 9Router tetap tidak ada');
for (const f of ['README.md', 'PANDUAN.md', 'RELEASE-NOTES-v1.0.38.md']) {
  const teks = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(teks.includes('Terang') && teks.includes('Gelap') && teks.includes('Sistem'), f + ' menyebut tiga mode tema');
  assert.ok(!teks.includes('\u2014') && !teks.includes('\u2013'), f + ' tanpa em dash dan en dash');
}
// Target Mac tersedia, Android pendamping dan QR pairing terpasang.
assert.ok(pkg.build.mac.target.includes('dmg'), 'target Mac dmg tersedia');
assert.ok(html.includes('Perangkat terhubung'), 'bagian Perangkat terhubung ada di Pengaturan');
assert.ok(html.includes('btn-sinkron-qr'), 'tombol QR pairing ada');
assert.ok(mainJs.includes('ServerSinkron'), 'server sinkron jalan di proses main');
for (const f of ['android/settings.gradle.kts', 'android/app/build.gradle.kts',
  'android/app/src/main/AndroidManifest.xml',
  'android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt',
  '.github/workflows/build-android.yml']) {
  assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f + ' ada');
}
console.log('SEMUA TES INSTALLER LOLOS: NSIS wizard per pengguna, pilihan folder, shortcut Desktop dan Start Menu bernama KumpulMuse, uninstaller terdaftar KumpulMuse, target portable terhapus, zip terpisah tegas di dokumen, tema terang konsep A dan tiga mode tema Terang Gelap Sistem terpasang, peran di bawah nama tampil, target Mac tersedia, Android pendamping dan QR pairing terpasang.');
