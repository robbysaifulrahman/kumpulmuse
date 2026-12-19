'use strict';
/*
 * Uji dokumen dua arah per agent 1.0.56.
 * Bos mengirim PDF, Markdown, dan ZIP ke beberapa webview
 * akun Muse tiruan. Tiap agent membalas dokumen yang sama
 * jenisnya, lalu lampiran balasan dipanen masuk chat.
 * Anggota Provider API menerima isi Markdown dan teks,
 * sedangkan PDF dan ZIP memberi pesan batas yang jelas.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {}, setTimeout, clearTimeout, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/renderer/relay.js'), 'utf8'), sandbox);
const Relay = sandbox.window.Relay;
const Gateway = require('../src/renderer/gateway');
const Proyek = require('../src/renderer/proyek');

let urutan = 0;
function el(tag, attrs, teks) {
  return {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    attrs: attrs || {},
    id: (attrs && attrs.id) || '',
    children: [],
    parentElement: null,
    innerText: teks || '',
    textContent: teks || '',
    innerHTML: (attrs && attrs.innerHTML) || '',
    disabled: false,
    readOnly: false,
    _urut: urutan++,
    src: (attrs && attrs.src) || '',
    href: (attrs && attrs.href) || '',
    alt: '',
    className: '',
    files: [],
    type: (attrs && attrs.type) || '',
    getAttribute(n) { return this.attrs[n] === undefined ? null : this.attrs[n]; },
    getBoundingClientRect() { return { width: 640, height: 80, top: 200, bottom: 280 }; },
    contains(lain) { return lain === this || this.children.some((c) => c.contains(lain)); },
    compareDocumentPosition(lain) {
      if (lain === this) return 0;
      if (this.contains(lain)) return 16 | 4;
      if (lain.contains && lain.contains(this)) return 8 | 2;
      return lain._urut > this._urut ? 4 : 2;
    },
    querySelectorAll() { return []; },
    dispatchEvent() { return true; },
    focus() {}
  };
}

function buatWebviewAgent(namaAgent) {
  urutan = 0;
  const body = el('body', {}, '');
  const asisten = el('div',
    { 'data-message-item': '', 'data-message-role': 'assistant' },
    'Dokumen hasil kerja ' + namaAgent + ' selesai.');
  const tautan = ['laporan.pdf', 'catatan.md', 'arsip.zip'].map((nama) => {
    const a = el('a', {
      href: 'https://cdn.example.test/' + namaAgent.toLowerCase() + '/' + nama,
      download: nama
    }, 'Unduh ' + nama);
    a.parentElement = asisten;
    return a;
  });
  asisten.children = tautan;
  asisten.querySelectorAll = (sel) => sel.includes('a[href]') ? tautan : [];
  const composer = el('textarea', { id: 'composer', placeholder: 'Message Muse' }, '');
  const inputBerkas = el('input', {
    type: 'file',
    accept: 'image/*,.pdf,.md,.txt,.docx,.xlsx,.pptx,.csv,.json,.zip'
  }, '');
  const wadah = el('div', {}, 'composer');
  wadah.children = [composer, inputBerkas];
  wadah.children.forEach((c) => { c.parentElement = wadah; });
  wadah.querySelectorAll = () => [];
  body.children = [asisten, wadah];
  body.children.forEach((c) => { c.parentElement = body; });
  const documentPalsu = {
    body,
    querySelectorAll(sel) {
      if (sel.includes('data-message-role="assistant"')) return [asisten];
      if (sel.includes('input[type="file"]')) return [inputBerkas];
      if (sel.includes('textarea')) return [composer];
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
      if (script.includes('/*mp-menjawab*/')) return Promise.resolve(false);
      if (script.includes('/*mp-bangun*/')) return Promise.resolve({ ok: true });
      if (script.includes('/*mp-rect*/')) {
        return Promise.resolve({ found: true, cx: 100, cy: 100, vw: 800, vh: 1000 });
      }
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
        ClipboardEvent: class {
          constructor(type, opsi) { this.type = type; this.clipboardData = opsi.clipboardData; }
        },
        DragEvent: class {
          constructor(type, opsi) { this.type = type; this.dataTransfer = opsi.dataTransfer; }
        },
        File: class {
          constructor(bagian, nama, opsi) {
            this.name = nama;
            this.type = opsi.type;
            this.size = bagian[0].length;
          }
        },
        DataTransfer: class {
          constructor() {
            this._berkas = [];
            this.items = { add: (f) => this._berkas.push(f) };
          }
          get files() { return this._berkas; }
        },
        FileReader: class {
          readAsDataURL(blob) {
            this.result = 'data:' + blob.type + ';base64,' +
              Buffer.from(blob.isi || 'isi berkas').toString('base64');
            this.onload();
          }
        },
        fetch: async (url) => {
          const ext = String(url).split('.').pop();
          const mime = ext === 'pdf' ? 'application/pdf'
            : ext === 'md' ? 'text/markdown' : 'application/zip';
          const isi = ext === 'md' ? '# Hasil ' + namaAgent + '\nIsi catatan.' : 'isi-' + ext;
          return {
            ok: true,
            blob: async () => ({
              type: mime,
              size: Buffer.byteLength(isi),
              isi,
              text: async () => isi
            })
          };
        },
        atob: (t) => Buffer.from(t, 'base64').toString('binary'),
        TextDecoder,
        URL,
        setTimeout,
        requestAnimationFrame(fn) { fn(); },
        CSS: { escape: (v) => String(v) },
        console
      };
      konteks.window.document = documentPalsu;
      return Promise.resolve(vm.runInNewContext(script, konteks));
    }
  };
  return { webview, inputBerkas, asisten };
}

