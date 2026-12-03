const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  store: process.argv.includes('--thorsport-store'),   // Microsoft Store build: no self-updater
  get: (url, headers) => ipcRenderer.invoke('get', url, headers),
  checkUpdate: () => ipcRenderer.invoke('checkUpdate'),
  info: () => ipcRenderer.invoke('info'),
  prefs: () => ipcRenderer.invoke('prefs'),
  setPref: (k, v) => ipcRenderer.invoke('setPref', k, v),
  tray: (d) => ipcRenderer.send('tray', d),
  openMain: () => ipcRenderer.send('openMain'),
  favsChanged: () => ipcRenderer.send('favsChanged'),
  usage: (d) => ipcRenderer.send('usage', d),
  setUsage: (on) => ipcRenderer.invoke('setUsage', on),
  goalFlash: (text) => ipcRenderer.send('goalFlash', text),
  onQuiet: (f) => ipcRenderer.on('quiet', (_e, q) => f(q)),
  onPrefsChanged: (f) => ipcRenderer.on('prefsChanged', () => f()),
  installUpdate: (url) => ipcRenderer.invoke('installUpdate', url),
  onUpdateProgress: (f) => ipcRenderer.on('updateProgress', (_e, p) => f(p)),
});
