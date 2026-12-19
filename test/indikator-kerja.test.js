'use strict';
/*
 * Uji indikator agent sedang bekerja (1.0.65).
 *
 * Webview tiruan berstruktur muse.ai membuktikan keadaan
 * memikir, mengetik, memeriksa berkas, dan membuat video
 * terbaca dari indikator halaman, lalu hilang saat balasan
 * selesai dan berubah gagal saat batas waktu habis.
 * Pengelola indikator membuktikan urutan mulai bekerja,
 * banyak agent bersamaan, dan konteks pribadi serta grup.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const IndikatorKerja = require('../src/renderer/indikator-kerja');

const sandbox = { window: {}, setTimeout, clearTimeout, console };
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '../src/renderer/relay.js'), 'utf8'),
  sandbox
);
const Relay = sandbox.window.Relay;

let urutanEl = 0;
function el(tag, attrs, teks) {
  return {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    attrs: attrs || {},
    children: [],
    parentElement: null,
    innerText: teks || '',
    textContent: teks || '',
    disabled: false,
    readOnly: false,
    _urut: urutanEl++,
    getAttribute(n) { return this.attrs[n] === undefined ? null : this.attrs[n]; },
    getBoundingClientRect() { return { width: 420, height: 90, top: 100, bottom: 190 }; },
    contains(lain) { return lain === this || this.children.some((c) => c.contains(lain)); },
    compareDocumentPosition(lain) {
      if (lain === this) return 0;
      if (this.contains(lain)) return 16 | 4;
      if (lain.contains && lain.contains(this)) return 8 | 2;
      return lain._urut > this._urut ? 4 : 2;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    dispatchEvent() { return true; },
    focus() {}
  };
}

function buatWebview(teksAsisten) {
  urutanEl = 0;
  const bos = el('div', { 'data-message-item': '', 'data-message-role': 'user' }, 'kerjakan ya');
  const asisten = el('div',
    { 'data-message-item': '', 'data-message-role': 'assistant' }, teksAsisten);
  const composer = el('textarea', { id: 'composer', placeholder: 'Message' }, '');
  const documentPalsu = {
    body: el('body', {}, ''),
    querySelectorAll(sel) {
      if (sel.includes('data-message-role="assistant"')) return [asisten];
      if (sel.includes('textarea')) return [composer];
      if (sel.startsWith('div, article')) return [bos, asisten];
      return [];
    },
    querySelector(sel) {
      if (sel === '#composer') return composer;
      return this.querySelectorAll(sel)[0] || null;
    }
  };
  const webview = {
    dataset: { mpReady: '1' },
    addEventListener() {},
    sendInputEvent() {},
    executeJavaScript(script) {
      if (script.includes('/*mp-bangun*/')) return Promise.resolve({ ok: true });
      const konteks = {
        document: documentPalsu,
        window: {
          innerWidth: 800,
          innerHeight: 1000,
          location: { hostname: 'muse.ai', pathname: '/' },
          getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
          dispatchEvent() { return true; }
        },
        Event: class { constructor(type) { this.type = type; } },
        setTimeout,
        requestAnimationFrame(fn) { fn(); },
        CSS: { escape: (v) => String(v) },
        console
      };
      konteks.window.document = documentPalsu;
      return Promise.resolve(vm.runInNewContext(script, konteks));
    }
  };
  return { webview, asisten };
}

