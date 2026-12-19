'use strict';
/*
 * Uji regresi 1.0.49: akun Muse yang baru dihubungkan belum
 * punya kalibrasi. Bukti lapangan Windows 1.0.48, Robby
 * mengirim "halo, pepper" ke Pepper dan feed menampilkan
 * "Pesan pribadi gagal: Cannot read properties of null
 * (reading 'input')".
 *
 * Uji ini membuktikan:
 * 1. calib null tidak pernah melempar TypeError teknis di
 *    seluruh jalur relay, errornya manusiawi dan menyebut
 *    langkah membuka ruang akun.
 * 2. temukanKalibrasi menunggu halaman selesai dimuat dan
 *    composer muncul, lalu mengembalikan kalibrasi otomatis.
 * 3. Halaman yang belum siap atau masih halaman login
 *    menghasilkan null dengan jujur, bukan throw.
 * 4. Skrip penemuan composer menemukan textarea, tombol
 *    kirim, dan balon balasan di dokumen palsu.
 * 5. Kalibrasi otomatis hasil penemuan bisa langsung dipakai
 *    sendWithRetry, jalur kirim yang sama untuk grup dan
 *    chat pribadi.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {}, setTimeout, clearTimeout, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/renderer/relay.js'), 'utf8'), sandbox);
const Relay = sandbox.window.Relay;
assert.ok(Relay, 'relay.js harus mengekspor window.Relay');
assert.strictEqual(typeof Relay.temukanKalibrasi, 'function', 'Relay.temukanKalibrasi harus ada (1.0.49)');
assert.strictEqual(typeof Relay.calibSiap, 'function', 'Relay.calibSiap harus ada (1.0.49)');

function fakeWebview(execute) {
  const wv = {
    dataset: { mpReady: '1' },
    listeners: {},
    reloadCount: 0,
    inputEvents: [],
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
    reload() {
      this.reloadCount += 1;
      setTimeout(() => {
        this.dataset.mpReady = '1';
        (this.listeners['dom-ready'] || []).forEach((fn) => fn());
      }, 5);
    },
    sendInputEvent(ev) { this.inputEvents.push(ev); },
    executeJavaScript(script) { return execute(this, script); }
  };
  return wv;
}
const isTemukan = (s) => s.includes('/*mp-temukan*/');
const isProbe = (s) => s.includes('/*mp-probe*/');
const isEnter = (s) => s.includes('/*mp-enter*/');
const isVerify = (s) => s.includes('/*mp-verify*/');
const isFill = (s) => s.includes('Kolom ketik tidak ditemukan');

