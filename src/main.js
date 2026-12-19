'use strict';
/*
 * Proses utama KumpulMuse (Electron).
 * - Membuat jendela aplikasi.
 * - Menjembatani penyimpanan JSON lokal (store.js) lewat IPC.
 * - Mengizinkan jendela popup dari webview anggota (halaman login
 *   pihak ketiga, misalnya tombol "masuk dengan Google" di situs Muse).
 *
 * Sesi login tiap anggota hidup di partisi webview-nya sendiri
 * (persist:mp-akun-<id>) yang dikelola Electron di folder userData
 * perangkat ini. Aplikasi tidak pernah melihat atau menyimpan kata sandi.
 *
 * v1.0.3: file ini SENGAJA dikembalikan persis ke perilaku 1.0.0 —
 * jendela langsung dibuat tampil (tanpa show:false / ready-to-show /
 * timer cadangan), tanpa log startup, tanpa switch GPU apa pun.
 * Rantai startup tambahan di 1.0.1/1.0.2 terbukti bikin aplikasi tidak
 * pernah tampil di Mac pemilik (ikon cuma mantul-mantul), sedangkan
 * 1.0.0 kebuka normal dan dipakai berjam-jam. Perbaikan 1.0.3 semuanya
 * di sisi renderer (app.js): bug foto avatar, Enter = kirim, dan relay
 * grup otomatis penuh dengan status hidup per anggota.
 *
 * v1.0.35: file ini menampung pengatur unduhan + menu konteks
 * simpan buat webview akun (will-download per sesi partisi +
 * dialog Simpan sistem + notifikasi selesai yang bisa diklik ke
 * pengelola berkas). Logika murninya hidup di unduhan.js (Node murni,
 * teruji headless). Pembuatan jendela tetap persis 1.0.0.
 */
const { app, BrowserWindow, ipcMain, powerSaveBlocker, dialog, Menu, Notification, shell, clipboard, safeStorage, session } = require('electron');
const path = require('path');
const { Store } = require('./store');
const {
  bersihkanNamaBerkas, namaBerkasDariUrl, entriMenuKonteks,
  namaBerkasUnduhan, formatProgresUnduhan
} = require('./unduhan');
const Gateway = require('./renderer/gateway');
const Pembaruan = require('./pembaruan');
const Sinkron = require('./sinkron');
const Drive = require('./drive');
const { ManajerRelayDesktop, normalisasiAlamatRelay } = require('./relay-klien');
const { ManajerPlugin } = require('./mcp-klien');
const McpOauth = require('./mcp-oauth');
const PluginMcp = require('./renderer/plugin-mcp');
const FolderKerja = require('./folder-kerja');
const http = require('http');
const crypto = require('crypto');
const QRCode = require('qrcode');
const fs = require('fs');

let store = null;
let providerVault = null;
let appSuspensionBlockerId = null;

/* Log renderer dan pemulihan startup (1.0.57). Layar kosong
 * polos di Windows 1.0.56 berarti renderer tidak sempat
 * menggambar. Sekarang error renderer, renderer mati, dan
 * startup yang tidak kunjung siap dicatat ke renderer.log di
 * folder data, lalu jendela dimuat ulang sekali. Gagal kedua
 * kali menampilkan dialog pemulihan, bukan layar kosong. */
function catatLogRenderer(teks) {
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'renderer.log'),
      '[' + new Date().toISOString() + '] ' + String(teks || '') + '\n', 'utf8');
  } catch (err) { /* log gagal tidak boleh menjatuhkan aplikasi */ }
}
/* Log kuota token (1.0.60). Renderer mengirim cuplikan yang
 * sudah disanitasi, proses main hanya menulisnya ke
 * kuota.log di folder data dengan batas ukuran per catatan. */
function catatLogKuota(teks) {
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'kuota.log'),
      '[' + new Date().toISOString() + ']\n' +
      String(teks || '').slice(0, 4000) + '\n---\n', 'utf8');
  } catch (err) { /* log gagal tidak boleh menjatuhkan aplikasi */ }
}
/* Log relay ringkas (1.0.74): satu baris per tahap persiapan,
 * antar, dan kegagalan relay ke relay.log folder data, tanpa
 * isi pesan. Kegagalan berikutnya terbaca sebabnya dari
 * berkas ini. Berkas diputar sekali melewati 512 KB. */
