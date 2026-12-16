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
const QRCode = require('qrcode');
const fs = require('fs');

let store = null;
let providerVault = null;
let appSuspensionBlockerId = null;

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
  ipcMain.handle('provider:chat', async (_event, provider, messages) => {
    const key = providerVault.ambil(provider && provider.id);
    const balasan = await Gateway.chatCompletion(fetch, provider, key, messages, 120000);
    return { balasan };
  });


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
    onPerangkatBerubah: (daftar) => kirimKeRenderer('sinkron:perangkat', daftar)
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
      kedaluwarsa: serverSinkron.kodeTertunda ? serverSinkron.kodeTertunda.kedaluwarsa : null,
      galat: galatSinkron
    };
  }
  ipcMain.handle('sinkron:status', () => statusSinkron());
  ipcMain.handle('sinkron:buat-qr', async () => {
    const hasil = serverSinkron.buatKodePasang();
    const svg = await QRCode.toString(hasil.teksQr, { type: 'svg', margin: 1, width: 264 });
    return Object.assign(statusSinkron(), { svg });
  });
  ipcMain.handle('sinkron:batal-qr', () => {
    serverSinkron.batalkanKodePasang();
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
  app.on('before-quit', () => serverSinkron.berhenti());

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
