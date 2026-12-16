'use strict';
/*
 * Uji pemuatan ruang akun 1.0.51.
 *
 * Bukti lapangan Windows 1.0.51: panel Mate dan Nexa berisi teks
 * mentah AsyncSocketException SSL timeout, Pepper kembali ke
 * halaman login. Uji ini mengunci antrean muat berurutan, kartu
 * gangguan jaringan, percobaan ulang berjeda naik, status akun,
 * partisi sesi persisten, dan larangan muat ulang saat tema atau
 * chat dibuka.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const AkunMuat = require('../src/renderer/akun-muat');

const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
const mainJs = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');

(async () => {
  /* Antrean berjalan satu per satu dengan jeda antar akun. */
  const urutan = [];
  const jedaTerpakai = [];
  const antre = AkunMuat.buatAntreanMuat({
    jeda: 1200,
    tidur: async (ms) => { jedaTerpakai.push(ms); }
  });
  const tugas = (nama, lama) => async () => {
    urutan.push('mulai-' + nama);
    await new Promise((resolve) => setTimeout(resolve, lama));
    urutan.push('selesai-' + nama);
    return nama;
  };
  const hasil = await Promise.all([
    antre.tambah('akun-1', tugas('Mate', 25)),
    antre.tambah('akun-2', tugas('Nexa', 1)),
    antre.tambah('akun-3', tugas('Pepper', 1))
  ]);
  assert.deepStrictEqual(hasil, ['Mate', 'Nexa', 'Pepper']);
  assert.deepStrictEqual(urutan, [
    'mulai-Mate', 'selesai-Mate',
    'mulai-Nexa', 'selesai-Nexa',
    'mulai-Pepper', 'selesai-Pepper'
  ], 'webview akun wajib dimuat berurutan, tidak serentak');
  assert.deepStrictEqual(jedaTerpakai, [1200, 1200], 'jeda antar akun wajib dipakai');

  /* Kunci sama tidak menggandakan muatan. Prioritas memindahkan
   * akun yang dibuka pengguna ke depan antrean. */
  const urutanPrioritas = [];
  const antrePrioritas = AkunMuat.buatAntreanMuat({ jeda: 0, tidur: async () => {} });
  let lepasPertama;
  const pertama = antrePrioritas.tambah('akun-1', async () => {
    urutanPrioritas.push('Mate');
    await new Promise((resolve) => { lepasPertama = resolve; });
  });
  const kedua = antrePrioritas.tambah('akun-2', async () => { urutanPrioritas.push('Nexa'); });
  const ketiga = antrePrioritas.tambah('akun-3', async () => { urutanPrioritas.push('Pepper'); });
  const ketigaLagi = antrePrioritas.tambah('akun-3', async () => { urutanPrioritas.push('Pepper ganda'); }, { prioritas: true });
  assert.strictEqual(ketiga, ketigaLagi, 'akun yang sama tidak boleh dimuat dua kali dari antrean');
  lepasPertama();
  await Promise.all([pertama, kedua, ketiga]);
  assert.deepStrictEqual(urutanPrioritas, ['Mate', 'Pepper', 'Nexa']);

  /* Agent yang dihapus keluar dari antrean tanpa dimuat. */
  const antreHapus = AkunMuat.buatAntreanMuat({ jeda: 0, tidur: async () => {} });
  let lepasHapus;
  const jalan = antreHapus.tambah('akun-1', () => new Promise((resolve) => { lepasHapus = resolve; }));
  const menunggu = antreHapus.tambah('akun-2', async () => 'tidak boleh jalan');
  assert.strictEqual(antreHapus.hapus('akun-2'), true);
  assert.strictEqual(await menunggu, false);
  lepasHapus(true);
  await jalan;

  /* Error jaringan Chromium dan teks mentah dari tangkapan layar
   * menjadi gangguan jaringan. Subframe dan abort diabaikan. */
  assert.strictEqual(AkunMuat.klasifikasiGalatMuat({
    errorCode: -7, errorDescription: 'ERR_TIMED_OUT', isMainFrame: true
  }).jenis, 'jaringan');
  assert.strictEqual(AkunMuat.klasifikasiGalatMuat({
    errorCode: -107, errorDescription: 'ERR_SSL_PROTOCOL_ERROR', isMainFrame: true
  }).jenis, 'jaringan');
  assert.strictEqual(AkunMuat.klasifikasiGalatMuat({
    errorCode: -7, errorDescription: 'ERR_TIMED_OUT', isMainFrame: false
  }), null);
  assert.strictEqual(AkunMuat.klasifikasiGalatMuat({
    errorCode: -3, errorDescription: 'ERR_ABORTED', isMainFrame: true
  }), null);
  assert.strictEqual(AkunMuat.klasifikasiTeksHalaman(
    'AsyncSocketException: SSL connect timed out after 7998ms, type = Timed out'
  ).jenis, 'jaringan');
  assert.strictEqual(AkunMuat.klasifikasiTeksHalaman('Siap. Aku Pepper, bagian Visual dan produksi.'), null);

  /* Percobaan ulang terbatas dengan jeda naik. */
  assert.deepStrictEqual([1, 2, 3, 4].map((n) => AkunMuat.jedaPercobaanUlang(n)),
    [3000, 8000, 20000, null]);

  /* Status membedakan belum login, memuat, terhubung, gangguan. */
  assert.strictEqual(AkunMuat.labelStatusAkun({ fase: 'belum-login', muat: true }), 'Belum login');
  assert.strictEqual(AkunMuat.labelStatusAkun({ fase: 'antre' }), 'Memuat akun');
  assert.strictEqual(AkunMuat.labelStatusAkun({ fase: 'memuat' }), 'Memuat akun');
  assert.strictEqual(AkunMuat.labelStatusAkun({ fase: 'terhubung', muat: true, login: true }), 'Terhubung');
  assert.strictEqual(AkunMuat.labelStatusAkun({ fase: 'gangguan' }), 'Gangguan jaringan');
  assert.strictEqual(AkunMuat.statusAkunDariSinyal({ fase: 'gangguan', login: true }), 'gangguan');
  assert.ok(AkunMuat.pesanGangguanJaringan('Pepper').includes('Muat ulang akun'));
  assert.ok(!AkunMuat.pesanGangguanJaringan('Pepper').includes('AsyncSocketException'));

  /* Partisi sama sesudah mulai ulang tiruan. Status proses baru
   * mulai dari antre, nama partisi persisten tidak berubah. */
  assert.strictEqual(AkunMuat.partisiAkun(3), 'persist:mp-akun-3');
  assert.strictEqual(AkunMuat.partisiAkun(3), AkunMuat.partisiAkun(3));

  /* Kewajiban sumber app.js. */
  assert.ok(html.includes('<script src="akun-muat.js"></script>'), 'modul akun-muat wajib dimuat sebelum app');
  assert.ok(html.indexOf('akun-muat.js') < html.indexOf('<script src="app.js"></script>'));
  assert.ok(html.includes('id="btn-pribadi-muat-ulang"'), 'chat pribadi wajib punya tombol Muat ulang akun saat gangguan');
  assert.ok(appJs.includes("wv.addEventListener('did-fail-load'"), 'error muat webview wajib ditangani');
  assert.ok(appJs.includes('klasifikasiTeksHalaman'), 'teks error mentah wajib dikenali');
  assert.ok(appJs.includes('wv-status-kartu'), 'kartu gangguan wajib menutup teks error mentah');
  assert.ok(appJs.includes('data-muat-ulang-akun'), 'kartu gangguan wajib punya tombol muat ulang');
  assert.ok(appJs.includes('AkunMuat.partisiAkun(member.id)'), 'partisi persisten per akun wajib dipakai');
  assert.ok(appJs.includes("ensureWebview(m, { tunda: true });\n    mintaMuatAkun(m, false);"),
    'awal aplikasi wajib mengantre akun satu per satu');
  assert.ok(!appJs.includes('state.members.forEach((m) => { if (!isApiMember(m) && isCalibrated(m.id)) cekDiriAnggota(m); });'),
    'uji diri paralel saat aplikasi dibuka wajib hilang');
  assert.ok(appJs.includes('url !== state.settings.museUrl'),
    'simpan Pengaturan tanpa ganti alamat tidak boleh memuat ulang akun');
  assert.ok(!appJs.includes('Object.values(webviews).forEach((wv) => { try { wv.loadURL(url); }'),
    'ganti alamat tidak boleh memuat semua webview serentak');
  assert.ok(appJs.includes('errJaringan.gangguanJaringan = true'),
    'relay wajib membedakan gangguan jaringan');
  assert.ok(appJs.includes('AkunMuat.labelStatusAkun(liveStatus[m.id])'),
    'teks status sidebar wajib mengikuti keadaan akun');
  assert.ok(css.includes('.akun-dot.gangguan') && css.includes('.akun-dot.memuat'));
  assert.ok(css.includes('.wv-status-kartu'));

  const tema = appJs.slice(appJs.indexOf('function temaPilih(mode) {'), appJs.indexOf('\n}\n', appJs.indexOf('function temaPilih(mode) {')));
  assert.ok(!/ensureWebview|reload|loadURL|mintaMuatAkun/.test(tema),
    'ganti tema tidak boleh memuat ulang halaman akun');
  const pribadi = appJs.slice(appJs.indexOf('function openPribadi(id) {'), appJs.indexOf('\nfunction renderPribadiFeed()', appJs.indexOf('function openPribadi(id) {')));
  assert.ok(!/\.reload\(|loadURL/.test(pribadi), 'buka chat tidak boleh memuat ulang halaman akun');

  /* Sesi hanya dibersihkan pada hapus agent di proses main. */
  assert.strictEqual((mainJs.match(/clearStorageData/g) || []).length, 1);
  assert.strictEqual((mainJs.match(/clearCache/g) || []).length, 1);
  assert.ok(mainJs.includes("ipcMain.handle('akun:bersihkan-sesi'"));
  assert.ok(!appJs.includes('clearStorageData') && !appJs.includes('clearCache'));

  console.log('TES AKUN MUAT 1.0.51 LOLOS: antrean berurutan dengan jeda, prioritas akun dibuka, dedupe, hapus dari antrean, error SSL dan teks AsyncSocketException jadi gangguan jaringan, percobaan ulang 3 sampai 8 sampai 20 detik, status belum login memuat terhubung gangguan, partisi persisten, kartu muat ulang, tema dan buka chat tanpa muat ulang, sesi hanya dibersihkan saat hapus agent.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