function catatLogRelay(teks) {
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    const berkas = path.join(dir, 'relay.log');
    try {
      if (fs.statSync(berkas).size > 512 * 1024) {
        fs.renameSync(berkas, path.join(dir, 'relay.log.lama'));
      }
    } catch (err) { /* belum ada berkasnya */ }
    fs.appendFileSync(berkas,
      '[' + new Date().toISOString() + '] ' +
      String(teks || '').replace(/\s+/g, ' ').slice(0, 500) + '\n', 'utf8');
  } catch (err) { /* log gagal tidak boleh menjatuhkan aplikasi */ }
}
let percobaanPulihJendela = 0;
function dialogPulihJendela(win, sebab) {
  catatLogRenderer('dialog pemulihan: ' + sebab);
  dialog.showMessageBox(win, {
    type: 'warning',
    title: 'KumpulMuse belum bisa dibuka',
    message: 'Tampilan aplikasi belum berhasil dimuat.',
    detail: 'Data lama kamu tidak dihapus. Catatan error tersimpan sebagai renderer.log di folder data. Coba Muat ulang, atau buka folder data untuk memeriksa catatannya.',
    buttons: ['Muat ulang', 'Buka folder data', 'Tutup'],
    defaultId: 0,
    cancelId: 2
  }).then((hasil) => {
    if (hasil.response === 0 && win && !win.isDestroyed()) win.webContents.reload();
    if (hasil.response === 1) shell.openPath(app.getPath('userData'));
  }).catch(() => {});
}
function pulihkanJendela(win, sebab) {
  catatLogRenderer(sebab);
  if (!win || win.isDestroyed()) return;
  percobaanPulihJendela += 1;
  if (percobaanPulihJendela <= 1) {
    win.webContents.reload();
  } else {
    dialogPulihJendela(win, sebab);
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#f7f1e5',
    title: 'KumpulMuse',
    icon: path.join(__dirname, 'renderer', 'logo.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true
    }
  });
  win.setMenuBarVisibility(false);
  // Unduhan dari renderer sendiri, misalnya tombol Simpan
  // lampiran yang merakit blob di memori, memakai pengatur
  // yang sama dengan webview akun: dialog Simpan sistem lalu
  // progres tampil di aplikasi.
  pasangPengaturUnduhan(win.webContents.session);
  // Sinyal app:siap dari renderer menandai startup selesai.
  // Pengawas waktu hidup di renderer, proses main tetap polos
  // tanpa timer startup sesuai pelajaran 1.0.3.
  win.__kmSiap = false;
  win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) catatLogRenderer('konsol renderer: ' + message + ' (' + sourceId + ':' + line + ')');
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    pulihkanJendela(win, 'renderer berhenti: ' + JSON.stringify(details || {}));
  });
  win.webContents.on('did-fail-load', (_event, code, desc, url, isMainFrame) => {
    if (isMainFrame) pulihkanJendela(win, 'halaman utama gagal dimuat: ' + code + ' ' + desc + ' ' + url);
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() === 'webview') {
    contents.setWindowOpenHandler(() => ({ action: 'allow' }));
    // PENGATUR UNDUHAN + MENU SIMPAN (1.0.35): unduhan dari
    // browser akun sebelumnya tidak tertangani sama sekali
    // (grep will-download di 1.0.33 = kosong; pemilik tidak bisa
    // menyimpan gambar/video/file dari webview akun). Daftarkan
    // pengatur unduhan di sesi partisi webview ini (sekali per
    // sesi) + menu konteks simpan di webview ini. Pembuatan
    // jendela TIDAK disentuh — ini kebijakan isi webview, pola
    // yang sama seperti anti-throttling di bawah.
    pasangPengaturUnduhan(contents.session);
    pasangMenuKonteksWebview(contents);
    // ANTI-THROTTLING LATAR (1.0.11): halaman anggota yang
    // tersembunyi tidak boleh di-throttle/dibekukan Chromium —
    // bukti lapangan 1.0.10 menunjukkan DOM webview latar membeku
    // (balasan tidak pernah terbaca, satu panggilan guest tidak
    // kembali) sementara ruang yang terlihat lolos. Ini BUKAN
    // perubahan pembuatan jendela (yang terlarang dari pelajaran
    // 1.0.1/1.0.2); hanya kebijakan throttle isi webview.
    try {
      if (typeof contents.setBackgroundThrottling === 'function') {
        contents.setBackgroundThrottling(false);
      }
    } catch (err) { /* API tidak tersedia di versi ini: atribut webpreferences renderer tetap berlaku */ }
  }
});

/* ---------- Pengatur unduhan browser akun (1.0.35) ---------- */

// Sesi yang sudah dipasangi will-download (satu handler per
// sesi partisi — webview baru dari partisi yang sama tidak
// mendaftar ulang).
const sesiBerpengaturUnduhan = new Set();

// Kabar unduhan yang terlihat pemilik: notifikasi sistem.
// Klik notifikasi selesai -> berkas disorot di pengelola berkas
// (shell.showItemInFolder). Kegagalan tampil jujur juga.
function kabarUnduhan(judul, isi, jalurBerkas) {
  console.log('[unduhan]', judul, '-', isi);
  try {
    if (!Notification.isSupported()) return;
    const notif = new Notification({ title: judul, body: isi });
    if (jalurBerkas) {
      notif.on('click', () => {
        try { shell.showItemInFolder(jalurBerkas); } catch (err) { /* berkas sudah pindah/hilang */ }
      });
    }
    notif.show();
  } catch (err) { /* notifikasi tidak tersedia: log konsol di atas tetap ada */ }
}

let nomorUnduhan = 0;

/* Status unduhan disiarkan ke renderer supaya progres dan
 * hasil tampil di dalam aplikasi, bukan hanya notifikasi
 * sistem. Renderer menampilkan bilah status di bawah. */
function siarkanStatusUnduhan(isi) {
  const win = BrowserWindow.getAllWindows()[0];
  if (win && !win.isDestroyed()) win.webContents.send('unduhan:status', isi);
}

function pasangPengaturUnduhan(sesi) {
  if (!sesi || sesiBerpengaturUnduhan.has(sesi)) return;
  sesiBerpengaturUnduhan.add(sesi);
  sesi.on('will-download', (_event, item) => {
    // Blob dan data URL tidak membawa nama berkas di URL.
    // Nama diambil dari usulan halaman, lalu mime memberi
    // ekstensi supaya berkas hasil simpan langsung dikenali.
    const nama = namaBerkasUnduhan({
      nama: item.getFilename(),
      url: item.getURL(),
      mime: typeof item.getMimeType === 'function' ? item.getMimeType() : ''
    });
    const id = ++nomorUnduhan;
    const win = BrowserWindow.getAllWindows()[0] || null;
    // Tahan dulu: tanpa setSavePath, Electron menyimpan sendiri
    // sebelum pemilik memilih lokasi. Dialog Simpan bawaan
    // sistem berbawaan folder Downloads pemilik.
    try { item.pause(); } catch (err) { /* item sudah jalan: dialog tetap ditawarkan */ }
    siarkanStatusUnduhan({ id, nama, keadaan: 'menunggu' });
    item.on('updated', (_e, state) => {
      if (state !== 'progressing') return;
      const progres = formatProgresUnduhan(
        item.getReceivedBytes(),
        typeof item.getTotalBytes === 'function' ? item.getTotalBytes() : 0
      );
      siarkanStatusUnduhan(Object.assign({ id, nama, keadaan: 'mengunduh' }, progres));
    });
    let selesaiDicatat = false;
    item.once('done', (_e, state) => {
      if (selesaiDicatat) return;
      selesaiDicatat = true;
      if (state === 'completed') {
        siarkanStatusUnduhan({ id, nama, keadaan: 'selesai', jalur: item.getSavePath() });
        kabarUnduhan('Unduhan selesai', nama + ' - klik untuk membuka di pengelola berkas', item.getSavePath());
      } else if (state === 'interrupted') {
        siarkanStatusUnduhan({ id, nama, keadaan: 'gagal' });
        kabarUnduhan('Unduhan gagal', nama + ' terputus di tengah jalan.');
      } else {
        siarkanStatusUnduhan({ id, nama, keadaan: 'batal' });
      }
      // state 'cancelled' = pemilik sendiri membatalkan dialog.
    });
    dialog.showSaveDialog(win, {
      title: 'Simpan unduhan',
      defaultPath: path.join(app.getPath('downloads'), nama)
    }).then((hasil) => {
      if (hasil.canceled || !hasil.filePath) {
        try { item.cancel(); } catch (err) { /* sudah selesai */ }
        return;
      }
      item.setSavePath(hasil.filePath);
      try { item.resume(); } catch (err) { /* sudah jalan */ }
    }).catch(() => {
      try { item.cancel(); } catch (err) { /* sudah selesai */ }
    });
  });
}

