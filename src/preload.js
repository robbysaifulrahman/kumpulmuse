'use strict';
/* Jembatan aman renderer <-> proses utama: penyimpanan data +
 * penulisan berkas diagnostik (1.0.8) ke folder data aplikasi. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Startup aman (1.0.57): renderer memberi tahu proses main
  // sesudah tampilan pertama siap, mencatat error ke log lokal,
  // dan membuka folder data dari layar pemulihan.
  appSiap: () => ipcRenderer.send('app:siap'),
  bukaFolderData: () => ipcRenderer.invoke('app:buka-folder-data'),
  catatErrorRenderer: (isi) => ipcRenderer.send('app:catat-error', String(isi || '')),
  // Kuota token (1.0.60): cuplikan diagnostik yang sudah
  // disanitasi renderer dicatat ke kuota.log folder data.
  catatLogKuota: (isi) => ipcRenderer.send('app:catat-kuota', String(isi || '').slice(0, 4000)),
  catatLogRelay: (isi) => ipcRenderer.send('app:catat-relay', String(isi || '').slice(0, 500)),
  notifikasiAplikasi: (judul, isi) => ipcRenderer.send('app:notifikasi', { judul, isi }),
  loadData: () => ipcRenderer.invoke('store:load'),
  saveData: (data) => ipcRenderer.send('store:save', data),
  bersihkanSesiAkun: (memberId) => ipcRenderer.invoke('akun:bersihkan-sesi', memberId),
  writeDiag: (name, content) => ipcRenderer.invoke('diag:write', name, content),
  // Provider API (1.0.36): key hanya berjalan satu arah ke proses
  // main. Renderer menerima status dan hasil panggilan, tidak
  // pernah menerima key kembali.
  providerKeyStatus: (providerId) => ipcRenderer.invoke('provider:key-status', providerId),
  providerSetKey: (providerId, key) => ipcRenderer.invoke('provider:set-key', providerId, key),
  providerDeleteKey: (providerId) => ipcRenderer.invoke('provider:delete-key', providerId),
  providerTest: (provider, keyBaru) => ipcRenderer.invoke('provider:test', provider, keyBaru),
  providerChat: (provider, messages, opsi) => ipcRenderer.invoke('provider:chat', provider, messages, opsi),
  // Plugin MCP (1.0.68): variabel lingkungan satu arah ke
  // proses main, renderer menerima status, daftar tool, dan
  // hasil panggilan saja.
  pluginEnvStatus: (pluginId) => ipcRenderer.invoke('plugin:env-status', pluginId),
  pluginEnvSimpan: (pluginId, teks) => ipcRenderer.invoke('plugin:env-simpan', pluginId, teks),
  pluginEnvHapus: (pluginId) => ipcRenderer.invoke('plugin:env-hapus', pluginId),
  pluginHubungkan: (plugin, envBaru) => ipcRenderer.invoke('plugin:hubungkan', plugin, envBaru),
  pluginPanggil: (plugin, namaTool, argumen) => ipcRenderer.invoke('plugin:panggil', plugin, namaTool, argumen),
  pluginPutuskan: (pluginId) => ipcRenderer.invoke('plugin:putuskan', pluginId),
  pluginMasuk: (plugin) => ipcRenderer.invoke('plugin:masuk', plugin),
  pluginMasukBatal: (pluginId) => ipcRenderer.invoke('plugin:masuk-batal', pluginId),
  pluginTokenManual: (pluginId, token) => ipcRenderer.invoke('plugin:token-manual', pluginId, token),
  onPluginMasukDimulai: (fn) => ipcRenderer.on('plugin:masuk-dimulai', (_e, isi) => fn(isi)),
  // Pembaruan (1.0.38): token hanya berjalan satu arah ke proses
  // main, sama seperti API key. Renderer menerima status saja.
  updateStatus: () => ipcRenderer.invoke('update:status'),
  updateCheck: () => ipcRenderer.invoke('update:check'),
  updateDownload: () => ipcRenderer.invoke('update:download'),
  updateInstall: () => ipcRenderer.invoke('update:install'),
  updateSetToken: (token) => ipcRenderer.invoke('update:set-token', token),
  updateDeleteToken: () => ipcRenderer.invoke('update:delete-token'),
  updateOpenRelease: (versi) => ipcRenderer.invoke('update:open-release', versi),
  onUpdateProgress: (fn) => ipcRenderer.on('update:progress', (_e, isi) => fn(isi)),
  onUpdateDownloaded: (fn) => ipcRenderer.on('update:downloaded', (_e, isi) => fn(isi)),
  onUpdateError: (fn) => ipcRenderer.on('update:error', (_e, isi) => fn(isi)),
  // Sinkron perangkat (1.0.38): QR pairing dan daftar
  // perangkat. Kunci sesi tidak pernah sampai ke renderer.
  // Snapshot dikirim renderer ke proses main untuk HP, aksi
  // dari HP diteruskan balik ke renderer.
  sinkronStatus: () => ipcRenderer.invoke('sinkron:status'),
  sinkronBuatQr: () => ipcRenderer.invoke('sinkron:buat-qr'),
  sinkronBatalQr: () => ipcRenderer.invoke('sinkron:batal-qr'),
  sinkronCabut: (deviceId) => ipcRenderer.invoke('sinkron:cabut', deviceId),
  sinkronKirimSnapshot: (snapshot) => ipcRenderer.send('sinkron:snapshot', snapshot),
  sinkronKirimHasilAksi: (isi) => ipcRenderer.send('sinkron:hasil-aksi', isi),
  onSinkronAksi: (fn) => ipcRenderer.on('sinkron:aksi', (_e, isi) => fn(isi)),
  onSinkronPerangkat: (fn) => ipcRenderer.on('sinkron:perangkat', (_e, isi) => fn(isi)),
  // Berkas dan unduhan (1.0.43): simpan lampiran data URL,
  // buka berkas hasil unduhan, sorot di pengelola berkas, dan
  // dengarkan progres unduhan blob dari webview akun.
  simpanBerkasData: (isi) => ipcRenderer.invoke('berkas:simpan-data', isi),
  // Folder kerja tugas (1.0.76).
  tugasSiapkanFolder: (isi) => ipcRenderer.invoke('tugas:siapkan-folder', isi),
  tugasPanenFolder: (isi) => ipcRenderer.invoke('tugas:panen-folder', isi),
  tugasBukaFolder: (isi) => ipcRenderer.invoke('tugas:buka-folder', isi),
  bukaBerkas: (jalur) => ipcRenderer.invoke('berkas:buka', jalur),
  tampilBerkasDiFolder: (jalur) => ipcRenderer.invoke('berkas:tampil-di-folder', jalur),
  onUnduhanStatus: (fn) => ipcRenderer.on('unduhan:status', (_e, isi) => fn(isi)),
  // Google Drive (1.0.53): kredensial dan token satu arah ke
  // proses main, renderer menerima status dan tautan saja.
  driveStatus: () => ipcRenderer.invoke('drive:status'),
  driveSimpanKredensial: (isi) => ipcRenderer.invoke('drive:simpan-kredensial', isi),
  driveTautkan: () => ipcRenderer.invoke('drive:tautkan'),
  drivePutuskan: () => ipcRenderer.invoke('drive:putuskan'),
  driveUnggahVideo: (isi) => ipcRenderer.invoke('drive:unggah-video', isi),
  driveUnggahBerkas: (isi) => ipcRenderer.invoke('drive:unggah-berkas', isi),
  // Relay online (1.0.54): alamat relay dan status sambungan.
  relayStatus: () => ipcRenderer.invoke('relay:status'),
  relayHubungkan: (alamat) => ipcRenderer.invoke('relay:hubungkan', alamat),
  relayPutuskan: () => ipcRenderer.invoke('relay:putuskan'),
  onRelayStatus: (fn) => ipcRenderer.on('relay:status', (_e, isi) => fn(isi))
});
