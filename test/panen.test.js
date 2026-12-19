'use strict';
/*
 * Uji panen balasan 1.0.51. Bukti lapangan Windows 1.0.49:
 * pesan "halo" terkirim ke Pepper dan Pepper membalas di panel
 * ruang akun, tetapi balasan tidak masuk chat pribadi dan
 * status tetap "Mencari kolom chat Muse Pepper."
 *
 * Akar yang dikunci uji ini:
 * 1. Kalibrasi otomatis menyimpan pemilih balasan generik,
 *    bukan jalur unik node lama.
 * 2. Panen assistant langsung mengambil pesan assistant
 *    terakhir sesudah pesan Bos yang baru dikirim, menunggu
 *    streaming selesai, dan tidak mengambil balasan lama.
 * 3. Status berubah mencari balasan, kegagalan panen sesudah
 *    kirim terbukti memberi tombol Ambil balasan terakhir.
 * 4. Halaman login terbaca belum login.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {}, setTimeout, clearTimeout, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/renderer/relay.js'), 'utf8'), sandbox);
const Relay = sandbox.window.Relay;
assert.strictEqual(typeof Relay.panenAssistant, 'function', 'Relay.panenAssistant harus ada (1.0.51)');
assert.strictEqual(typeof Relay.cekLogin, 'function', 'Relay.cekLogin harus ada (1.0.51)');

/* Dokumen palsu berstruktur muse.ai: balon pengguna dan
 * assistant berurutan, composer di bawah. */
function buatDokumen() {
  let urutan = 0;
  function el(tag, attrs, teks, rect) {
    const e = {
      nodeType: 1, tagName: tag.toUpperCase(), attrs: attrs || {},
      id: (attrs && attrs.id) || '', children: [], parentElement: null,
      innerText: teks || '', textContent: teks || '',
      disabled: false, readOnly: false, _urut: urutan++,
      getAttribute(n) { return this.attrs[n] === undefined ? null : this.attrs[n]; },
      getBoundingClientRect() { return rect || { width: 420, height: 60, top: 200 }; },
      contains(lain) { return lain === this || this.children.some((c) => c.contains(lain)); },
      compareDocumentPosition(lain) {
        if (lain === this) return 0;
        if (this.contains(lain)) return 16 | 4;
        if (lain.contains && lain.contains(this)) return 8 | 2;
        return lain._urut > this._urut ? 4 : 2;
      },
      querySelectorAll() { return []; }
    };
    return e;
  }
  const body = el('body', {}, '');
  const lamaBos = el('div', { 'data-message-item': '', 'data-message-role': 'user' }, 'halo');
  const lamaAsisten = el('div', { 'data-message-item': '', 'data-message-role': 'assistant' }, 'Halo juga, ini balasan lama.');
  const composer = el('textarea', { id: 'composer', placeholder: 'Message Muse' }, '', { width: 640, height: 48, top: 640 });
  const kirim = el('button', { 'aria-label': 'Send message' }, 'Send', { width: 40, height: 40, top: 640 });
  const wadah = el('div', {}, '');
  wadah.children = [composer, kirim];
  composer.parentElement = wadah; kirim.parentElement = wadah;
  body.children = [lamaBos, lamaAsisten, wadah];
  [lamaBos, lamaAsisten, wadah].forEach((c) => { c.parentElement = body; });
  const semua = [body, lamaBos, lamaAsisten, wadah, composer, kirim];
  function cocok(e, sel) {
    return sel.split(',').some((bagian) => {
      const s = bagian.trim();
      if (s.startsWith('main ')) return cocok(e, s.slice(5));
      const m = s.match(/^([a-z]+)?((?:\[[^\]]+\])*)$/i);
      if (!m) return false;
      if (m[1] && e.tagName !== m[1].toUpperCase()) return false;
      const attrs = m[2].match(/\[[^\]]+\]/g) || [];
      return attrs.every((a) => {
        const am = a.match(/^\[([a-z-]+)(?:([*^$]?=)"([^"]*)"( i)?)?\]$/i);
        if (!am) return false;
        const v = e.attrs[am[1]];
        if (v === undefined) return false;
        if (am[2] === '*=') return String(v).toLowerCase().includes(am[3].toLowerCase());
        if (am[2] === '=') return String(v) === am[3];
        return true;
      });
    });
  }
  const documentPalsu = {
    body,
    querySelectorAll(sel) { return semua.filter((e) => cocok(e, sel)); },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  };
  return { el, body, lamaBos, lamaAsisten, composer, kirim, wadah, semua, documentPalsu };
}

function webviewDari(dok, opsi) {
  const o = opsi || {};
  return {
    dataset: { mpReady: '1' },
    addEventListener() {},
    sendInputEvent() {},
    executeJavaScript(script) {
      if (script.includes('/*mp-menjawab*/')) return Promise.resolve(!!o.menjawab());
      if (script.includes('/*mp-bangun*/')) return Promise.resolve({ ok: true });
      if (!script.includes('/*mp-panen-assistant*/') &&
          !script.includes('/*mp-temukan*/') &&
          !script.includes('/*mp-cek-login*/')) {
        if (script.includes('MutationObserver') || script.includes('mp-observer')) return Promise.resolve({ ok: true, watched: 'daftar' });
        return Promise.resolve({ rows: [] });
      }
      const konteks = {
        document: dok.documentPalsu,
        window: {
          innerWidth: 800, innerHeight: 720,
          location: { hostname: 'muse.ai', pathname: o.jalur || '/' },
          getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
          dispatchEvent() { return true; }
        },
        Event: class { constructor(type) { this.type = type; } },
        requestAnimationFrame(fn) { fn(); },
        CSS: { escape: (v) => String(v) },
        console
      };
      konteks.window.document = dok.documentPalsu;
      return Promise.resolve(vm.runInNewContext(script, konteks));
    }
  };
}