async function main() {
  const calib = {
    input: '#composer',
    send: '',
    reply: '[data-message-item][data-message-role="assistant"]'
  };

  /* Keadaan dari indikator halaman muse.ai. */
  const kasus = [
    ['Thinking...', 'memikir'],
    ['Typing...', 'mengetik'],
    ['Checking the document...', 'berkas'],
    ['Creating practice video...', 'video'],
    ['Generating image...', 'gambar']
  ];
  for (const [teks, jenis] of kasus) {
    const { webview } = buatWebview(teks);
    const panen = await Relay.panenAssistant(webview, 'kerjakan ya', false);
    assert.strictEqual(panen.bekerja, true, teks + ' terbaca bekerja');
    assert.strictEqual(panen.jenisKerja, jenis, teks + ' terbaca ' + jenis);
    const detail = await Relay.sedangMenjawabDetail(webview);
    assert.strictEqual(detail.bekerja, true, teks + ' detail bekerja');
    assert.strictEqual(detail.jenis, jenis, teks + ' terbaca detail ' + jenis);
  }

  /* Memikir lalu selesai: status berubah, balasan masuk,
   * indikator tidak lagi bekerja. */
  const selesai = buatWebview('Thinking...');
  const statusSelesai = [];
  setTimeout(() => {
    selesai.asisten.innerText = 'Selesai, ini hasilnya.';
    selesai.asisten.textContent = selesai.asisten.innerText;
  }, 90);
  const hasilSelesai = await Relay.waitReplyDetail(selesai.webview, calib, {
    baseline: '',
    timeout: 4000,
    interval: 10,
    sentText: 'kerjakan ya',
    beforeRows: ['kerjakan ya'],
    skipObserver: true,
    onStatus: (kode) => statusSelesai.push(kode)
  });
  assert.ok(statusSelesai.includes('sedang-bekerja-memikir'),
    'status memikir terkirim: ' + statusSelesai.join(','));
  assert.strictEqual(hasilSelesai.text, 'Selesai, ini hasilnya.');
  const detailSelesai = await Relay.sedangMenjawabDetail(selesai.webview);
  assert.strictEqual(detailSelesai.bekerja, false,
    'indikator hilang sesudah balasan selesai');
  assert.strictEqual(detailSelesai.jenis, '');

  /* Mengetik dari teks balasan yang masih berubah. */
  const mengetik = buatWebview('Hasilnya sedang disusun');
  const statusMengetik = [];
  let langkahMengetik = 0;
  const timerMengetik = setInterval(() => {
    langkahMengetik += 1;
    mengetik.asisten.innerText = langkahMengetik < 8
      ? 'Hasilnya sedang disusun ' + langkahMengetik
      : 'Hasilnya sedang disusun dengan rapi.';
    mengetik.asisten.textContent = mengetik.asisten.innerText;
    if (langkahMengetik >= 8) clearInterval(timerMengetik);
  }, 15);
  const hasilMengetik = await Relay.waitReplyDetail(mengetik.webview, calib, {
    baseline: '',
    timeout: 4000,
    interval: 40,
    sentText: 'kerjakan ya',
    beforeRows: ['kerjakan ya'],
    skipObserver: true,
    onStatus: (kode) => statusMengetik.push(kode)
  });
  assert.ok(statusMengetik.includes('sedang-bekerja-mengetik'),
    'teks berubah terbaca mengetik: ' + statusMengetik.join(','));
  assert.strictEqual(hasilMengetik.text, 'Hasilnya sedang disusun dengan rapi.');

  /* Batas waktu habis selagi memikir: panen kembali kosong,
   * pemanggil mengubah indikator jadi pesan gagal. */
  const gagal = buatWebview('Thinking...');
  const statusGagal = [];
  const hasilGagal = await Relay.waitReplyDetail(gagal.webview, calib, {
    baseline: '',
    timeout: 260,
    interval: 10,
    sentText: 'kerjakan ya',
    beforeRows: ['kerjakan ya'],
    skipObserver: true,
    onStatus: (kode) => statusGagal.push(kode)
  });
  assert.strictEqual(hasilGagal, null, 'batas waktu habis tanpa balasan');
  assert.ok(statusGagal.includes('sedang-bekerja-memikir'));

  /* Pengelola: banyak agent, urutan mulai, konteks terpisah,
   * keadaan berubah tanpa menggeser urutan, gagal jelas. */
  const pengelola = IndikatorKerja.buatPengelola();
  pengelola.tetapkan({
    konteks: 'grup:1', groupId: 1, memberId: 2, nama: 'Pepper',
    keadaan: 'memikir', sekarang: 1000
  });
  pengelola.tetapkan({
    konteks: 'grup:1', groupId: 1, memberId: 3, nama: 'Elsa',
    keadaan: 'memeriksa-berkas', sekarang: 1100
  });
  pengelola.tetapkan({
    konteks: 'pribadi', memberId: 2, nama: 'Pepper',
    keadaan: 'membuat-video', sekarang: 1200
  });
  pengelola.tetapkan({
    konteks: 'grup:1', groupId: 1, memberId: 2, nama: 'Pepper',
    keadaan: 'mengetik', sekarang: 2000
  });
  assert.deepStrictEqual(
    pengelola.daftar({ groupId: 1 }).map((x) => [x.nama, x.keadaan]),
    [['Pepper', 'mengetik'], ['Elsa', 'memeriksa-berkas']],
    'dua agent grup tampil urut mulai bekerja');
  assert.strictEqual(pengelola.utama(2).keadaan, 'mengetik',
    'keadaan utama sidebar dari pekerjaan paling awal');
  assert.strictEqual(
    IndikatorKerja.keadaanDariStatus('Pepper sedang mencari balasan…'),
    'mencari-balasan');
  assert.strictEqual(
    IndikatorKerja.keadaanDariStatus('Elsa sedang memeriksa berkas…'),
    'memeriksa-berkas');
  pengelola.hapus('grup:1', 2);
  assert.strictEqual(pengelola.utama(2).keadaan, 'membuat-video',
    'balasan grup masuk menghapus indikator grup, pribadi tetap jalan');
  const entriGagal = pengelola.gagal({
    konteks: 'grup:1', groupId: 1, memberId: 3, nama: 'Elsa', sekarang: 3000
  });
  assert.strictEqual(entriGagal.keadaan, 'gagal');
  assert.ok(/gagal menjawab sampai batas waktu/.test(entriGagal.teks),
    'pesan gagal menyebut batas waktu');
  pengelola.hapusAgent(2, true);
  assert.strictEqual(pengelola.utama(2), null, 'selesai menghapus indikator aktif');

  /* Pemasangan desktop dan Android. */
  const akar = path.join(__dirname, '..');
  const appJs = fs.readFileSync(path.join(akar, 'src/renderer/app.js'), 'utf8');
  const html = fs.readFileSync(path.join(akar, 'src/renderer/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(akar, 'src/renderer/styles.css'), 'utf8');
  const android = fs.readFileSync(path.join(
    akar, 'android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'), 'utf8');
  assert.ok(html.includes('<script src="indikator-kerja.js"></script>'));
  assert.ok(appJs.includes('indikatorKerjaHtml(m, entri)'),
    'gelembung indikator dirender chat pribadi dan grup');
  assert.ok(appJs.includes("indikatorKerja.daftar({ konteks: 'pribadi', memberId: m.id })"));
  assert.ok(appJs.includes('indikatorKerja.daftar({ groupId: currentGroupId })'));
  assert.ok(appJs.includes('titik-berdenyut'), 'sidebar dan Beranda titik berdenyut');
  assert.ok(appJs.includes('indikatorKerja: indikatorKerja.daftar()'),
    'snapshot desktop membawa indikator ke Android');
  assert.ok(appJs.includes('tandaiIndikatorGagal'),
    'batas waktu mengubah indikator jadi pesan gagal');
  assert.ok(css.includes('.tiga-titik i') && css.includes('@keyframes titik-kerja'),
    'tiga titik bergerak di gelembung');
  assert.ok(android.includes('optJSONArray("indikatorKerja")'),
    'Android membaca indikator snapshot');
  assert.ok(android.includes('gelembungIndikatorKerja'),
    'Android menampilkan gelembung indikator');
  assert.ok(android.includes('barisStatusKerja'),
    'Android kartu agent menampilkan keadaan bekerja');

  console.log('indikator-kerja.test.js lulus');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
