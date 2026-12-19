'use strict';
/* Uji startup aman 1.0.57: layar muat dan pemulihan, log
 * renderer, migrasi data lama, berkas data rusak dicadangkan. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store, defaultData, FILE_NAME } = require('../src/store');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'src/renderer/app.js'), 'utf8');
const mainJs = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
const preloadJs = fs.readFileSync(path.join(root, 'src/preload.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/renderer/styles.css'), 'utf8');

/* Layar muat tampil sejak HTML pertama, pemulihan punya dua tombol. */
assert.ok(html.includes('id="layar-muat"'), 'layar muat ada');
assert.ok(html.includes('Memuat tim kamu'), 'teks layar muat ada');
assert.ok(html.includes('id="layar-pulih"'), 'layar pemulihan ada');
assert.ok(html.includes('id="btn-pulih-muat-ulang"'), 'tombol Muat ulang ada');
assert.ok(html.includes('id="btn-pulih-folder-data"'), 'tombol Buka folder data ada');
assert.ok(html.includes('Data lama kamu tidak dihapus'), 'pesan data aman ada');
assert.ok(css.includes('#layar-muat'), 'gaya layar muat ada');
assert.ok(html.includes('v1.0.86'), 'pil versi 1.0.61');

/* Startup dibungkus penangkap error dan memberi sinyal siap. */
assert.ok(appJs.includes('async function initUtama()'), 'init utama terpisah');
assert.ok(appJs.includes('tampilLayarPulih(err)'), 'error startup menampilkan pemulihan');
assert.ok(appJs.includes('window.api.appSiap()'), 'sinyal siap dikirim');
assert.ok(appJs.includes('catatErrorStartup'), 'error startup dicatat');
assert.ok(preloadJs.includes('appSiap'), 'preload appSiap');
assert.ok(preloadJs.includes('bukaFolderData'), 'preload bukaFolderData');
assert.ok(preloadJs.includes('catatErrorRenderer'), 'preload catatErrorRenderer');

/* Proses main: log, renderer mati, pengawas startup. */
assert.ok(mainJs.includes('renderer.log'), 'log renderer di folder data');
assert.ok(mainJs.includes('render-process-gone'), 'renderer mati ditangani');
assert.ok(mainJs.includes('did-fail-load'), 'halaman gagal dimuat ditangani');
assert.ok(appJs.includes('startup tidak siap dalam 25 detik'), 'pengawas startup renderer ada');
assert.ok(!mainJs.includes('setTimeout'), 'proses main tanpa timer startup');
assert.ok(mainJs.includes('dialogPulihJendela'), 'dialog pemulihan ada');

/* Normalisasi data lama bentuk tidak lengkap. */
assert.ok(appJs.includes('state.groups = [{ id: 1'), 'grup hilang dibuatkan');
assert.ok(appJs.includes('ringankanLampiran'), 'lampiran besar diringankan');
assert.ok(appJs.includes('LAMPIRAN_DATAURL_MAKS'), 'batas lampiran riwayat ada');

/* Store: berkas belum ada jadi data bawaan. */
function folderSementara() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kumpulmuse-startup-'));
}
{
  const dir = folderSementara();
  const store = new Store(dir);
  const data = store.load();
  assert.strictEqual(data.members.length, 5, 'data bawaan lima anggota');
  assert.ok(fs.existsSync(path.join(dir, FILE_NAME)), 'berkas data dibuat');
}

/* Store: data lama tanpa grup dan settings diperbaiki, isi dipertahankan. */
{
  const dir = folderSementara();
  const lama = defaultData();
  lama.members.push({ id: 6, name: 'CommandCode', role: 'Custom', kind: 'api', providerId: 'p1' });
  delete lama.groups;
  delete lama.settings;
  delete lama.calibrations;
  lama.privateChats = { 3: [{ id: 1, senderType: 'member', memberId: 3, body: 'halo' }] };
  fs.writeFileSync(path.join(dir, FILE_NAME), JSON.stringify(lama), 'utf8');
  const data = new Store(dir).load();
  assert.strictEqual(data.members.length, 6, 'anggota lama dipertahankan');
  assert.strictEqual(data.groups.length, 1, 'grup dibuatkan');
  assert.deepStrictEqual(data.groups[0].memberIds, [1, 2, 3, 4, 5, 6], 'grup berisi semua anggota');
  assert.ok(data.settings.museUrl, 'settings dibuatkan');
  assert.strictEqual(data.privateChats[3][0].body, 'halo', 'riwayat pribadi dipertahankan');
}

/* Store: berkas rusak dicadangkan, tidak ditimpa diam-diam. */
{
  const dir = folderSementara();
  fs.writeFileSync(path.join(dir, FILE_NAME), '{ini bukan json', 'utf8');
  const data = new Store(dir).load();
  assert.strictEqual(data.members.length, 5, 'data bawaan jalan sesudah berkas rusak');
  const cadangan = fs.readdirSync(dir).filter((n) => n.startsWith('kumpulmuse-data.rusak-'));
  assert.strictEqual(cadangan.length, 1, 'berkas rusak dicadangkan satu');
  assert.strictEqual(fs.readFileSync(path.join(dir, cadangan[0]), 'utf8'), '{ini bukan json', 'isi cadangan utuh');
}

/* Store: struktur asing juga dicadangkan. */
{
  const dir = folderSementara();
  fs.writeFileSync(path.join(dir, FILE_NAME), JSON.stringify({ halo: 'dunia' }), 'utf8');
  const data = new Store(dir).load();
  assert.strictEqual(data.members.length, 5, 'struktur asing jadi data bawaan');
  assert.strictEqual(fs.readdirSync(dir).filter((n) => n.startsWith('kumpulmuse-data.rusak-')).length, 1, 'struktur asing dicadangkan');
}

console.log('TES STARTUP 1.0.57 LOLOS: layar muat dan pemulihan tampil, error startup dicatat ke renderer.log, renderer mati dan startup macet dipulihkan, data lama tanpa grup diperbaiki, berkas rusak dicadangkan.');
