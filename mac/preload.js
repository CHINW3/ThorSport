const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  get: (url, headers) => ipcRenderer.invoke('get', url, headers),
  checkUpdate: () => ipcRenderer.invoke('checkUpdate'),
  info: () => ipcRenderer.invoke('info'),
});
