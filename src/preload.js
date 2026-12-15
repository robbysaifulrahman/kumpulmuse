'use strict';
/* Jembatan aman renderer <-> proses utama: penyimpanan data +
 * penulisan berkas diagnostik (1.0.8) ke folder data aplikasi. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  loadData: () => ipcRenderer.invoke('store:load'),
  saveData: (data) => ipcRenderer.send('store:save', data),
  writeDiag: (name, content) => ipcRenderer.invoke('diag:write', name, content),
  // Provider API (1.0.36): key hanya berjalan satu arah ke proses
  // main. Renderer menerima status dan hasil panggilan, tidak
  // pernah menerima key kembali.
  providerKeyStatus: (providerId) => ipcRenderer.invoke('provider:key-status', providerId),
  providerSetKey: (providerId, key) => ipcRenderer.invoke('provider:set-key', providerId, key),
  providerDeleteKey: (providerId) => ipcRenderer.invoke('provider:delete-key', providerId),
  providerTest: (provider, keyBaru) => ipcRenderer.invoke('provider:test', provider, keyBaru),
  providerChat: (provider, messages) => ipcRenderer.invoke('provider:chat', provider, messages)
});