/* ---------- Menu konteks simpan di webview akun (1.0.35) ---------- */

function pasangMenuKonteksWebview(contents) {
  contents.on('context-menu', (_event, params) => {
    const kunci = entriMenuKonteks(params);
    if (!kunci.length) return;
    const unduh = (url) => { if (url) contents.downloadURL(url); };
    const pembuat = {
      'simpan-gambar': () => ({ label: 'Simpan Gambar sebagai…', click: () => unduh(params.srcURL) }),
      'salin-gambar': () => ({ label: 'Salin Gambar', click: () => contents.copyImageAt(params.x, params.y) }),
      'simpan-video': () => ({ label: 'Simpan Video sebagai…', click: () => unduh(params.srcURL) }),
      'simpan-audio': () => ({ label: 'Simpan Audio sebagai…', click: () => unduh(params.srcURL) }),
      'simpan-tautan': () => ({ label: 'Simpan Tautan sebagai…', click: () => unduh(params.linkURL) }),
      'salin-tautan': () => ({ label: 'Salin Alamat Tautan', click: () => clipboard.writeText(params.linkURL || '') }),
      'salin-teks': () => ({ label: 'Salin', role: 'copy' }),
      'potong': () => ({ label: 'Potong', role: 'cut' }),
      'salin-edit': () => ({ label: 'Salin', role: 'copy' }),
      'tempel': () => ({ label: 'Tempel', role: 'paste' }),
      'pemisah': () => ({ type: 'separator' })
    };
    const menu = Menu.buildFromTemplate(kunci.map((k) => pembuat[k]()).filter(Boolean));
    const win = BrowserWindow.getAllWindows()[0] || null;
    menu.popup(win ? { window: win } : undefined);
  });
}