async function main() {
  const calib = { input: '#composer', send: '', reply: '[data-message-item][data-message-role="assistant"]' };

  /* 1. Kalibrasi otomatis: pemilih balasan generik. */
  const dok1 = buatDokumen();
  const temu = await Relay.temukanKalibrasi(webviewDari(dok1, { menjawab: () => false }), { timeout: 1000, interval: 5 });
  assert.ok(temu, 'kalibrasi otomatis harus ketemu');
  assert.strictEqual(temu.reply, '[data-message-item][data-message-role="assistant"]',
    'reply wajib pemilih generik, bukan jalur node lama: ' + temu.reply);

  /* 2. Balasan lama tidak terambil: kiriman baru belum dibalas. */
  const dok2 = buatDokumen();
  const bosBaru = dok2.el('div', { 'data-message-item': '', 'data-message-role': 'user' }, 'halo');
  bosBaru.parentElement = dok2.body;
  dok2.body.children.splice(2, 0, bosBaru);
  dok2.semua.splice(3, 0, bosBaru);
  const panenKosong = await Relay.panenAssistant(webviewDari(dok2, { menjawab: () => false }), 'halo');
  assert.strictEqual(panenKosong.text, '', 'balasan lama sebelum kiriman baru tidak boleh terambil');

  /* 3. Streaming: balasan baru sesudah kiriman dipanen utuh. */
  const dok3 = buatDokumen();
  const bos3 = dok3.el('div', { 'data-message-item': '', 'data-message-role': 'user' }, 'halo, pepper');
  const asisten3 = dok3.el('div', { 'data-message-item': '', 'data-message-role': 'assistant' }, 'Siap! Aku Pepper,');
  bos3.parentElement = dok3.body; asisten3.parentElement = dok3.body;
  dok3.body.children.splice(2, 0, bos3, asisten3);
  dok3.semua.splice(3, 0, bos3, asisten3);
  let streaming = true;
  const wv3 = webviewDari(dok3, { menjawab: () => streaming });
  setTimeout(() => {
    asisten3.innerText = 'Siap! Aku Pepper, bagian Visual & produksi. Santai, singkat, Bahasa Indonesia.';
    asisten3.textContent = asisten3.innerText;
    streaming = false;
  }, 60);
  const status = [];
  const balasan = await Relay.waitReply(wv3, calib, {
    baseline: 'Halo juga, ini balasan lama.', timeout: 5000, interval: 20,
    sentText: 'halo, pepper', beforeRows: ['halo', 'Halo juga, ini balasan lama.'],
    onStatus: (t) => status.push(t)
  });
  assert.strictEqual(balasan, 'Siap! Aku Pepper, bagian Visual & produksi. Santai, singkat, Bahasa Indonesia.',
    'balasan assistant baru harus terpanen utuh sesudah streaming');
  assert.ok(status.includes('mencari-balasan'), 'status mencari balasan harus dikabarkan');

  /* 4. Halaman login terbaca belum login, email bukan composer. */
  const dok4 = buatDokumen();
  dok4.body.innerText = 'Muse, AI that shops for you. Log in or create an account. Mobile number or email.';
  dok4.composer.tagName = 'INPUT';
  dok4.composer.attrs = { type: 'email', placeholder: 'Mobile number or email' };
  // Halaman login sungguhan tidak membawa node percakapan.
  dok4.semua.splice(1, 2);
  dok4.body.children.splice(0, 2);
  const cek = await Relay.cekLogin(webviewDari(dok4, { menjawab: () => false }));
  assert.strictEqual(cek.halamanLogin, true, 'halaman login harus terbaca');
  assert.strictEqual(cek.login, false, 'halaman login bukan keadaan login');
  const temuLogin = await Relay.temukanKalibrasi(webviewDari(dok4, { menjawab: () => false }), { timeout: 60, interval: 5 });
  assert.strictEqual(temuLogin, null, 'kolom email halaman login tidak boleh jadi composer');

  /* 5. Regresi sumber app.js. */
  const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  const pribadi = appJs.slice(appJs.indexOf('async function kirimPribadi('), appJs.indexOf('/* ================= Sinkron perangkat Android'));
  assert.ok(pribadi.includes("status.textContent = 'Mencari balasan ' + m.name + '.';"),
    'status sesudah kirim wajib mencari balasan');
  assert.ok(pribadi.includes('snapPersona.rows'), 'persona wajib membawa snapshot sebelum kirim');
  assert.ok(pribadi.includes('state.privatePending'), 'panen gagal wajib menyimpan keadaan tertunda');
  assert.ok(appJs.includes('Ambil balasan terakhir'), 'tombol Ambil balasan terakhir harus ada');
  assert.ok(appJs.includes('async function ambilBalasanTerakhir('), 'panen ulang tanpa kirim ulang harus ada');
  assert.ok(appJs.includes('Belum login di muse.ai. Buka ruang akunnya dan login dulu.'),
    'status belum login harus tampil di Beranda dan sidebar');
  assert.ok(appJs.includes('Relay.cekLogin(wv)'), 'status hidup membaca keadaan login halaman');

  console.log('TES PANEN 1.0.51 LOLOS: pemilih balasan generik, balasan lama tidak terambil ulang, balasan assistant baru terpanen utuh sesudah streaming, status mencari balasan, halaman login terbaca belum login, tombol Ambil balasan terakhir untuk panen ulang tanpa kirim ulang.');
}

main().catch((err) => { console.error(err); process.exit(1); });