async function main() {
  /* ---------- 1. calib null: tidak ada TypeError teknis ---------- */
  const wvKosong = fakeWebview(() => { throw new Error('guest belum siap'); });
  assert.strictEqual(Relay.calibSiap(null), false);
  assert.strictEqual(Relay.calibSiap({}), false);
  assert.strictEqual(Relay.calibSiap({ input: '#a' }), false);
  assert.strictEqual(Relay.calibSiap({ input: '#a', reply: '.b' }), true);
  assert.strictEqual(await Relay.probeInput(wvKosong, null), false);
  assert.strictEqual(await Relay.waitForInput(wvKosong, null, { timeout: 30, interval: 5 }), false);
  assert.strictEqual(await Relay.probeReplyKind(wvKosong, null), 'none');
  const baselineKosong = await Relay.readBaseline(wvKosong, null);
  assert.strictEqual(baselineKosong.text, '');
  assert.strictEqual(baselineKosong.nodeKey, '');
  const snap = await Relay.snapshotRows(wvKosong, null);
  assert.strictEqual(snap.rows.length, 0, 'snapshot calib null harus kosong, bukan throw');
  assert.strictEqual((await Relay.installObserver(wvKosong, null)).ok, false);
  assert.strictEqual(await Relay.waitReply(wvKosong, null, { timeout: 30 }), null);
  await Relay.pressEnter(wvKosong, null);
  assert.strictEqual(wvKosong.inputEvents.length, 0, 'pressEnter calib null tidak boleh mengirim input buta');
  for (const kirim of [
    () => Relay.sendMessage(wvKosong, null, 'halo, pepper', { nama: 'Pepper' }),
    () => Relay.sendWithRetry(wvKosong, null, 'halo, pepper', { nama: 'Pepper' })
  ]) {
    let err = null;
    try { await kirim(); } catch (e) { err = e; }
    assert.ok(err, 'kirim calib null harus gagal dengan error');
    assert.ok(!/Cannot read properties/.test(err.message), 'error tidak boleh teknis: ' + err.message);
    assert.ok(err.message.includes('Buka ruang akun Pepper'), 'error menyebut langkah membuka ruang akun: ' + err.message);
    assert.ok(err.message.includes('halaman chat Muse tampil'), 'error menyebut halaman chat harus tampil: ' + err.message);
  }

  /* ---------- 2. temukanKalibrasi menunggu composer muncul ---------- */
  let percobaan = 0;
  const wvLambat = fakeWebview((wv, script) => {
    if (isTemukan(script)) {
      percobaan += 1;
      if (percobaan === 1) throw new Error('GUEST_VIEW_MANAGER_CALL: Script failed to execute');
      if (percobaan === 2) return { ok: false, error: 'composer tidak ditemukan' };
      return { ok: true, input: '#composer', send: '#kirim', reply: '.balon' };
    }
    return null;
  });
  const temu = await Relay.temukanKalibrasi(wvLambat, { timeout: 2000, interval: 5 });
  assert.ok(temu, 'kalibrasi otomatis harus ketemu sesudah composer muncul');
  assert.strictEqual(temu.input, '#composer');
  assert.strictEqual(temu.send, '#kirim');
  assert.strictEqual(temu.reply, '.balon');
  assert.strictEqual(temu.otomatis, true);
  assert.ok(percobaan >= 3, 'penemuan harus polling, bukan sekali cek');

  /* ---------- 3. halaman belum siap: null jujur ---------- */
  const wvLogin = fakeWebview((wv, script) => {
    if (isTemukan(script)) return { ok: false, error: 'composer tidak ditemukan' };
    return null;
  });
  assert.strictEqual(await Relay.temukanKalibrasi(wvLogin, { timeout: 40, interval: 5 }), null);

  /* ---------- 4. skrip penemuan di dokumen palsu ---------- */
  const relayJs = fs.readFileSync(path.join(__dirname, '../src/renderer/relay.js'), 'utf8');
  const mulai = relayJs.indexOf('function temukanComposerScript()');
  const selesai = relayJs.indexOf('\nconst Relay = {');
  assert.ok(mulai > 0 && selesai > mulai, 'temukanComposerScript harus ada');
  const sumberSkrip = relayJs.slice(mulai, selesai);

  function elemen(tag, attrs, teks) {
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      id: (attrs && attrs.id) || '',
      children: [],
      parentElement: null,
      innerText: teks || '',
      textContent: teks || '',
      disabled: false,
      readOnly: false,
      getAttribute(nama) { return (attrs && attrs[nama]) || null; },
      getBoundingClientRect() { return { width: 420, height: 48, top: 640 }; },
      contains(lain) { return lain === el; },
      querySelectorAll(sel) {
        if (sel.indexOf('button') !== -1) return el.children.filter((c) => c.tagName === 'BUTTON');
        return [];
      }
    };
    return el;
  }
  const textarea = elemen('textarea', { id: 'composer', placeholder: 'Tulis pesan untuk Muse' });
  const tombol = elemen('button', { 'aria-label': 'Kirim pesan' }, 'Kirim');
  const balon = elemen('article', {}, 'Halo, aku siap membantu.');
  const wadah = elemen('div', {});
  wadah.children = [textarea, tombol];
  textarea.parentElement = wadah;
  tombol.parentElement = wadah;
  const body = elemen('body', {});
  body.children = [balon, wadah];
  balon.parentElement = body;
  wadah.parentElement = body;
  const dokumenPalsu = {
    body,
    querySelectorAll(sel) {
      if (sel === 'textarea') return [textarea];
      if (sel === '#composer') return [textarea];
      if (sel === 'button, [role="button"]') return [tombol];
      if (sel === 'article') return [balon];
      return [];
    }
  };
  const kotak = {
    document: dokumenPalsu,
    window: { innerHeight: 800, getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) },
    CSS: { escape: (t) => String(t) },
    console
  };
  vm.createContext(kotak);
  vm.runInContext(sumberSkrip + '\nthis.__skrip = temukanComposerScript();', kotak);
  const hasilDom = vm.runInContext(kotak.__skrip, kotak);
  assert.strictEqual(hasilDom.ok, true, 'penemuan composer di dokumen palsu harus berhasil');
  assert.strictEqual(hasilDom.input, '#composer');
  assert.ok(hasilDom.send, 'tombol kirim harus ketemu');
  assert.ok(hasilDom.reply, 'balon balasan harus ketemu');

  /* ---------- 5. kalibrasi otomatis langsung bisa mengirim ---------- */
  const wvKirim = fakeWebview((wv, script) => {
    if (isTemukan(script)) return { ok: true, input: '#composer', send: '#kirim', reply: '.balon' };
    if (isProbe(script)) return true;
    if (isFill(script)) return { ok: true, value: 'halo, pepper' };
    if (isEnter(script)) return { ok: true };
    if (isVerify(script)) return true;
    return null;
  });
  const calibOtomatis = await Relay.temukanKalibrasi(wvKirim, { timeout: 1000, interval: 5 });
  await Relay.sendWithRetry(wvKirim, calibOtomatis, 'halo, pepper', { nama: 'Pepper' });
  assert.ok(wvKirim.inputEvents.length >= 2, 'Enter tepercaya harus terkirim');

  /* ---------- 6. regresi sumber app.js ---------- */
  const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  assert.ok(appJs.includes('async function siapkanRelay('), 'app.js harus punya siapkanRelay (1.0.49)');
  assert.ok(appJs.includes('openMember(m.id);'), 'siapkanRelay membuka ruang akun otomatis bila composer tidak ditemukan');
  assert.ok(appJs.includes('Relay.pesanComposerTidakDitemukan(m.name)'), 'error siapkanRelay harus manusiawi');
  const pribadi = appJs.slice(appJs.indexOf('async function kirimPribadi('), appJs.indexOf('/* ================= Sinkron perangkat Android'));
  assert.ok(pribadi.includes('await siapkanRelay(m,'), 'chat pribadi wajib lewat siapkanRelay');
  assert.ok(!pribadi.includes('calibOf(m.id)'), 'chat pribadi tidak boleh lagi membaca calib mentah yang bisa null');
  const grup = appJs.slice(appJs.indexOf('async function kirimGrup('), appJs.indexOf('async function jalankanRondeDiskusi('));
  assert.ok(grup.includes('await siapkanRelay(m,'), 'chat grup wajib lewat jalur persiapan yang sama');
  assert.ok(!appJs.includes('calib.input'), 'app.js tidak boleh mengakses calib.input langsung');

  console.log('TES RELAY SIAP 1.0.49 LOLOS: calib null tidak melempar TypeError teknis, error manusiawi menyebut buka ruang akun dan halaman chat Muse, temukanKalibrasi menunggu composer muncul dan menyerah jujur di halaman belum siap, skrip penemuan menemukan textarea tombol kirim dan balon balasan, kalibrasi otomatis langsung bisa mengirim lewat sendWithRetry, chat pribadi dan grup memakai siapkanRelay yang sama.');
}

