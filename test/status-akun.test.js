'use strict';
/*
 * Uji status akun dan Still sending 1.0.58.
 *
 * Bukti lapangan Windows 1.0.57: Grup Tim jalan, balasan Ciora,
 * Elsa, dan Mate masuk terverifikasi, Pepper sedang menjawab
 * dengan panel ruang akun menampilkan Still sending. Status
 * sidebar Mate dan Elsa masih kuning Memuat akun, panel kanan
 * menampilkan kartu Memuat akun Mate dan Memuat akun Elsa.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const AkunMuat = require('../src/renderer/akun-muat');

const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
const relayJs = fs.readFileSync(path.join(__dirname, '../src/renderer/relay.js'), 'utf8');

function muatRelay() {
  const kotak = { window: {}, console, setTimeout, clearTimeout };
  vm.createContext(kotak);
  vm.runInContext(relayJs + '\n;window.__relay = Relay; window.__verify = verifySentScript;', kotak);
  return kotak.window;
}

function webviewTiruan(jawab) {
  const wv = {
    dataset: { mpReady: '1' },
    listeners: {},
    reloadCount: 0,
    inputEvents: [],
    addEventListener(jenis, fn) { (this.listeners[jenis] = this.listeners[jenis] || []).push(fn); },
    reload() { this.reloadCount += 1; },
    sendInputEvent(ev) { this.inputEvents.push(ev); },
    executeJavaScript(script) { return jawab(this, script); }
  };
  return wv;
}

const CALIB = { input: '#kolom', send: '#kirim', reply: '.balon' };
const isKeadaan = (s) => s.includes('/*mp-keadaan-kirim*/');
const isFill = (s) => s.includes('Kolom ketik tidak ditemukan');
const isClick = (s) => s.includes('Tombol kirim tidak ditemukan');
const isEnter = (s) => s.includes('/*mp-enter*/');
const isRect = (s) => s.includes('/*mp-rect*/');

