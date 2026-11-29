// ThorSport for Mac: one window. All the network calls go through the main process, so the sports feeds never hit browser CORS rules.
const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 620,
    backgroundColor: '#0B0C10',
    titleBarStyle: 'hiddenInset',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

ipcMain.handle('get', async (_e, url, headers) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'ThorSport-Mac', ...(headers || {}) } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return await res.text();
});

// First launch from Downloads: offer to move ThorSport into Applications (it relaunches from there).
function offerMove() {
  if (process.platform !== 'darwin' || !app.isPackaged || app.isInApplicationsFolder()) return false;
  const r = dialog.showMessageBoxSync({
    type: 'question', buttons: ['Move to Applications', 'Not now'], defaultId: 0, cancelId: 1,
    message: 'Move ThorSport to your Applications folder?',
    detail: 'That way it stays put and shows up in Launchpad and Spotlight.',
  });
  if (r !== 0) return false;
  try { return app.moveToApplicationsFolder(); }
  catch (e) { dialog.showErrorBox('Could not move ThorSport', String(e.message || e)); return false; }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }] },
    { role: 'windowMenu' },
  ]));
  if (offerMove()) return;
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