main().catch((err) => { console.error(err); process.exit(1); });

/* Struktur composer muse.ai: contenteditable ProseMirror paling
 * bawah, textarea pencarian di atas, tombol kirim aria-label
 * Send, balasan data-message-item role assistant. */
/* Panel tersembunyi (1.0.74): composer muncul terlambat
 * sesudah halaman kosong dimuat ulang sekali. */
async function ujiPanelTersembunyi() {
  let putaran = 0;
  const wv = fakeWebview((self, script) => {
    if (isTemukan(script)) {
      putaran += 1;
      if (self.reloadCount === 0) {
        return { ok: false, error: 'composer tidak ditemukan', login: false, onMuse: true, kosong: true };
      }
      if (putaran < 4) return { ok: false, login: false, onMuse: true, kosong: false };
      return { ok: true, input: 'textarea', send: '', reply: 'article', login: false, onMuse: true };
    }
    return { ok: true };
  });
  const calib = await Relay.temukanKalibrasi(wv, { timeout: 5000, interval: 10 });
  assert.ok(calib, 'composer terlambat tetap ketemu');
  assert.strictEqual(wv.reloadCount, 1, 'halaman kosong dimuat ulang tepat sekali');
}

async function ujiStrukturMuse() {
  function elMuse(tag, attrs, rect, text) {
    const el = {
      tagName: tag, nodeType: 1, attrs: attrs || {}, children: [], parentElement: null,
      disabled: false, readOnly: false, value: '', textContent: text || '',
      innerText: text || '', title: '',
      getBoundingClientRect: () => rect,
      getAttribute(k) { return this.attrs[k] ?? null; },
      setAttribute(k, v) { this.attrs[k] = v; },
      contains(other) { return other === this || this.children.some((c) => c.contains(other)); },
      closest(sel) {
        let n = this.parentElement;
        while (n) { if (sel === 'form' && n.tagName === 'FORM') return n; n = n.parentElement; }
        return null;
      },
      querySelectorAll(sel) {
        const hasil = [];
        const jalan = (node) => {
          for (const c of node.children) {
            if (cocokMuse(c, sel)) hasil.push(c);
            jalan(c);
          }
        };
        jalan(this);
        return hasil;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      focus() { this.focused = true; },
      click() { this.clicked = (this.clicked || 0) + 1; if (this.onClick) this.onClick(); },
      dispatchEvent() { return true; }
    };
    return el;
  }
  function cocokMuse(el, sel) {
    return sel.split(',').some((bagian) => {
      const s = bagian.trim();
      if (s.startsWith('main ')) return cocokMuse(el, s.slice(5));
      const m = s.match(/^([a-z]+)?(?:\[([a-z-]+)(?:([*^$]?=)"([^"]*)"( i)?)?\])?$/i);
      if (!m) return false;
      if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
      if (m[2]) {
        const v = el.attrs[m[2]];
        if (v === undefined) return false;
        if (m[3] === '*=') return String(v).toLowerCase().includes(m[4].toLowerCase());
        if (m[3] === '=') return String(v) === m[4];
      }
      return true;
    });
  }
  const form = elMuse('FORM', {}, { left: 0, top: 600, width: 800, height: 120, bottom: 720 });
  const cari = elMuse('TEXTAREA', { placeholder: 'Search chats' }, { left: 20, top: 20, width: 300, height: 36, bottom: 56 });
  const composer = elMuse('DIV', { contenteditable: 'true', role: 'textbox', 'aria-label': 'Message Muse' },
    { left: 40, top: 640, width: 640, height: 48, bottom: 688 });
  const kirim = elMuse('BUTTON', { 'aria-label': 'Send message', type: 'submit' },
    { left: 700, top: 640, width: 40, height: 40, bottom: 680 });
  const balasan = elMuse('DIV', { 'data-message-item': '', 'data-message-role': 'assistant' },
    { left: 40, top: 200, width: 600, height: 80, bottom: 280 }, 'Halo, aku Pepper. Siap membantu.');
  composer.parentElement = form; kirim.parentElement = form;
  form.children = [composer, kirim];
  const semua = [cari, form, composer, kirim, balasan];
  let terkirim = false;
  kirim.onClick = () => { terkirim = true; composer.textContent = ''; composer.innerText = ''; };
  const documentPalsu = {
    body: { innerText: 'Muse' },
    querySelectorAll(sel) { return semua.filter((e) => cocokMuse(e, sel)); },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    elementFromPoint(x, y) {
      return semua.find((e) => {
        const r = e.getBoundingClientRect();
        return x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height;
      }) || null;
    },
    createRange() { return { selectNodeContents() {} }; },
    execCommand(cmd, _ui, teks) {
      if (cmd === 'insertText') { composer.textContent = teks; composer.innerText = teks; return true; }
      return true;
    },
    dispatchEvent() { return true; }
  };
  const ketukan = [];
  const wv = {
    dataset: { mpReady: '1', mpGuestAttached: '1' }, clientWidth: 800, clientHeight: 720,
    sendInputEvent(ev) {
      ketukan.push(ev);
      if (ev.type === 'mouseUp') {
        const hit = documentPalsu.elementFromPoint(ev.x, ev.y);
        if (hit === kirim) kirim.click();
        if (hit === composer) composer.focus();
      }
    },
    async executeJavaScript(script) {
      const konteks = {
        document: documentPalsu,
        window: {
          innerWidth: 800, innerHeight: 720,
          location: { hostname: 'muse.ai', pathname: '/' },
          getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
          getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
          dispatchEvent() { return true; }
        },
        Event: class { constructor(type) { this.type = type; } },
        InputEvent: class { constructor(type, opts) { this.type = type; Object.assign(this, opts); } },
        KeyboardEvent: class { constructor(type, opts) { this.type = type; Object.assign(this, opts); } },
        requestAnimationFrame(fn) { fn(); },
        CSS: { escape: (v) => String(v) }
      };
      konteks.window.document = documentPalsu;
      return vm.runInNewContext(script, konteks);
    }
  };
  const calib = await Relay.temukanKalibrasi(wv, { timeout: 2000, interval: 10 });
  assert.ok(calib, 'kalibrasi otomatis struktur muse.ai');
  assert.ok(calib.reply.includes('data-message-role'), 'reply memakai pemilih assistant: ' + calib.reply);
  await Relay.sendWithRetry(wv, calib, 'halo, pepper', { nama: 'Pepper', attempts: 1 });
  assert.equal(terkirim, true, 'tombol kirim diketuk dan pesan terkirim');
  assert.ok(ketukan.some((e) => e.type === 'mouseDown'), 'ketuk native tepercaya terkirim');
  assert.equal(composer.focused, true, 'composer diketuk sebelum diisi');
}


/* Panel tersembunyi (1.0.74): composer muncul terlambat
 * sesudah halaman kosong dimuat ulang sekali. */
async function ujiPanelTersembunyi() {
  let putaran = 0;
  const wv = fakeWebview((self, script) => {
    if (isTemukan(script)) {
      putaran += 1;
      if (self.reloadCount === 0) {
        return { ok: false, error: 'composer tidak ditemukan', login: false, onMuse: true, kosong: true };
      }
      if (putaran < 4) return { ok: false, login: false, onMuse: true, kosong: false };
      return { ok: true, input: 'textarea', send: '', reply: 'article', login: false, onMuse: true };
    }
    return { ok: true };
  });
  const calib = await Relay.temukanKalibrasi(wv, { timeout: 5000, interval: 10 });
  assert.ok(calib, 'composer terlambat tetap ketemu');
  assert.strictEqual(wv.reloadCount, 1, 'halaman kosong dimuat ulang tepat sekali');
}

ujiPanelTersembunyi().then(() => ujiStrukturMuse())
  .then(() => console.log('TES STRUKTUR MUSE.AI 1.0.49 LOLOS: composer contenteditable paling bawah ketemu, ketuk native composer dan tombol kirim, pesan terkirim, pemilih balasan assistant.'))
  .catch((err) => { console.error(err); process.exit(1); });
