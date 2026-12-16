'use strict';
/* Jembatan aman renderer <-> proses utama: penyimpanan data +
 * penulisan berkas diagnostik (1.0.8) ke folder data aplikasi. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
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
  providerChat: (provider, messages) => ipcRenderer.invoke('provider:chat', provider, messages),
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
  bukaBerkas: (jalur) => ipcRenderer.invoke('berkas:buka', jalur),
  tampilBerkasDiFolder: (jalur) => ipcRenderer.invoke('berkas:tampil-di-folder', jalur),
  onUnduhanStatus: (fn) => ipcRenderer.on('unduhan:status', (_e, isi) => fn(isi))
});
