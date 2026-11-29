const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  get: (url, headers) => ipcRenderer.invoke('get', url, headers),
  checkUpdate: () => ipcRenderer.invoke('checkUpdate'),
  info: () => ipcRenderer.invoke('info'),
  installUpdate: (url) => ipcRenderer.invoke('installUpdate', url),
  onUpdateProgress: (f) => ipcRenderer.on('updateProgress', (_e, p) => f(p)),
});
