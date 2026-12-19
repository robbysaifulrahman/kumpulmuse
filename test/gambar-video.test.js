'use strict';
/*
 * Uji gambar dan video per agent 1.0.53.
 * 1. Balasan assistant berisi gambar dan video dipanen jadi
 *    lampiran dari webview tiruan berstruktur muse.ai.
 * 2. Gambar Bos terunggah ke composer tiruan lewat input berkas.
 * 3. Provider menerima konten gambar OpenAI-compatible dan
 *    balasan gambar serta tautan video terbaca lampiran.
 * 4. OAuth dan unggah Google Drive berjalan dengan fetch
 *    tiruan, tanpa akun sungguhan.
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
const Drive = require('../src/drive');
const Proyek = require('../src/renderer/proyek');

let urutan = 0;
function el(tag, attrs, teks, rect) {
  return {
    nodeType: 1, tagName: tag.toUpperCase(), attrs: attrs || {},
    id: (attrs && attrs.id) || '', children: [], parentElement: null,
    innerText: teks || '', textContent: teks || '',
    disabled: false, readOnly: false, _urut: urutan++,
    src: (attrs && attrs.src) || '', href: (attrs && attrs.href) || '',
    alt: (attrs && attrs.alt) || '', className: (attrs && attrs.class) || '',
    files: [], innerHTML: (attrs && attrs.innerHTML) || '',
    type: (attrs && attrs.type) || '',
    getAttribute(n) { return this.attrs[n] === undefined ? null : this.attrs[n]; },
    getBoundingClientRect() { return rect || { width: 420, height: 120, top: 200, bottom: 320 }; },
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

function buatDokumen() {
  urutan = 0;
  const body = el('body', {}, '');
  const bos = el('div', { 'data-message-item': '', 'data-message-role': 'user' }, 'buatkan visualnya');
  const asisten = el('div', { 'data-message-item': '', 'data-message-role': 'assistant' },
    'Visualnya selesai, ini hasilnya.');
  const gambar = el('img', { src: 'blob:https://muse.ai/visual-1', alt: 'visual hasil kerja' },
    '', { width: 480, height: 320, top: 220, bottom: 540 });
  const video = el('video', { src: 'https://cdn.example.test/hasil.mp4' },
    '', { width: 480, height: 270, top: 560, bottom: 830 });
  const avatar = el('img', { src: 'https://muse.ai/avatar.png', alt: 'avatar' },
    '', { width: 32, height: 32, top: 200, bottom: 232 });
  asisten.children = [avatar, gambar, video];
  asisten.children.forEach((c) => { c.parentElement = asisten; });
  asisten.querySelectorAll = (sel) => sel.includes('img') ? [avatar, gambar, video] : [];
  const composer = el('textarea', { id: 'composer', placeholder: 'Message Muse' }, '',
    { width: 640, height: 48, top: 900, bottom: 948 });
  const inputBerkas = el('input', { type: 'file', accept: 'image/*,video/*' }, '',
    { width: 1, height: 1, top: 900, bottom: 901 });
  const wadah = el('div', {}, 'composer');
  wadah.children = [composer, inputBerkas];
  wadah.children.forEach((c) => { c.parentElement = wadah; });
  wadah.querySelectorAll = () => [];
  body.children = [bos, asisten, wadah];
  body.children.forEach((c) => { c.parentElement = body; });
  const semua = [body, bos, asisten, avatar, gambar, video, wadah, composer, inputBerkas];
  const documentPalsu = {
    body,
    querySelectorAll(sel) {
      if (sel.includes('data-message-role="assistant"')) return [asisten];
      if (sel.includes('input[type="file"]')) return [inputBerkas];
      if (sel.includes('textarea')) return [composer];
      if (sel.startsWith('div, article')) return [bos, asisten];
      return [];
    },
    querySelector(sel) {
      if (sel === '#composer') return composer;
      return this.querySelectorAll(sel)[0] || null;
    }
  };
  return { body, bos, asisten, gambar, video, composer, inputBerkas, semua, documentPalsu };
}

function webviewDari(dok) {
  return {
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
        document: dok.documentPalsu,
        window: {
          innerWidth: 800, innerHeight: 1000,
          location: { hostname: 'muse.ai', pathname: '/' },
          getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
          dispatchEvent() { return true; }
        },
        Event: class { constructor(type) { this.type = type; } },
        ClipboardEvent: class { constructor(type, opsi) { this.type = type; this.clipboardData = opsi.clipboardData; } },
        DragEvent: class { constructor(type, opsi) { this.type = type; this.dataTransfer = opsi.dataTransfer; } },
        File: class {
          constructor(bagian, nama, opsi) { this.name = nama; this.type = opsi.type; this.size = bagian[0].length; }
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
            this.result = 'data:' + blob.type + ';base64,' + Buffer.from('isi-' + blob.type).toString('base64');
            this.onload();
          }
        },
        fetch: async (url) => ({
          ok: true,
          blob: async () => ({
            type: String(url).endsWith('.mp4') ? 'video/mp4' : 'image/png',
            size: 2048
          })
        }),
        atob: (t) => Buffer.from(t, 'base64').toString('binary'),
        setTimeout,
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

  /* 1. Panen gambar dan video balasan agent. */
  const dok = buatDokumen();
  dok.gambar.naturalWidth = 1920;
  dok.gambar.naturalHeight = 1080;
  dok.video.videoWidth = 1080;
  dok.video.videoHeight = 1920;
  const panen = await Relay.panenAssistant(webviewDari(dok), 'buatkan visualnya', true);
  assert.strictEqual(panen.text, 'Visualnya selesai, ini hasilnya.');
  assert.strictEqual(panen.jumlahGambar, 2, 'gambar dan video terpanen, avatar dilewati');
  assert.ok(panen.attachment.dataUrl.startsWith('data:image/png'), 'gambar blob jadi data URL lokal');
  assert.deepStrictEqual(
    [panen.attachment.lebar, panen.attachment.tinggi], [1920, 1080],
    'ukuran asli gambar mendatar ikut terpanen');
  assert.deepStrictEqual(
    [panen.attachments[0].lebar, panen.attachments[0].tinggi], [1080, 1920],
    'ukuran asli video vertikal ikut terpanen');
  assert.strictEqual(panen.attachments[0].jenis, 'video');
  assert.ok(panen.attachments[0].dataUrl.startsWith('data:video/mp4'), 'video terpanen untuk naik ke Drive');

  const hasil = await Relay.waitReplyDetail(webviewDari(dok), calib, {
    baseline: '', timeout: 5000, interval: 10, sentText: 'buatkan visualnya',
    beforeRows: ['buatkan visualnya'], skipObserver: true
  });
  assert.ok(hasil && hasil.attachment, 'waitReplyDetail membawa lampiran');
  assert.strictEqual(hasil.attachments[0].jenis, 'video');


  /* 1b. Kartu video berposter tanpa sumber berkas (1.0.55):
   * bukti lapangan Pepper, video 12 detik terpanen sebagai
   * gambar poster dengan teks Video duration. */
  const dokVideo = buatDokumen();
  dokVideo.asisten.innerText = 'Video duration: 0:12 0:12';
  dokVideo.asisten.textContent = dokVideo.asisten.innerText;
  const posterSaja = el('img', { src: 'blob:https://muse.ai/poster-video', alt: '' },
    '', { width: 480, height: 640, top: 220, bottom: 860 });
  posterSaja.naturalWidth = 1080;
  posterSaja.naturalHeight = 1920;
  posterSaja.parentElement = dokVideo.asisten;
  dokVideo.asisten.children = [posterSaja];
  dokVideo.asisten.querySelectorAll = (sel) => sel.includes('img') ? [posterSaja] : [];
  const panenVideo = await Relay.panenAssistant(webviewDari(dokVideo), 'buatkan visualnya', true);
  assert.strictEqual(panenVideo.text, '', 'teks Video duration tidak tampil mentah');
  assert.strictEqual(panenVideo.attachment.jenis, 'video', 'poster kartu video bukan gambar murni');
  assert.strictEqual(panenVideo.attachment.perluDrive, true, 'tanpa sumber berkas jadi kartu perlu Drive');
  assert.ok(panenVideo.attachment.poster.startsWith('data:image/png'), 'poster jadi pratinjau kartu video');
  assert.strictEqual(panenVideo.attachment.name, 'video-agent-1.mp4');
  assert.deepStrictEqual(
    [panenVideo.attachment.lebar, panenVideo.attachment.tinggi], [1080, 1920],
    'rasio poster memakai ukuran asli berkas, bukan kotak tampil yang gepeng');

  /* 1c. Elemen video berposter dan sumber mp4: berkas video
   * terpanen untuk Drive, poster ikut sebagai pratinjau. */
  const dokVideo2 = buatDokumen();
  dokVideo2.asisten.innerText = 'Video duration: 0:12 Selesai, ini videonya.';
  dokVideo2.asisten.textContent = dokVideo2.asisten.innerText;
  const videoBerposter = el('video',
    { src: 'https://cdn.example.test/pepper.mp4', poster: 'https://cdn.example.test/poster.jpg' },
    '', { width: 480, height: 640, top: 220, bottom: 860 });
  videoBerposter.videoWidth = 1080;
  videoBerposter.videoHeight = 1920;
  videoBerposter.parentElement = dokVideo2.asisten;
  dokVideo2.asisten.children = [videoBerposter];
  dokVideo2.asisten.querySelectorAll = (sel) => sel.includes('video') ? [videoBerposter] : [];
  const panenVideo2 = await Relay.panenAssistant(webviewDari(dokVideo2), 'buatkan visualnya', true);
  assert.strictEqual(panenVideo2.text, 'Selesai, ini videonya.');
  assert.strictEqual(panenVideo2.attachment.jenis, 'video');
  assert.ok(panenVideo2.attachment.dataUrl.startsWith('data:video/mp4'), 'berkas video terpanen');
  assert.ok(panenVideo2.attachment.poster.startsWith('data:image/png'), 'poster video ikut terpanen');
  assert.deepStrictEqual(
    [panenVideo2.attachment.lebar, panenVideo2.attachment.tinggi], [1080, 1920],
    'ukuran elemen video vertikal ikut terpanen');

  /* 1e. Media menyusul sesudah teks (1.0.64): bukti lapangan
   * chat pribadi Pepper, teks catatan tampil bersama
   * indikator Creating practice video, video dan gambar
   * hasil kerja muncul belakangan di panel ruang akun.
   * Panen menunggu pekerjaan selesai, lalu teks dan media
   * masuk pesan yang sama, tidak berhenti di teks. */
  const dokSusul = buatDokumen();
  dokSusul.asisten.innerText = 'Catatan dulu ya. Creating practice video...';
  dokSusul.asisten.textContent = dokSusul.asisten.innerText;
  dokSusul.asisten.children = [];
  dokSusul.asisten.querySelectorAll = () => [];
  const panenAwal = await Relay.panenAssistant(webviewDari(dokSusul), 'buatkan visualnya', false);
  assert.strictEqual(panenAwal.bekerja, true, 'panen awal bekerja: ' + JSON.stringify(panenAwal));
  const statusPanen = [];
  setTimeout(() => {
    dokSusul.asisten.innerText = 'Selesai, ini video dan gambarnya.';
    dokSusul.asisten.textContent = dokSusul.asisten.innerText;
    dokSusul.gambar.naturalWidth = 1080;
    dokSusul.gambar.naturalHeight = 1080;
    dokSusul.video.videoWidth = 1080;
    dokSusul.video.videoHeight = 1920;
    dokSusul.asisten.children = [dokSusul.gambar, dokSusul.video];
    dokSusul.asisten.children.forEach((c) => { c.parentElement = dokSusul.asisten; });
    dokSusul.asisten.querySelectorAll = (sel) =>
      sel.includes('img') ? [dokSusul.gambar, dokSusul.video] : [];
  }, 120);
  const hasilSusul = await Relay.waitReplyDetail(webviewDari(dokSusul), calib, {
    baseline: '', timeout: 5000, interval: 10, sentText: 'buatkan visualnya',
    beforeRows: ['buatkan visualnya'], skipObserver: true,
    onStatus: (kode) => statusPanen.push(kode)
  });
  assert.ok(statusPanen.includes('sedang-bekerja-video'),
    'indikator Creating practice video terbaca sedang membuat video: ' + statusPanen.join(',') + ' hasil=' + JSON.stringify(hasilSusul));
  assert.ok(hasilSusul && hasilSusul.text.includes('Selesai, ini video dan gambarnya.'),
    'teks catatan ikut dalam pesan yang sama');
  assert.ok(hasilSusul.attachment && hasilSusul.attachment.jenis === 'gambar',
    'gambar yang menyusul masuk lampiran chat');
  assert.ok(hasilSusul.attachments.some((a) => a.jenis === 'video'),
    'video yang menyusul masuk kartu video chat');

  /* 1d. Status login dari halaman hidup (1.0.55): percakapan
   * dan composer Message berarti Terhubung walau badan
   * halaman memuat teks login tersembunyi. Formulir login
   * terlihat tanpa composer berarti Belum login. */
  function dokumenLogin(jenisHalaman) {
    const body = el('body', {}, jenisHalaman === 'chat'
      ? 'Pepper Log in or create an account Mobile number or email'
      : 'Log in or create an account Mobile number or email Continue');
    let elemen = [];
    if (jenisHalaman === 'chat') {
      const pesan = el('div', { 'data-message-item': '', 'data-message-role': 'assistant' },
        'Siap, ini hasilnya.', { width: 300, height: 80, top: 100, bottom: 180 });
      const composer = el('div',
        { contenteditable: 'true', 'data-placeholder': 'Message', role: 'textbox' },
        '', { width: 280, height: 44, top: 700, bottom: 744 });
      elemen = [pesan, composer];
    } else {
      const kolom = el('input', { type: 'email', placeholder: 'Mobile number or email' },
        '', { width: 280, height: 48, top: 300, bottom: 348 });
      elemen = [kolom];
    }
    body.children = elemen;
    elemen.forEach((c) => { c.parentElement = body; });
    return {
      body,
      querySelectorAll(sel) {
        if (sel.includes('data-message-item')) {
          return elemen.filter((e) => e.attrs['data-message-item'] !== undefined);
        }
        if (sel.includes('input[type="email"]')) {
          return elemen.filter((e) => e.tagName === 'INPUT');
        }
        if (sel.includes('textarea')) return elemen;
        return [];
      },
      querySelector() { return null; }
    };
  }
  const dokChat = { documentPalsu: dokumenLogin('chat') };
  const cekChat = await Relay.cekLogin(webviewDari(dokChat));
  assert.strictEqual(cekChat.login, true, 'percakapan dan composer Message terbaca Terhubung');
  assert.strictEqual(cekChat.halamanLogin, false);
  const dokLogin = { documentPalsu: dokumenLogin('login') };
  const cekLogin = await Relay.cekLogin(webviewDari(dokLogin));
  assert.strictEqual(cekLogin.login, false, 'formulir login terbaca Belum login');
  assert.strictEqual(cekLogin.halamanLogin, true);

  /* 2. Unggah gambar Bos ke composer. */
  const dok2 = buatDokumen();
  const unggah = await Relay.unggahGambar(webviewDari(dok2), calib, {
    name: 'referensi.png', mime: 'image/png',
    dataUrl: 'data:image/png;base64,' + Buffer.from('png-palsu').toString('base64')
  });
  assert.strictEqual(unggah.ok, true);
  assert.strictEqual(unggah.cara, 'input berkas');
  assert.strictEqual(dok2.inputBerkas.files.length, 1, 'berkas masuk input composer');
  assert.strictEqual(dok2.inputBerkas.files[0].name, 'referensi.png');

  /* 3. Provider: konten gambar keluar, gambar dan video masuk. */
  const konten = Gateway.kontenDenganGambar('nilai visual ini', {
    dataUrl: 'data:image/png;base64,AAAA', mime: 'image/png'
  });
  assert.strictEqual(konten[1].type, 'image_url');
  assert.strictEqual(konten[1].image_url.url, 'data:image/png;base64,AAAA');
  let badanProvider = '';
  const fetchProvider = async (url, opsi) => {
    badanProvider = opsi.body;
    return {
      ok: true,
      text: async () => JSON.stringify({
        choices: [{
          message: {
            content: [
              { type: 'text', text: 'Ini visual barunya. Rekamannya https://cdn.example.test/demo.mp4' },
              { type: 'image_url', image_url: { url: 'data:image/png;base64,BBBB' } }
            ]
          }
        }]
      })
    };
  };
  const hasilProvider = await Gateway.chatCompletion(fetchProvider,
    { baseUrl: 'https://provider.test/v1', model: 'model-visual' }, 'kunci',
    [{ role: 'user', content: konten }], 5000);
  assert.ok(badanProvider.includes('image_url'), 'provider menerima konten gambar');
  assert.ok(hasilProvider.attachment.dataUrl.startsWith('data:image/png'));
  assert.strictEqual(hasilProvider.attachments[0].jenis, 'video', 'tautan video provider jadi kartu lampiran');
  assert.ok(Gateway.pesanGalatBersih(
    new Error('Provider membalas HTTP 400: image input not supported'), { model: 'x' }
  ).includes('menolak gambar'), 'penolakan gambar tampil jelas');

  /* 4. Drive tiruan: OAuth, folder, unggah, izin tautan. */
  const urlAuth = Drive.urlOtorisasi('client-123', 'http://127.0.0.1:9999/', 'state-1');
  assert.ok(urlAuth.includes('accounts.google.com'));
  assert.ok(urlAuth.includes(encodeURIComponent(Drive.SCOPE)), 'scope drive.file saja');
  const panggilan = [];
  const fetchDrive = async (url, opsi) => {
    panggilan.push({ url, opsi: opsi || {} });
    const jawab = (data, headers) => ({
      ok: true, status: 200,
      headers: { get: (n) => (headers || {})[n.toLowerCase()] || null },
      text: async () => JSON.stringify(data)
    });
    if (url.includes('oauth2.googleapis.com/token')) {
      return jawab({ access_token: 'akses', refresh_token: 'segar', expires_in: 3600 });
    }
    if (url.includes('/about')) return jawab({ user: { displayName: 'Bos', emailAddress: 'bos@example.test' } });
    if (url.includes('/files?q=')) return jawab({ files: [] });
    if (url.endsWith('/files?fields=id,name')) return jawab({ id: 'folder-1', name: 'KumpulMuse' });
    if (url.includes('uploadType=multipart')) {
      return jawab({ id: 'video-1', name: 'hasil.mp4', size: '2048', webViewLink: 'https://drive.google.com/file/d/video-1/view' });
    }
    if (url.includes('/permissions')) return jawab({ id: 'izin-1' });
    throw new Error('URL tiruan tidak dikenal: ' + url);
  };
  const kredensial = { clientId: 'client-123', clientSecret: 'secret-123' };
  const token = await Drive.tukarKode(fetchDrive, kredensial, 'kode-1', 'http://127.0.0.1:9999/');
  assert.strictEqual(token.refreshToken, 'segar');
  const akun = await Drive.infoAkun(fetchDrive, token.accessToken);
  assert.strictEqual(akun.email, 'bos@example.test');
  const folderId = await Drive.pastikanFolder(fetchDrive, token.accessToken, 'KumpulMuse');
  assert.strictEqual(folderId, 'folder-1');
  const subfolderId = await Drive.pastikanFolder(fetchDrive, token.accessToken, 'Pepper', folderId);
  assert.strictEqual(subfolderId, 'folder-1');
  assert.ok(panggilan.some((x) => decodeURIComponent(x.url).includes("'folder-1' in parents")),
    'subfolder agent dicari di dalam folder KumpulMuse');
  assert.ok(panggilan.some((x) => String((x.opsi || {}).body || '').includes('"parents":["folder-1"]')),
    'subfolder agent dibuat di dalam folder KumpulMuse');
  const terunggah = await Drive.unggahBerkas(fetchDrive, token.accessToken, {
    name: 'hasil.mp4', mime: 'video/mp4', data: Buffer.from('video-palsu')
  }, folderId);
  assert.strictEqual(terunggah.url, 'https://drive.google.com/file/d/video-1/view');
  assert.ok(panggilan.some((x) => x.url.includes('/permissions') &&
    String(x.opsi.body).includes('"type":"anyone"')), 'izin tautan dipasang');

  /* 5. Riwayat pribadi menyimpan lampiran, video Drive tanpa data besar. */
  const chat = {};
  Proyek.tambahPesanPribadi(chat, 3, 'agent', 'selesai', 1000, [
    { name: 'visual.png', mime: 'image/png', dataUrl: 'data:image/png;base64,AAAA' },
    { name: 'hasil.mp4', mime: 'video/mp4', url: terunggah.url, sumber: 'drive', jenis: 'video' }
  ]);
  const normal = Proyek.normalisasiChatPribadi(chat);
  assert.strictEqual(normal['3'][0].attachment.name, 'visual.png');
  assert.strictEqual(normal['3'][0].attachments[0].url, terunggah.url);
  const chatVideo = {};
  Proyek.tambahPesanPribadi(chatVideo, 3, 'agent', '', 2000, [
    { name: 'video-agent-1.mp4', mime: 'video/mp4', jenis: 'video',
      perluDrive: true, poster: 'data:image/png;base64,CCCC', lebar: 1080, tinggi: 1920 }
  ]);
  const normalVideo = Proyek.normalisasiChatPribadi(chatVideo);
  assert.strictEqual(normalVideo['3'][0].attachment.perluDrive, true,
    'kartu video perlu Drive selamat di riwayat');
  assert.strictEqual(normalVideo['3'][0].attachment.poster, 'data:image/png;base64,CCCC');
  assert.deepStrictEqual(
    [normalVideo['3'][0].attachment.lebar, normalVideo['3'][0].attachment.tinggi],
    [1080, 1920], 'rasio poster selamat di riwayat');

  /* 6. Pemasangan aplikasi. */
  const appJs = fs.readFileSync(path.join(__dirname, '../src/renderer/app.js'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const kt = fs.readFileSync(path.join(__dirname,
    '../android/app/src/main/java/id/kumpulmuse/app/MainActivity.kt'), 'utf8');
  assert.ok(html.includes('id="btn-pribadi-lampirkan"'), 'composer pribadi punya tombol lampiran');
  assert.ok(html.includes('id="btn-drive-tautkan"'), 'Pengaturan punya tombol Tautkan akun Google');
  assert.ok(html.includes('Google Cloud Console'), 'panduan kredensial OAuth ada di Pengaturan');
  assert.ok(appJs.includes('siapkanLampiranKirim'), 'video kiriman Bos naik ke Drive');
  assert.ok(appJs.includes('perluDrive'), 'kartu ajakan tautkan Drive ada');
  assert.ok(mainJs.includes("ipcMain.handle('drive:tautkan'"), 'OAuth loopback di proses main');
  assert.ok(kt.includes('Buka di Google Drive'), 'Android membuka tautan Drive');
  assert.ok(kt.includes('optJSONArray("attachments")'), 'Android merender lampiran tambahan');
  assert.ok(appJs.includes('data-buka-ruang-akun'), 'kartu video perlu Drive punya tombol Buka ruang akun');
  assert.ok(appJs.includes('folderAgent: namaAgent'), 'video agent naik ke subfolder agent di Drive');
  assert.ok(appJs.includes('tandaiAkunTerhubung(m)'), 'balasan masuk menandai akun Terhubung');
  const relayJs = fs.readFileSync(path.join(__dirname, '../src/renderer/relay.js'), 'utf8');
  assert.ok(relayJs.includes('video duration|durasi video'), 'kartu video dikenali dari teks durasi');

  /* 7. Rasio pratinjau 1.0.56. Wadah desktop selebar isi
   * kartu 536px dan setinggi maksimal 460px. */
  const css = fs.readFileSync(path.join(__dirname, '../src/renderer/styles.css'), 'utf8');
  assert.ok(css.includes('width: min(100%, calc(460px * var(--rasio-media)))'),
    'wadah pratinjau mengikuti rasio asli dengan batas tinggi');
  assert.ok(css.includes('aspect-ratio: var(--rasio-media)'),
    'wadah pratinjau mengunci rasio asli');
  assert.ok(css.includes('object-fit: contain'),
    'media tidak diregangkan mengisi wadah');
  assert.ok(appJs.includes("document.addEventListener('load'") &&
    appJs.includes('el.naturalWidth || el.videoWidth'),
    'media lama dikoreksi dari ukuran asli sesudah dimuat');
  assert.ok(appJs.includes('lebar: Math.max(0, Math.min(20000'),
    'snapshot Android membawa ukuran media');
  const ukuranWadah = (lebar, tinggi) => {
    const rasio = lebar / tinggi;
    const lebarWadah = Math.min(536, 460 * rasio);
    return [Math.round(lebarWadah), Math.round(lebarWadah / rasio)];
  };
  assert.deepStrictEqual(ukuranWadah(1080, 1920), [259, 460],
    'video vertikal 9:16 tampil tegak di tengah');
  assert.deepStrictEqual(ukuranWadah(1920, 1080), [536, 302],
    'gambar mendatar 16:9 tampil lebar');
  assert.deepStrictEqual(ukuranWadah(1200, 1200), [460, 460],
    'gambar persegi 1:1 tetap persegi');
  assert.ok(kt.includes('tambahGambarPratinjau') &&
    kt.includes('ImageView.ScaleType.FIT_CENTER') &&
    kt.includes('val rasio = lebarAsli.toFloat() / tinggiAsli.toFloat()'),
    'Android menghitung pratinjau dari rasio bitmap asli');
  assert.ok(!kt.includes('gambar.maxHeight = dp(320)'),
    'poster Android tidak lagi dipaksa selebar kartu dengan tinggi dibatasi');

  console.log('TES GAMBAR VIDEO 1.0.56 LOLOS: kartu video berposter dipanen jadi kartu video Drive, status login terbaca dari percakapan dan composer, gambar dan video balasan agent terpanen, gambar Bos terunggah ke composer, provider menerima dan membalas gambar serta tautan video, OAuth dan unggah Drive tiruan jalan, riwayat dan Android membawa tautan Drive, rasio pratinjau vertikal mendatar dan persegi terjaga.');
}

main().catch((err) => { console.error(err); process.exit(1); });
