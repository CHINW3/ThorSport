const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', { get: (url, headers) => ipcRenderer.invoke('get', url, headers) });