app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));

  // Cegah App Nap / suspensi aplikasi selama aplikasi jalan
  // (1.0.11): sistem dapat menidurkan aplikasi latar, dan webview anggota
  // ikut membeku — persis pola kegagalan berkas lapangan 1.0.10.
  try {
    appSuspensionBlockerId = powerSaveBlocker.start('prevent-app-suspension');
  } catch (err) {
    console.error('powerSaveBlocker gagal dimulai:', err);
  }

  // Startup aman (1.0.57): sinyal siap mematikan pengawas,
  // error renderer masuk renderer.log, folder data dibuka
  // dari layar pemulihan.
  ipcMain.on('app:siap', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.__kmSiap = true;
    percobaanPulihJendela = 0;
  });
  ipcMain.on('app:catat-error', (_event, isi) => catatLogRenderer(String(isi || '')));
  ipcMain.on('app:catat-kuota', (_event, isi) => catatLogKuota(String(isi || '')));
  ipcMain.on('app:catat-relay', (_event, isi) => catatLogRelay(String(isi || '')));
  // Pengingat sesi (1.0.66): renderer meminta notifikasi
  // aplikasi saat sesi yang disetujui waktunya tiba.
  ipcMain.on('app:notifikasi', (_event, isi) => {
    const judul = String((isi && isi.judul) || 'KumpulMuse').slice(0, 120);
    const badan = String((isi && isi.isi) || '').slice(0, 300);
    try {
      if (!Notification.isSupported()) return;
      const notif = new Notification({ title: judul, body: badan });
      notif.on('click', () => {
        const win = BrowserWindow.getAllWindows()[0];
        if (win && !win.isDestroyed()) { win.show(); win.focus(); }
      });
      notif.show();
    } catch (err) { /* notifikasi tidak tersedia di sistem ini */ }
  });
  ipcMain.handle('app:buka-folder-data', async () => {
    const galat = await shell.openPath(app.getPath('userData'));
    return galat ? { ok: false, pesan: galat } : { ok: true };
  });

  ipcMain.handle('store:load', () => store.load());
  // Kamera diagnostik (1.0.8): renderer meminta berkas teks
  // diagnostik ditulis ke folder data aplikasi lewat Store.writeDiag
  // (nama disanitasi di sana). Error ditelan -> null, supaya kegagalan
  // menulis diagnostik tidak pernah mengganggu relay.
  ipcMain.handle('diag:write', (_event, name, content) => {
    try {
      return store.writeDiag(name, content);
    } catch (err) {
      console.error('Gagal menulis berkas diagnostik:', err);
      return null;
    }
  });
  ipcMain.on('store:save', (_event, data) => {
    try {
      store.save(data);
    } catch (err) {
      console.error('Gagal menyimpan data:', err);
    }
  });

  // Hapus agent (1.0.47): sesi login partisi akun itu
  // dibersihkan supaya agent berikutnya tidak mewarisi login
  // agent lama. Renderer hanya mengirim id angka.
  ipcMain.handle('akun:bersihkan-sesi', async (_event, memberId) => {
    const id = Number(memberId);
    if (!Number.isInteger(id) || id <= 0) return { ok: false, pesan: 'Id agent tidak valid.' };
    const sesi = session.fromPartition('persist:mp-akun-' + id);
    await sesi.clearStorageData();
    await sesi.clearCache();
    return { ok: true };
  });

  // Berkas lampiran (1.0.43): renderer menyimpan lampiran
  // data URL lewat dialog Simpan sistem, membuka berkas hasil
  // unduhan, dan menyorotnya di pengelola berkas. Nama selalu
  // dibersihkan di sini, jalur dari renderer tidak dipercaya
  // mentah untuk penulisan.
  ipcMain.handle('berkas:simpan-data', async (_event, isi) => {
    const data = isi || {};
    const cocok = /^data:([^;,]*);base64,([\s\S]*)$/.exec(String(data.dataUrl || ''));
    if (!cocok) return { ok: false, pesan: 'Lampiran tidak terbaca sebagai data berkas.' };
    const nama = namaBerkasUnduhan({ nama: data.nama, mime: data.mime || cocok[1] });
    const win = BrowserWindow.getAllWindows()[0] || null;
    const hasil = await dialog.showSaveDialog(win, {
      title: 'Simpan lampiran',
      defaultPath: path.join(app.getPath('downloads'), nama)
    });
    if (hasil.canceled || !hasil.filePath) return { ok: false, batal: true };
    fs.writeFileSync(hasil.filePath, Buffer.from(cocok[2], 'base64'));
    siarkanStatusUnduhan({ id: ++nomorUnduhan, nama, keadaan: 'selesai', jalur: hasil.filePath });
    return { ok: true, jalur: hasil.filePath, nama };
  });
  ipcMain.handle('berkas:buka', async (_event, jalur) => {
    const s = String(jalur || '');
    if (/^https:\/\//i.test(s)) {
      await shell.openExternal(s);
      return { ok: true };
    }
    if (!s || !fs.existsSync(s)) return { ok: false, pesan: 'Berkas tidak ditemukan.' };
    const galat = await shell.openPath(s);
    return galat ? { ok: false, pesan: galat } : { ok: true };
  });
  ipcMain.handle('berkas:tampil-di-folder', (_event, jalur) => {
    const s = String(jalur || '');
    if (!s || !fs.existsSync(s)) return { ok: false };
    shell.showItemInFolder(s);
    return { ok: true };
  });

  // Folder kerja tugas (1.0.76): folder tim bawaan folder data
  // bagian tugas, subfolder per tugas, lampiran awal tersimpan
  // di sana, berkas hasil dipanen masuk chat dan tab Berkas.
  ipcMain.handle('tugas:siapkan-folder', (_event, isi) => {
    const data = isi || {};
    return FolderKerja.siapkanFolderTugas({
      userData: app.getPath('userData'),
      folderKerjaTim: data.folderKerjaTim,
      tugasId: data.tugasId,
      judul: data.judul,
      lampiran: Array.isArray(data.lampiran) ? data.lampiran.slice(0, 20) : []
    });
  });
  ipcMain.handle('tugas:panen-folder', (_event, isi) => {
    const data = isi || {};
    return FolderKerja.panenFolderTugas({
      userData: app.getPath('userData'),
      folderKerjaTim: data.folderKerjaTim,
      relatif: data.relatif,
      berkasAwal: Array.isArray(data.berkasAwal) ? data.berkasAwal : []
    });
  });
  ipcMain.handle('tugas:buka-folder', async (_event, isi) => {
    const data = isi || {};
    const tim = FolderKerja.folderTim(app.getPath('userData'), data.folderKerjaTim);
    const folder = data.relatif ? FolderKerja.jalurDalam(tim, data.relatif) : tim;
    fs.mkdirSync(folder, { recursive: true });
    const galat = await shell.openPath(folder);
    return galat ? { ok: false, pesan: galat, folder } : { ok: true, folder };
  });


  // Provider API (1.0.36): vault key + panggilan OpenAI-compatible
  // hidup di proses main. Renderer mengirim konfigurasi provider
  // dan pesan; key dibaca dari vault di sini dan tidak pernah
  // dikembalikan, dicatat ke log, atau masuk data aplikasi.
  providerVault = Gateway.buatVault(fs, path, app.getPath('userData'), {
    tersedia: () => {
      try { return safeStorage.isEncryptionAvailable(); } catch (err) { return false; }
    },
    enkripsi: (teks) => safeStorage.encryptString(teks),
    dekripsi: (buf) => safeStorage.decryptString(buf)
  });
  ipcMain.handle('provider:key-status', (_event, providerId) => providerVault.status(providerId));
  ipcMain.handle('provider:set-key', (_event, providerId, key) => providerVault.simpan(providerId, String(key || '')));
  ipcMain.handle('provider:delete-key', (_event, providerId) => { providerVault.hapus(providerId); return providerVault.status(providerId); });
  ipcMain.handle('provider:test', async (_event, provider, keyBaru) => {
    const key = keyBaru ? String(keyBaru) : providerVault.ambil(provider && provider.id);
    return Gateway.tesKoneksi(fetch, provider, key, 30000);
  });
  ipcMain.handle('provider:chat', async (_event, provider, messages, opsi) => {
    const key = providerVault.ambil(provider && provider.id);
    return Gateway.chatCompletion(fetch, provider, key, messages, 120000, opsi || {});
  });

  // Plugin MCP (1.0.68): klien MCP stdio dan HTTP hidup di
  // proses main. Variabel lingkungan plugin tersimpan di vault
  // terenkripsi yang sama dengan API key, id khusus per plugin,
  // dan tidak pernah dikembalikan ke renderer. Renderer hanya
  // mengirim konfigurasi plugin dan menerima daftar tool serta
  // hasil panggilan tool.
  const manajerPlugin = new ManajerPlugin({
    scriptBerkas: path.join(__dirname, 'mcp-berkas.js')
  });
  const idVaultEnvPlugin = (pluginId) => 'plugin-env-' + String(pluginId);
  function envPlugin(pluginId, envBaruTeks) {
    if (envBaruTeks) {
      const hasil = PluginMcp.parseEnv(envBaruTeks);
      if (!hasil.ok) throw new Error(hasil.galat);
      return hasil.env;
    }
    try {
      const teks = providerVault.ambil(idVaultEnvPlugin(pluginId));
      return teks ? JSON.parse(teks) : {};
    } catch (err) { return {}; }
  }
  function pluginSiap(pluginMentah) {
    const hasil = PluginMcp.validasiPlugin(pluginMentah || {});
    if (!hasil.ok) throw new Error(hasil.galat);
    return Object.assign({ id: Number(pluginMentah && pluginMentah.id) || 0,
      katalogId: String((pluginMentah && pluginMentah.katalogId) || '') }, hasil.plugin);
  }
  /* OAuth MCP (1.0.79): token dan pendaftaran klien hidup
   * di vault terenkripsi yang sama, id khusus per plugin.
   * Browser hanya membuka halaman otorisasi resmi dari
   * metadata authorization server. */
  const idVaultOauthPlugin = (pluginId) => 'plugin-oauth-' + String(pluginId);
  const idVaultKlienOauthPlugin = (pluginId) => 'plugin-oauth-klien-' + String(pluginId);
  const oauthBerjalan = new Map();
  function bacaVaultPluginJson(id) {
    try {
      const teks = providerVault.ambil(id);
      return teks ? JSON.parse(teks) : null;
    } catch (err) { return null; }
  }
  async function envDenganTokenOauth(plugin, env) {
    const hasil = Object.assign({}, env || {});
    if (plugin.jenis !== 'http' || hasil.HEADER_AUTHORIZATION) return hasil;
    let catatan = bacaVaultPluginJson(idVaultOauthPlugin(plugin.id));
    if (!catatan || !catatan.accessToken) return hasil;
    if (catatan.kedaluwarsaPada < Date.now() + 60000 && catatan.refreshToken) {
      try {
        catatan = await McpOauth.segarkanToken(fetch, catatan);
        providerVault.simpan(idVaultOauthPlugin(plugin.id), JSON.stringify(catatan));
      } catch (err) { /* token lama dicoba, 401 memicu masuk lagi */ }
    }
    hasil.HEADER_AUTHORIZATION = 'Bearer ' + catatan.accessToken;
    return hasil;
  }
  async function masukOauthPlugin(plugin, tantangan) {
    const daftarBatal = {};
    oauthBerjalan.set(Number(plugin.id), daftarBatal);
    try {
      const catatan = await McpOauth.masukOauth(plugin, tantangan || {}, {
        fetchImpl: fetch,
        bukaBrowser: async (alamat) => {
          const u = McpOauth.urlAman(alamat, true);
          if (!u) throw new Error('Alamat otorisasi OAuth tidak valid.');
          const win = BrowserWindow.getAllWindows()[0];
          if (win && !win.isDestroyed()) {
            win.webContents.send('plugin:masuk-dimulai', { pluginId: plugin.id });
          }
          await shell.openExternal(u.toString());
        },
        klienTersimpan: bacaVaultPluginJson(idVaultKlienOauthPlugin(plugin.id)),
        simpanKlien: (klien) => providerVault.simpan(
          idVaultKlienOauthPlugin(plugin.id), JSON.stringify(klien)),
        daftarBatal
      });
      providerVault.simpan(idVaultOauthPlugin(plugin.id), JSON.stringify(catatan));
      return catatan;
    } finally {
      oauthBerjalan.delete(Number(plugin.id));
    }
  }
  /* Satu jalur untuk Hubungkan dan panggil tool: coba dulu,
   * 401 berarti masuk OAuth lalu coba sekali lagi. Server
   * tanpa pendaftaran klien dinamis mengembalikan penanda
   * token manual untuk kartu petunjuk di renderer. */
  async function denganOauthPlugin(plugin, env, kerja) {
    const envAwal = await envDenganTokenOauth(plugin, env);
    try {
      return await kerja(envAwal);
    } catch (err) {
      if (!err || !err.perluMasuk || plugin.jenis !== 'http' ||
          (env && env.HEADER_AUTHORIZATION)) throw err;
      try {
        await masukOauthPlugin(plugin, err.tantanganOauth);
      } catch (errMasuk) {
        if (errMasuk && errMasuk.perluTokenManual) {
          return { perluTokenManual: true, pesan: errMasuk.message };
        }
        throw errMasuk;
      }
      return kerja(await envDenganTokenOauth(plugin, env));
    }
  }
  ipcMain.handle('plugin:env-status', (_event, pluginId) =>
    providerVault.status(idVaultEnvPlugin(pluginId)));
  ipcMain.handle('plugin:env-simpan', (_event, pluginId, teks) => {
    const hasil = PluginMcp.parseEnv(teks);
    if (!hasil.ok) throw new Error(hasil.galat);
    if (!Object.keys(hasil.env).length) {
      providerVault.hapus(idVaultEnvPlugin(pluginId));
    } else {
      providerVault.simpan(idVaultEnvPlugin(pluginId), JSON.stringify(hasil.env));
    }
    return providerVault.status(idVaultEnvPlugin(pluginId));
  });
  ipcMain.handle('plugin:env-hapus', (_event, pluginId) => {
    providerVault.hapus(idVaultEnvPlugin(pluginId));
    providerVault.hapus(idVaultOauthPlugin(pluginId));
    providerVault.hapus(idVaultKlienOauthPlugin(pluginId));
    return providerVault.status(idVaultEnvPlugin(pluginId));
  });
  /* Plugin Google Drive (1.0.75) memakai tautan OAuth yang
   * sudah ada. Toolnya membaca daftar berkas yang dibuat
   * aplikasi ini, sesuai scope drive.file. */
  const TOOL_DRIVE = [
    { name: 'daftar_berkas_drive', description: 'Daftar berkas terbaru di Google Drive yang dibuat KumpulMuse.',
      inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
    { name: 'cari_berkas_drive', description: 'Cari berkas Google Drive berdasarkan kata pada nama berkas.',
      inputSchema: { type: 'object', properties: { kata: { type: 'string' } }, required: ['kata'] },
      annotations: { readOnlyHint: true } }
  ];
  async function hubungkanDrive() {
    const token = await tokenDriveSegar();
    if (!token) {
      const err = new Error('Akun Google belum tertaut. Selesaikan masuk di browser, lalu hubungkan lagi.');
      err.perluMasuk = true;
      err.alamatMasuk = '';
      throw err;
    }
    const akun = bacaVaultJson(DRIVE_AKUN_ID);
    return { tools: TOOL_DRIVE, serverInfo: akun && akun.email ? akun.email : 'Google Drive tertaut' };
  }
  ipcMain.handle('plugin:hubungkan', async (_event, pluginMentah, envBaruTeks) => {
    const plugin = pluginSiap(pluginMentah);
    if (plugin.jenis === 'drive') {
      try {
        return await hubungkanDrive();
      } catch (err) {
        if (err && err.perluMasuk) return { perluMasuk: true, pesan: err.message };
        throw err;
      }
    }
    return denganOauthPlugin(plugin, envPlugin(plugin.id, envBaruTeks),
      (env) => manajerPlugin.hubungkan(plugin, env));
  });
  /* Tombol Masuk menjalankan alur yang sama: sambungan
   * dicoba, 401 membuka halaman otorisasi resmi. */
  ipcMain.handle('plugin:masuk', async (_event, pluginMentah) => {
    const plugin = pluginSiap(pluginMentah);
    return denganOauthPlugin(plugin, envPlugin(plugin.id),
      (env) => manajerPlugin.hubungkan(plugin, env));
  });
  ipcMain.handle('plugin:masuk-batal', (_event, pluginId) => {
    const daftarBatal = oauthBerjalan.get(Number(pluginId));
    if (daftarBatal && daftarBatal.batal) daftarBatal.batal();
    return { ok: true };
  });
  /* Token akses pribadi untuk server tanpa pendaftaran
   * klien dinamis. Disimpan sebagai header Authorization
   * di vault variabel lingkungan plugin yang sama. */
  ipcMain.handle('plugin:token-manual', (_event, pluginId, token) => {
    const bersih = String(token || '').trim();
    if (!bersih) throw new Error('Token akses pribadi belum diisi.');
    const env = envPlugin(pluginId);
    env.HEADER_AUTHORIZATION = /^Bearer\s+/i.test(bersih) ? bersih : 'Bearer ' + bersih;
    providerVault.simpan(idVaultEnvPlugin(pluginId), JSON.stringify(env));
    return providerVault.status(idVaultEnvPlugin(pluginId));
  });
  ipcMain.handle('plugin:panggil', async (_event, pluginMentah, namaTool, argumen) => {
    const plugin = pluginSiap(pluginMentah);
    if (plugin.jenis === 'drive') {
      const token = await tokenDriveSegar();
      if (!token) throw new Error('Akun Google belum tertaut. Buka menu Plugin lalu hubungkan Google Drive.');
      const kata = namaTool === 'cari_berkas_drive' ? String((argumen && argumen.kata) || '') : '';
      const berkas = await Drive.daftarBerkas(fetch, token, kata);
      const teks = berkas.length
        ? berkas.map((b) => b.name + ' (' + (b.mime || 'berkas') + ') ' + b.url).join('\n')
        : 'Tidak ada berkas yang cocok.';
      return { hasil: { content: [{ type: 'text', text: teks }] }, serverInfo: 'Google Drive tertaut' };
    }
    const hasilPanggil = await denganOauthPlugin(plugin, envPlugin(plugin.id),
      (env) => manajerPlugin.panggil(plugin, env, String(namaTool || ''), argumen || {}));
    if (hasilPanggil && hasilPanggil.perluTokenManual) {
      throw new Error(hasilPanggil.pesan);
    }
    return hasilPanggil;
  });
  ipcMain.handle('plugin:putuskan', (_event, pluginId) => {
    manajerPlugin.putuskan(pluginId);
    return { ok: true };
  });
  app.on('before-quit', () => manajerPlugin.putuskanSemua());

  // Google Drive (1.0.53): kredensial OAuth developer dan
  // token akun pengguna hidup di vault terenkripsi yang sama,
  // id khusus. Renderer hanya menerima status dan tautan
  // hasil unggah. Login Google berjalan di browser sistem
  // lewat alur loopback resmi aplikasi desktop.
  const DRIVE_KREDENSIAL_ID = 'google-drive-kredensial';
  const DRIVE_TOKEN_ID = 'google-drive-token';
  const DRIVE_AKUN_ID = 'google-drive-akun';
  function bacaVaultJson(id) {
    try {
      const teks = providerVault.ambil(id);
      return teks ? JSON.parse(teks) : null;
    } catch (err) { return null; }
  }
  function statusDrive() {
    const kredensial = bacaVaultJson(DRIVE_KREDENSIAL_ID);
    const token = bacaVaultJson(DRIVE_TOKEN_ID);
    const akun = bacaVaultJson(DRIVE_AKUN_ID);
    return {
      kredensialAda: !!(kredensial && kredensial.clientId && kredensial.clientSecret),
      tertaut: !!(token && (token.refreshToken || token.accessToken)),
      akun: akun || null,
      terenkripsi: providerVault.status(DRIVE_TOKEN_ID).terenkripsi
    };
  }
  async function tokenDriveSegar() {
    const kredensial = bacaVaultJson(DRIVE_KREDENSIAL_ID);
    let token = bacaVaultJson(DRIVE_TOKEN_ID);
    if (!kredensial || !token) return null;
    if (token.accessToken && token.kedaluwarsaPada > Date.now() + 60000) return token.accessToken;
    if (!token.refreshToken) return null;
    token = await Drive.segarkanToken(fetch, kredensial, token.refreshToken);
    providerVault.simpan(DRIVE_TOKEN_ID, JSON.stringify(token));
    return token.accessToken;
  }
  ipcMain.handle('drive:status', () => statusDrive());
  ipcMain.handle('drive:simpan-kredensial', (_event, isi) => {
    const clientId = String((isi && isi.clientId) || '').trim();
    const clientSecret = String((isi && isi.clientSecret) || '').trim();
    if (!clientId || !clientSecret) {
      throw new Error('Client ID dan client secret Google perlu diisi dulu. Panduannya ada di bagian Google Drive Pengaturan.');
    }
    providerVault.simpan(DRIVE_KREDENSIAL_ID, JSON.stringify({ clientId, clientSecret }));
    return statusDrive();
  });
  ipcMain.handle('drive:tautkan', async () => {
    const kredensial = bacaVaultJson(DRIVE_KREDENSIAL_ID);
    if (!kredensial || !kredensial.clientId || !kredensial.clientSecret) {
      throw new Error('Isi client ID dan client secret Google dulu, lalu tekan Tautkan akun Google.');
    }
    const state = crypto.randomBytes(16).toString('hex');
    const server = http.createServer();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const redirectUri = 'http://127.0.0.1:' + server.address().port + '/';
    const tunggu = Drive.tungguKodeOauth(server, state);
    await shell.openExternal(Drive.urlOtorisasi(kredensial.clientId, redirectUri, state));
    const hasil = await tunggu;
    const token = await Drive.tukarKode(fetch, kredensial, hasil.code, redirectUri);
    providerVault.simpan(DRIVE_TOKEN_ID, JSON.stringify(token));
    try {
      const akun = await Drive.infoAkun(fetch, token.accessToken);
      providerVault.simpan(DRIVE_AKUN_ID, JSON.stringify(akun));
    } catch (err) { /* nama akun hanya pelengkap status */ }
    return statusDrive();
  });
  ipcMain.handle('drive:putuskan', () => {
    providerVault.hapus(DRIVE_TOKEN_ID);
    providerVault.hapus(DRIVE_AKUN_ID);
    return statusDrive();
  });
  async function unggahDriveDariRenderer(isi) {
    const accessToken = await tokenDriveSegar();
    if (!accessToken) {
      throw new Error('Akun Google belum tertaut. Buka Pengaturan bagian Google Drive lalu tautkan akun dulu.');
    }
    const cocok = /^data:([^;,]*);base64,([\s\S]*)$/.exec(String((isi && isi.dataUrl) || ''));
    if (!cocok) throw new Error('Berkas tidak terbaca sebagai data base64.');
    const data = Buffer.from(cocok[2], 'base64');
    if (data.length > 200 * 1024 * 1024) throw new Error('Berkas melebihi batas unggah Drive 200 MB.');
    const folderUtamaId = await Drive.pastikanFolder(fetch, accessToken, 'KumpulMuse');
    const namaFolderAgent = String((isi && isi.folderAgent) || '').trim()
      ? bersihkanNamaBerkas(String(isi.folderAgent)).trim() : '';
    const folderId = namaFolderAgent
      ? await Drive.pastikanFolder(fetch, accessToken, namaFolderAgent, folderUtamaId)
      : folderUtamaId;
    const hasil = await Drive.unggahBerkas(fetch, accessToken, {
      name: bersihkanNamaBerkas(String((isi && isi.name) || 'lampiran')),
      mime: String((isi && isi.mime) || cocok[1] || 'application/octet-stream'),
      data
    }, folderId);
    return {
      name: hasil.name, mime: hasil.mime, size: hasil.size,
      url: hasil.url, driveId: hasil.driveId,
      jenis: String((isi && isi.jenis) || 'dokumen'), sumber: 'drive'
    };
  }
  ipcMain.handle('drive:unggah-berkas', async (_event, isi) => unggahDriveDariRenderer(isi));
  ipcMain.handle('drive:unggah-video', async (_event, isi) => unggahDriveDariRenderer(isi));


  // Pembaruan (1.0.38): electron-updater membaca GitHub Releases
  // repo privat kumpulmuse. Token GitHub milik pengguna disimpan
  // di vault terenkripsi yang sama dengan API key provider, id
  // khusus, dan tidak pernah dikembalikan ke renderer.
  const TOKEN_ID = 'github-token-pembaruan';
  let autoUpdater = null;
  let pembaruanSiapPasang = false;
  function ambilUpdater() {
    if (!autoUpdater) {
      autoUpdater = require('electron-updater').autoUpdater;
      autoUpdater.autoDownload = false;
      autoUpdater.autoInstallOnAppQuit = false;
      const kirim = (kanal, isi) => {
        const win = BrowserWindow.getAllWindows()[0];
        if (win && !win.isDestroyed()) win.webContents.send(kanal, isi);
      };
      autoUpdater.on('download-progress', (progres) => {
        kirim('update:progress', Pembaruan.formatProgres(progres));
      });
      autoUpdater.on('update-downloaded', (info) => {
        pembaruanSiapPasang = true;
        kirim('update:downloaded', { versiBaru: Pembaruan.bersihVersi(info && info.version) });
      });
      autoUpdater.on('error', (err) => {
        kirim('update:error', { pesan: pesanGalatPembaruan(err) });
      });
    }
    return autoUpdater;
  }
  function pesanGalatPembaruan(err) {
    const teks = String((err && err.message) || err || '');
    if (/401|403|404|not found|unauthorized/i.test(teks)) {
      return 'Token GitHub ditolak atau tidak punya akses ke repo privat ini. Periksa tokennya, lalu coba lagi.';
    }
    return 'Cek pembaruan gagal. Periksa koneksi internet, lalu coba lagi.';
  }
  function lingkunganPaket() {
    let adaUninstaller = false;
    if (process.platform === 'win32') {
      try {
        adaUninstaller = fs.existsSync(path.join(path.dirname(app.getPath('exe')), 'Uninstall KumpulMuse.exe'));
      } catch (err) { adaUninstaller = false; }
    }
    return {
      platform: process.platform,
      appImage: !!process.env.APPIMAGE,
      adaUninstaller
    };
  }
  function statusPembaruan() {
    const token = providerVault.status(TOKEN_ID);
    return {
      versi: app.getVersion(),
      dukungOtomatis: Pembaruan.dukungPasangOtomatis(lingkunganPaket()),
      tokenAda: token.ada,
      tokenTerenkripsi: token.terenkripsi,
      siapPasang: pembaruanSiapPasang,
      tautan: Pembaruan.tautanRelease()
    };
  }
  ipcMain.handle('update:status', () => statusPembaruan());
  ipcMain.handle('update:set-token', (_event, token) => {
    providerVault.simpan(TOKEN_ID, String(token || '').trim());
    return statusPembaruan();
  });
  ipcMain.handle('update:delete-token', () => {
    providerVault.hapus(TOKEN_ID);
    return statusPembaruan();
  });
  ipcMain.handle('update:check', async () => {
    const dasar = statusPembaruan();
    if (!app.isPackaged) {
      return Object.assign(dasar, {
        keadaan: 'dev',
        pesan: 'Mode pengembangan tidak mengecek pembaruan. Cek pembaruan bekerja pada aplikasi hasil pemasangan.'
      });
    }
    let token = '';
    try { token = providerVault.ambil(TOKEN_ID); } catch (err) { token = ''; }
    if (!token) return Object.assign(dasar, Pembaruan.pesanButuhToken());
    try {
      if (dasar.dukungOtomatis) {
        const updater = ambilUpdater();
        updater.setFeedURL({
          provider: 'github',
          owner: Pembaruan.REPO_OWNER,
          repo: Pembaruan.REPO_NAME,
          private: true,
          token
        });
        const hasil = await updater.checkForUpdates();
        const info = hasil && hasil.updateInfo;
        return Object.assign(dasar, Pembaruan.keadaanDariFeed(app.getVersion(), info));
      }
      // deb dan zip: cek lewat GitHub API, pasangnya manual.
      const resp = await fetch(
        'https://api.github.com/repos/' + Pembaruan.REPO_OWNER + '/' + Pembaruan.REPO_NAME + '/releases/latest',
        { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } }
      );
      if (!resp.ok) throw new Error('GitHub API ' + resp.status);
      const rilis = await resp.json();
      const hasil = Pembaruan.keadaanDariFeed(app.getVersion(), {
        version: rilis.tag_name,
        releaseNotes: rilis.body || ''
      });
      if (hasil.keadaan === 'tersedia') {
        hasil.pesan += ' ' + Pembaruan.pesanFormatManual();
        hasil.tautan = rilis.html_url || Pembaruan.tautanRelease(hasil.versiBaru);
      }
      return Object.assign(dasar, hasil);
    } catch (err) {
      return Object.assign(dasar, { keadaan: 'galat', pesan: pesanGalatPembaruan(err) });
    }
  });
  ipcMain.handle('update:download', async () => {
    const dasar = statusPembaruan();
    if (!dasar.dukungOtomatis) {
      return Object.assign(dasar, { keadaan: 'manual', pesan: Pembaruan.pesanFormatManual() });
    }
    try {
      await ambilUpdater().downloadUpdate();
      return Object.assign(statusPembaruan(), { keadaan: 'mengunduh', pesan: 'Unduhan pembaruan dimulai.' });
    } catch (err) {
      return Object.assign(dasar, { keadaan: 'galat', pesan: pesanGalatPembaruan(err) });
    }
  });
  ipcMain.handle('update:install', () => {
    if (!pembaruanSiapPasang) return { ok: false };
    ambilUpdater().quitAndInstall(false, true);
    return { ok: true };
  });
  ipcMain.handle('update:open-release', (_event, versi) => {
    shell.openExternal(Pembaruan.tautanRelease(versi || ''));
    return { ok: true };
  });


  // Sinkron perangkat (1.0.38): HP Android terhubung lewat QR
  // code seperti WhatsApp Web. Server WebSocket jalan di
  // jaringan lokal, pesan terenkripsi ujung ke ujung. Snapshot
  // datang dari renderer, aksi dari HP diteruskan ke renderer
  // supaya relay dan data tetap satu sumber kebenaran.
  const berkasPerangkat = path.join(app.getPath('userData'), 'sinkron-perangkat.json');
  let snapshotTerakhir = null;
  let galatSinkron = '';
  const kirimKeRenderer = (kanal, isi) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win && !win.isDestroyed()) win.webContents.send(kanal, isi);
  };
  const serverSinkron = new Sinkron.ServerSinkron({
    vault: providerVault,
    namaDesktop: 'KumpulMuse desktop',
    muatPerangkat: () => {
      try { return JSON.parse(fs.readFileSync(berkasPerangkat, 'utf8')); }
      catch (err) { return []; }
    },
    simpanPerangkat: (daftar) => {
      try { fs.writeFileSync(berkasPerangkat, JSON.stringify(daftar, null, 2), 'utf8'); }
      catch (err) { console.error('Gagal menyimpan daftar perangkat:', err && err.message); }
    },
    ambilSnapshot: () => snapshotTerakhir,
    onAksi: (perangkat, pesan) => kirimKeRenderer('sinkron:aksi', { perangkat, pesan }),
    onPerangkatBerubah: (daftar) => {
      kirimKeRenderer('sinkron:perangkat', daftar);
      try {
        if (manajerRelay.aktif) {
          manajerRelay.tutupRuangPasangan();
          manajerRelay.segarkanRuang();
        }
      } catch (err) { /* manajer relay belum dibuat */ }
    }
  });
  // Relay online (1.0.54): desktop menyambung keluar ke
  // server relay supaya HP bisa sinkron dari jaringan mana
  // pun. Alamat relay tersimpan lokal, sambungan hidup lagi
  // sendiri saat aplikasi dibuka. Jalur lokal tetap jalan
  // sebagai cadangan.
  const berkasRelay = path.join(app.getPath('userData'), 'relay.json');
  let relayTersimpan = { alamat: '', aktif: false };
  try { relayTersimpan = Object.assign(relayTersimpan, JSON.parse(fs.readFileSync(berkasRelay, 'utf8'))); }
  catch (err) { /* belum pernah diatur */ }
  const manajerRelay = new ManajerRelayDesktop({
    serverSinkron,
    onStatus: (st) => kirimKeRenderer('relay:status', st)
  });
  function simpanRelay() {
    try {
      fs.writeFileSync(berkasRelay, JSON.stringify({
        alamat: manajerRelay.alamat, aktif: manajerRelay.aktif
      }, null, 2), 'utf8');
    } catch (err) { console.error('Gagal menyimpan alamat relay:', err && err.message); }
  }
  if (relayTersimpan.aktif && relayTersimpan.alamat) {
    try { manajerRelay.hubungkan(relayTersimpan.alamat); }
    catch (err) { console.error('Relay tersimpan tidak jalan:', err && err.message); }
  }
  ipcMain.handle('relay:status', () => manajerRelay.status());
  ipcMain.handle('relay:hubungkan', (_event, alamat) => {
    const bersih = normalisasiAlamatRelay(alamat);
    if (!bersih) throw new Error('Alamat relay tidak terbaca. Contoh: wss://relay.contoh.com/relay');
    const st = manajerRelay.hubungkan(bersih);
    simpanRelay();
    return st;
  });
  ipcMain.handle('relay:putuskan', () => {
    const st = manajerRelay.putuskan();
    simpanRelay();
    return st;
  });
  serverSinkron.mulai().catch((err) => {
    galatSinkron = 'Server sinkron tidak bisa jalan di port ' + Sinkron.PORT_BAWAAN +
      '. Port itu mungkin dipakai aplikasi lain.';
    console.error('Server sinkron gagal:', err && err.message);
  });
  function statusSinkron() {
    return {
      url: serverSinkron.urlSinkron(),
      perangkat: serverSinkron.daftarPerangkat(),
      kodeAktif: !!serverSinkron.kodeTertunda,
      relay: manajerRelay.status(),
      kedaluwarsa: serverSinkron.kodeTertunda ? serverSinkron.kodeTertunda.kedaluwarsa : null,
      galat: galatSinkron
    };
  }
  ipcMain.handle('sinkron:status', () => statusSinkron());
  ipcMain.handle('sinkron:buat-qr', async () => {
    const relayAktif = manajerRelay.aktif && manajerRelay.alamat
      ? { alamat: manajerRelay.alamat } : null;
    const hasil = serverSinkron.buatKodePasang(relayAktif);
    if (hasil.ruangPasangan) manajerRelay.bukaRuangPasangan(hasil.ruangPasangan);
    const svg = await QRCode.toString(hasil.teksQr, { type: 'svg', margin: 1, width: 264 });
    return Object.assign(statusSinkron(), { svg });
  });
  ipcMain.handle('sinkron:batal-qr', () => {
    serverSinkron.batalkanKodePasang();
    manajerRelay.tutupRuangPasangan();
    return statusSinkron();
  });
  ipcMain.handle('sinkron:cabut', (_event, deviceId) => {
    serverSinkron.cabutPerangkat(String(deviceId || ''));
    return statusSinkron();
  });
  ipcMain.on('sinkron:snapshot', (_event, snapshot) => {
    snapshotTerakhir = snapshot;
    serverSinkron.siarkanSnapshot();
  });
  // Hasil aksi dari HP, misalnya tambah agent ditolak karena
  // penuh, dikirim balik ke perangkat yang meminta supaya
  // pesannya tampil jelas di HP.
  ipcMain.on('sinkron:hasil-aksi', (_event, isi) => {
    if (!isi || !isi.deviceId) return;
    serverSinkron.kirimKePerangkat(String(isi.deviceId), {
      jenis: 'hasil-aksi',
      ok: !!isi.ok,
      pesan: String(isi.pesan || '')
    });
  });
  app.on('before-quit', () => { manajerRelay.putuskan(); serverSinkron.berhenti(); });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
