'use strict';
/* Uji logika pembaruan (1.0.38) dengan feed tiruan dan vault tiruan.
 * Token contoh di berkas ini hanya bahan uji, bukan token sungguhan. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../src/pembaruan');
const Gateway = require('../src/renderer/gateway');

// Versi lebih baru terdeteksi dari feed tiruan.
let hasil = P.keadaanDariFeed('1.0.38', { version: '1.0.39', releaseNotes: 'Catatan contoh.' });
assert.strictEqual(hasil.keadaan, 'tersedia');
assert.strictEqual(hasil.versiBaru, '1.0.39');
assert.strictEqual(hasil.catatan, 'Catatan contoh.');

// Versi sama dinyatakan terbaru. Versi feed lebih lama juga terbaru.
hasil = P.keadaanDariFeed('1.0.38', { version: 'v1.0.38' });
assert.strictEqual(hasil.keadaan, 'terbaru');
hasil = P.keadaanDariFeed('1.0.38', { version: '1.0.37' });
assert.strictEqual(hasil.keadaan, 'terbaru');
assert.strictEqual(P.bandingVersi('1.0.10', '1.0.9'), 1);
assert.strictEqual(P.keadaanDariFeed('1.0.38', null).keadaan, 'galat');
assert.strictEqual(P.keadaanDariFeed('1.0.38', {}).keadaan, 'galat');

// Catatan rilis bentuk daftar tetap terbaca.
assert.strictEqual(P.catatanTeks([{ note: 'Satu.' }, { note: 'Dua.' }]), 'Satu.\n\nDua.');

// Tanpa token pesannya jelas, menyebut repo privat dan token.
const tanpa = P.pesanButuhToken();
assert.strictEqual(tanpa.keadaan, 'butuh-token');
assert.ok(/privat/.test(tanpa.pesan) && /token GitHub/.test(tanpa.pesan));
assert.ok(!tanpa.pesan.includes('\u2014') && !tanpa.pesan.includes('\u2013'));

// Format yang bisa memasang sendiri: NSIS dan AppImage saja.
assert.strictEqual(P.dukungPasangOtomatis({ platform: 'win32', adaUninstaller: true }), true);
assert.strictEqual(P.dukungPasangOtomatis({ platform: 'win32', adaUninstaller: false }), false, 'zip Windows manual');
assert.strictEqual(P.dukungPasangOtomatis({ platform: 'linux', appImage: true }), true);
assert.strictEqual(P.dukungPasangOtomatis({ platform: 'linux', appImage: false }), false, 'deb manual');
assert.ok(/tidak bisa memasang pembaruan sendiri/.test(P.pesanFormatManual()));

// Progres unduhan terbaca.
const prog = P.formatProgres({ percent: 42.4, transferred: 52428800, total: 125829120 });
assert.strictEqual(prog.persen, 42);
assert.ok(prog.teks.includes('42%') && prog.teks.includes('50,0 MB'));

// Token tersimpan terenkripsi di vault, tidak bocor ke status atau berkas data.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-vault-'));
const safe = {
  tersedia: () => true,
  enkripsi: (teks) => Buffer.from('enk:' + Buffer.from(teks).toString('base64')),
  dekripsi: (buf) => Buffer.from(buf.toString().slice(4), 'base64').toString()
};
const vault = Gateway.buatVault(fs, path, dir, safe);
const tokenContoh = 'token-contoh-uji-bukan-asli';
vault.simpan('github-token-pembaruan', tokenContoh);
const status = vault.status('github-token-pembaruan');
assert.deepStrictEqual(status, { ada: true, terenkripsi: true });
assert.ok(!JSON.stringify(status).includes(tokenContoh), 'status untuk renderer tanpa token');
const isiVault = fs.readFileSync(path.join(dir, 'provider-keys.json'), 'utf8');
assert.ok(!isiVault.includes(tokenContoh), 'berkas vault tidak memuat token polos');
assert.strictEqual(vault.ambil('github-token-pembaruan'), tokenContoh);
vault.hapus('github-token-pembaruan');
assert.deepStrictEqual(vault.status('github-token-pembaruan'), { ada: false, terenkripsi: false });
fs.rmSync(dir, { recursive: true, force: true });

// Pemasangan di aplikasi: updater, IPC, halaman Pengaturan, workflow metadata.
const root = path.join(__dirname, '..');
const mainJs = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
const preloadJs = fs.readFileSync(path.join(root, 'src/preload.js'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'src/renderer/app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.ok(pkg.dependencies && pkg.dependencies['electron-updater'], 'electron-updater jadi dependensi');
assert.ok(pkg.build.publish && pkg.build.publish[0].provider === 'github', 'feed GitHub Releases terpasang');
assert.strictEqual(pkg.build.publish[0].repo, 'kumpulmuse');
assert.strictEqual(pkg.build.publish[0].private, true, 'repo privat dinyatakan apa adanya');
assert.ok(mainJs.includes("require('electron-updater')"), 'main memakai electron-updater');
assert.ok(mainJs.includes('autoDownload = false'), 'unduhan menunggu perintah pengguna');
assert.ok(mainJs.includes('pesanButuhToken'), 'tanpa token pesan jelas, bukan error mentah');
assert.ok(mainJs.includes('quitAndInstall'), 'pasang dan mulai ulang terpasang');
assert.ok(!/ghp_[A-Za-z0-9]/.test(mainJs + appJs + preloadJs), 'tidak ada token tertanam di kode');
for (const nama of ['updateStatus', 'updateCheck', 'updateDownload', 'updateInstall', 'updateSetToken', 'updateDeleteToken']) {
  assert.ok(preloadJs.includes(nama), 'preload membuka ' + nama);
}
assert.ok(!preloadJs.includes('updateGetToken'), 'renderer tidak pernah menerima token kembali');
assert.ok(html.includes('view-pengaturan'), 'halaman Pengaturan ada');
assert.ok(html.includes('Cek pembaruan') && html.includes('Unduh pembaruan') && html.includes('Pasang dan mulai ulang'), 'tombol pembaruan lengkap');
assert.ok(appJs.includes('renderPengaturan'), 'halaman Pengaturan dirender app.js');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/build-windows-linux.yml'), 'utf8');
assert.ok(workflow.includes('dist/latest.yml'), 'workflow mengunggah latest.yml Windows');
assert.ok(workflow.includes('dist/latest-linux.yml'), 'workflow mengunggah latest-linux.yml');
for (const f of ['README.md', 'PANDUAN.md']) {
  const teks = fs.readFileSync(path.join(root, f), 'utf8');
  assert.ok(f === 'PANDUAN.md' ? (/pembaruan/i.test(teks) && /token/i.test(teks)) : /lisensi MIT/i.test(teks), f + ' menjelaskan pembaruan atau lisensi');
  assert.ok(!teks.includes('\u2014') && !teks.includes('\u2013'), f + ' tanpa em dash dan en dash');
}
console.log('SEMUA TES PEMBARUAN LOLOS: feed tiruan versi baru dan versi sama, tanpa token pesan jelas, NSIS dan AppImage pasang otomatis, deb dan zip manual, progres terbaca, token terenkripsi di vault dan tidak bocor ke status renderer atau berkas, electron-updater feed GitHub privat, halaman Pengaturan lengkap, workflow mengunggah latest.yml dan latest-linux.yml.');