async function main() {
  const calib = {
    input: '#composer',
    send: '',
    reply: '[data-message-item][data-message-role="assistant"]'
  };
  const berkasBos = [
    { name: 'brief.pdf', mime: 'application/pdf', jenis: 'dokumen',
      dataUrl: 'data:application/pdf;base64,' + Buffer.from('pdf').toString('base64') },
    { name: 'brief.md', mime: 'text/markdown', jenis: 'dokumen',
      dataUrl: 'data:text/markdown;base64,' + Buffer.from('# Brief').toString('base64') },
    { name: 'brief.zip', mime: 'application/zip', jenis: 'dokumen',
      dataUrl: 'data:application/zip;base64,' + Buffer.from('zip').toString('base64') }
  ];
  const namaAgent = ['Mate', 'Pepper', 'Ziggy'];

  for (const nama of namaAgent) {
    for (const att of berkasBos) {
      const sesi = buatWebviewAgent(nama);
      const hasil = await Relay.unggahBerkas(sesi.webview, calib, att);
      assert.strictEqual(hasil.ok, true, nama + ' menerima ' + att.name);
      assert.strictEqual(hasil.cara, 'input berkas');
      assert.strictEqual(sesi.inputBerkas.files.length, 1);
      assert.strictEqual(sesi.inputBerkas.files[0].name, att.name);
      assert.strictEqual(sesi.inputBerkas.files[0].type, att.mime);
    }

    const sesiBalasan = buatWebviewAgent(nama);
    const panen = await Relay.panenAssistant(sesiBalasan.webview, 'kerjakan dokumennya', true);
    const semua = [panen.attachment].concat(panen.attachments || []);
    assert.deepStrictEqual(semua.map((x) => x.name),
      ['laporan.pdf', 'catatan.md', 'arsip.zip'],
      nama + ' membalas PDF, Markdown, dan ZIP sebagai lampiran');
    assert.ok(semua.every((x) => x.jenis === 'dokumen' && x.dataUrl.startsWith('data:')),
      nama + ' dokumen balasan membawa data berkas');
    assert.ok(semua[1].cuplikan.includes('# Hasil ' + nama),
      nama + ' cuplikan Markdown terbaca');
    assert.ok(semua[1].isiTeks.includes('Isi catatan.'));
  }

  const isiMd = Gateway.kontenDenganLampiran('Ringkas dokumen ini.', {
    name: 'brief.md', mime: 'text/markdown', jenis: 'dokumen',
    isiTeks: '# Brief\nTarget selesai Jumat.'
  });
  assert.ok(isiMd.includes('Isi dokumen:') && isiMd.includes('Target selesai Jumat.'),
    'anggota API menerima isi Markdown sebagai konteks teks');
  const isiTxt = Gateway.kontenDenganLampiran('Baca teks ini.', {
    name: 'catatan.txt', mime: 'text/plain', jenis: 'dokumen',
    dataUrl: 'data:text/plain;base64,' + Buffer.from('Isi teks Bos').toString('base64')
  });
  assert.ok(isiTxt.includes('Isi teks Bos'), 'anggota API menerima isi TXT');
  for (const att of [
    { name: 'brief.pdf', mime: 'application/pdf', jenis: 'dokumen',
      url: 'https://drive.google.com/file/d/pdf1/view', sumber: 'drive' },
    { name: 'brief.zip', mime: 'application/zip', jenis: 'dokumen',
      url: 'https://drive.google.com/file/d/zip1/view', sumber: 'drive' }
  ]) {
    const isi = Gateway.kontenDenganLampiran('Periksa berkas ini.', att);
    assert.ok(isi.includes('tidak menerima isi berkas'), att.name + ' batas provider jelas');
    assert.ok(isi.includes(att.url), att.name + ' tautan Drive ikut ke anggota API');
  }

  const hasilProvider = Gateway.ekstrakBalasanDetail({
    choices: [{
      message: {
        content: [
          { type: 'text', text: 'Hasilnya siap. https://cdn.example.test/hasil/arsip.zip' },
          { type: 'file', file: { url: 'https://cdn.example.test/hasil/laporan.pdf', filename: 'laporan.pdf' } },
          { type: 'document', document_url: 'https://cdn.example.test/hasil/catatan.md', filename: 'catatan.md' }
        ]
      }
    }]
  });
  const dokumenProvider = [hasilProvider.attachment].concat(hasilProvider.attachments);
  assert.deepStrictEqual(dokumenProvider.map((x) => x.name).sort(),
    ['arsip.zip', 'catatan.md', 'laporan.pdf'],
    'dokumen balasan anggota API jadi lampiran chat');
  assert.ok(dokumenProvider.every((x) => x.jenis === 'dokumen'));

  const chat = {};
  Proyek.tambahPesanPribadi(chat, 7, 'agent', 'selesai', 1000, [{
    name: 'catatan.md', mime: 'text/markdown', jenis: 'dokumen',
    dataUrl: 'data:text/markdown;base64,SGFsbw==',
    cuplikan: 'Halo', isiTeks: 'Halo lengkap'
  }]);
  const normal = Proyek.normalisasiChatPribadi(chat);
  assert.strictEqual(normal['7'][0].attachment.cuplikan, 'Halo');
  assert.strictEqual(normal['7'][0].attachment.isiTeks, 'Halo lengkap');

  const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const preloadJs = fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8');
  const kt = fs.readFileSync(path.join(__dirname,
    '../android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'), 'utf8');
  assert.ok(html.includes('accept="image/*,video/*,.pdf,.md,.txt,.docx,.xlsx,.pptx,.csv,.json,.zip"'),
    'composer pribadi menerima dokumen');
  assert.ok(appJs.includes("const EKSTENSI_DOKUMEN = ['md', 'zip', 'pdf', 'txt', 'docx', 'xlsx', 'pptx', 'csv', 'json']"),
    'daftar dokumen composer lengkap');
  assert.ok(appJs.includes('teksChipLampiran') && appJs.includes('labelJenisLampiran'),
    'chip composer menyebut jenis, nama, dan ukuran');
  assert.ok(appJs.includes('DOKUMEN_LANGSUNG_MAKS = 25 * 1024 * 1024'),
    'batas lampiran langsung 25 MB jelas');
  assert.ok(appJs.includes('LAMPIRAN_LOKAL_MAKS = 6 * 1024 * 1024'),
    'batas lampiran lokal sebelum Drive jelas');
  assert.ok(appJs.includes("siapkanLampiranKirim(att, 'Bos')"),
    'dokumen besar grup naik Drive folder Bos');
  assert.ok(appJs.includes('siapkanLampiranKirim(attMentah, m.name)'),
    'dokumen besar pribadi naik Drive subfolder agent tujuan');
  assert.ok(appJs.includes('unggahDriveBerkas(att, namaAgent)'),
    'dokumen balasan naik Drive subfolder agent pengirim');
  assert.ok(appJs.includes('lampiranUntukRelay(lampiranKirim)'),
    'chat grup dan pribadi mengunggah berkas ke tiap akun Muse');
  assert.ok(appJs.includes('Gateway.kontenDenganLampiran'),
    'anggota API menerima konteks dokumen');
  assert.ok(mainJs.includes("ipcMain.handle('drive:unggah-berkas'"),
    'proses main mengunggah dokumen ke Drive');
  assert.ok(preloadJs.includes('driveUnggahBerkas'), 'preload mengekspos unggah berkas Drive');
  assert.ok(kt.includes('Arsip ZIP') && kt.includes('Pratinjau PDF'),
    'Android menampilkan chip dokumen');
  assert.ok(kt.includes('tombol("Simpan di HP"') && kt.includes('tombol("Buka di Google Drive")'),
    'Android bisa menyimpan dan membuka tautan Drive');

  console.log('TES DOKUMEN 1.0.56 LOLOS: PDF, Markdown, dan ZIP terunggah ke composer Mate, Pepper, dan Ziggy tiruan, dokumen balasan tiap agent terpanen, anggota API menerima isi Markdown dan teks serta pesan batas PDF dan ZIP dengan tautan Drive, riwayat dan Android membawa chip dokumen.');
}

main().catch((err) => { console.error(err); process.exit(1); });