(async () => {
  /* Balasan terverifikasi membuat titik hijau walau sidik jari
   * chat belum ada. */
  assert.strictEqual(
    AkunMuat.statusAkunDariSinyal({ fase: 'terhubung', muat: true, login: true, terkunci: false, terbuktiBalas: true }),
    'ok', 'balasan terverifikasi wajib titik hijau');
  assert.strictEqual(
    AkunMuat.labelStatusAkun({ fase: 'terhubung', muat: true, login: true, terbuktiBalas: true }),
    'Terhubung');

  /* Antrean: akun yang terbukti hidup keluar dari antrean tanpa
   * dimuat ulang. */
  const antre = AkunMuat.buatAntreanMuat({ jeda: 0, tidur: async () => {} });
  let lepas;
  const pertama = antre.tambah('akun-1', () => new Promise((resolve) => { lepas = resolve; }));
  const kedua = antre.tambah('akun-2', async () => 'tidak boleh dimuat');
  assert.strictEqual(antre.hapus('akun-2'), true, 'akun terbukti hidup keluar antrean');
  assert.strictEqual(await kedua, false);
  lepas(true);
  await pertama;

  const { __relay: Relay, __verify: verifySentScript } = muatRelay();

  /* Skrip verifikasi: composer kosong tetapi Still sending
   * tampil berarti belum terkirim. */
  const kotakHalaman = {
    document: {
      querySelector() { return { tagName: 'DIV', innerText: '', getBoundingClientRect: () => ({ width: 300, height: 40, bottom: 700 }) }; },
      querySelectorAll() { return []; },
      body: { innerText: 'halo, semuanya Still sending' }
    },
    window: {}
  };
  vm.createContext(kotakHalaman);
  assert.strictEqual(vm.runInContext(verifySentScript('#kolom', 'halo'), kotakHalaman), false,
    'Still sending tidak boleh terbaca terkirim');

  /* Still sending berubah terkirim: relay menunggu, status
   * menyebut Mengirim ke Pepper, klik hanya sekali, sesudah
   * itu balasan dipanen. */
  {
    let klik = 0;
    let enter = 0;
    let cekKeadaan = 0;
    const status = [];
    const urutan = [];
    const wv = webviewTiruan(async (w, script) => {
      if (isRect(script)) return { found: false };
      if (isFill(script)) { urutan.push('isi'); return { ok: true, value: 'halo, semuanya' }; }
      if (isClick(script)) { klik += 1; urutan.push('klik'); return { ok: true }; }
      if (isEnter(script)) { enter += 1; return { ok: true }; }
      if (isKeadaan(script)) {
        cekKeadaan += 1;
        if (cekKeadaan <= 3) return { masihMengirim: true, terkirim: false, diKolom: false, tampil: true };
        urutan.push('terkirim');
        return { masihMengirim: false, terkirim: true, diKolom: false, tampil: true };
      }
      return null;
    });
    await Relay.sendWithRetry(wv, CALIB, 'halo, semuanya', {
      nama: 'Pepper', verifyInterval: 5, kirimTimeout: 2000,
      onStatus: (teks) => status.push(teks)
    });
    urutan.push('panen');
    assert.strictEqual(klik, 1, 'Still sending tidak boleh diklik ulang');
    assert.strictEqual(enter, 0, 'Enter tidak boleh menyusul saat Still sending');
    assert.strictEqual(wv.reloadCount, 0);
    assert.ok(status.includes('Mengirim ke Pepper…'), 'status menyebut Mengirim ke Pepper');
    assert.ok(urutan.indexOf('terkirim') < urutan.indexOf('panen'), 'panen sesudah terkirim sungguhan');
  }

  /* Still sending melewati batas kirim: error jelas, tidak ada
   * muat ulang dan tidak ada kirim dobel. */
  {
    let isi = 0;
    let klik = 0;
    const wv = webviewTiruan(async (w, script) => {
      if (isRect(script)) return { found: false };
      if (isFill(script)) { isi += 1; return { ok: true, value: 'halo' }; }
      if (isClick(script)) { klik += 1; return { ok: true }; }
      if (isEnter(script)) return { ok: true };
      if (isKeadaan(script)) return { masihMengirim: true, terkirim: false, diKolom: false, tampil: true };
      return null;
    });
    let err = null;
    try {
      await Relay.sendWithRetry(wv, CALIB, 'halo', {
        nama: 'Pepper', verifyInterval: 5, kirimTimeout: 40
      });
    } catch (e) { err = e; }
    assert.ok(err && err.masihMengirim, 'batas kirim Still sending melempar tanda masihMengirim');
    assert.ok(/Still sending/.test(err.message) && /tidak dikirim ulang/.test(err.message),
      'pesan batas kirim jelas dan menyebut tidak kirim ulang');
    assert.strictEqual(isi, 1, 'pesan hanya diisi sekali');
    assert.strictEqual(klik, 1, 'tombol kirim hanya diklik sekali');
    assert.strictEqual(wv.reloadCount, 0, 'Still sending tidak memicu muat ulang');
  }

  /* Kewajiban sumber app.js. */
  assert.ok(appJs.includes("prev.fase === 'terhubung' && !masuk.paksaMuat"),
    'status Terhubung tidak boleh turun ke antre atau memuat');
  assert.ok(appJs.includes("antreMuatAkun.hapus('akun-' + m.id)"),
    'balasan masuk mengeluarkan akun dari antrean muat');
  assert.ok(appJs.includes('terbuktiBalas: true'), 'balasan masuk menandai terbuktiBalas');
  assert.ok(appJs.includes("ls.fase !== 'gangguan' && ls.fase !== 'terhubung'"),
    'did-start-loading tidak menurunkan akun Terhubung');
  assert.ok(appJs.includes('Promise.race([') && appJs.includes('segarkanStatusHidup(anggota)'),
    'pembacaan status antrean muat dibatasi waktu');
  assert.ok(appJs.includes("setLiveStatus(g.id, m.id, 'Mengirim ke ' + m.name + '…')"),
    'status grup menyebut Mengirim ke agent');
  assert.ok(appJs.includes("setLiveStatus(g.id, m.id, 'Menunggu balasan ' + m.name + '…')"),
    'status grup menyebut Menunggu balasan sesudah terkirim');
  assert.ok(appJs.includes('data-coba-lagi-grup'), 'kartu coba lagi grup tersedia');
  assert.ok(appJs.includes('async function ambilBalasanGrup('), 'coba lagi grup hanya memanen');
  assert.ok(relayJs.includes('async tungguTerkirim('), 'relay menunggu terkirim sungguhan');
  assert.ok(relayJs.includes('err.masihMengirim = true'), 'batas kirim bertanda masihMengirim');

  /* Status kartu (1.0.61): belum jelas terbaca memeriksa,
   * Belum login hanya dari formulir login terbukti, akun
   * yang sudah membalas tidak diturunkan. */
  assert.ok(appJs.includes("fase: 'memeriksa'"), 'keadaan belum jelas berstatus memeriksa');
  assert.ok(appJs.includes('prev.terbuktiBalas'), 'akun terbukti membalas dilindungi');
  assert.ok(appJs.includes('function statusKartuTeks(m)'), 'status kartu satu baris tersedia');

  console.log('TES STATUS AKUN 1.0.58 LOLOS: balasan terverifikasi titik hijau dan keluar antrean muat, status Terhubung tidak turun jadi Memuat akun, antrean selesai per akun dengan batas waktu, Still sending ditunggu sampai terkirim tanpa klik ulang, status Mengirim ke agent lalu Menunggu balasan, batas kirim memberi tombol coba lagi sebatas memanen tanpa kirim dobel.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
