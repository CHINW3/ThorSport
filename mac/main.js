// ThorSport for Mac: one window. All the network calls go through the main process, so the sports feeds never hit browser CORS rules.
const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 620,
    // native macOS look: translucent sidebar (vibrancy), traffic lights inset in the sidebar, light/dark follows the system
    transparent: false, backgroundColor: '#00000000',
    vibrancy: 'sidebar', visualEffectState: 'followWindow',
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 18 },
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

// Updates: each build publishes latest.json ({ version }) on the mac-latest release; a higher version than ours = an update.
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
ipcMain.handle('checkUpdate', async () => {
  const res = await fetch('https://api.github.com/repos/CHINW3/ThorSport/releases/tags/mac-latest', { headers: { 'User-Agent': 'ThorSport-Mac', Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const rel = await res.json(), arch = process.arch === 'arm64' ? 'arm64' : 'x64', assets = rel.assets || [];
  const meta = assets.find((x) => x.name === 'latest.json');
  if (!meta) return { latest: true };
  const latest = await (await fetch(meta.browser_download_url, { headers: { 'User-Agent': 'ThorSport-Mac' } })).json();
  if (!newer(latest.version, app.getVersion())) return { latest: true, version: latest.version };
  const dmg = assets.find((x) => x.name === 'ThorSport-' + arch + '.dmg'), zip = assets.find((x) => x.name === 'ThorSport-' + arch + '.zip');
  return { url: dmg && dmg.browser_download_url, zip: zip && zip.browser_download_url, date: latest.version, version: latest.version };
});

// Update in place: download the .zip, unpack it next to the app, swap the two once this app has quit, open the new one.
ipcMain.handle('installUpdate', async (e, zipUrl) => {
  const fs = require('fs'), os = require('os'), { execFileSync, spawn } = require('child_process');
  const bundle = path.resolve(app.getPath('exe'), '../../..');            // .../ThorSport.app
  if (!app.isPackaged || !bundle.endsWith('.app')) throw new Error('not a packaged app');
  fs.accessSync(path.dirname(bundle), fs.constants.W_OK);                 // throws when the folder is not ours to write
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thorsport-'));
  const res = await fetch(zipUrl, { headers: { 'User-Agent': 'ThorSport-Mac' } });
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const total = +res.headers.get('content-length') || 0, out = fs.createWriteStream(path.join(tmp, 'u.zip'));
  let got = 0, last = 0;
  for await (const chunk of res.body) {
    out.write(chunk); got += chunk.length;
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct !== last) { last = pct; e.sender.send('updateProgress', pct); }
  }
  await new Promise((r, j) => out.end((err) => (err ? j(err) : r())));
  execFileSync('ditto', ['-x', '-k', path.join(tmp, 'u.zip'), path.join(tmp, 'x')]);
  const fresh = path.join(tmp, 'x', 'ThorSport.app');
  if (!fs.existsSync(fresh)) throw new Error('the download has no ThorSport.app');
  execFileSync('codesign', ['--verify', '--deep', fresh]);                // a damaged download never replaces the working app
  const sh = path.join(tmp, 'swap.sh');
  fs.writeFileSync(sh, [
    '#!/bin/bash',
    'while kill -0 "$1" 2>/dev/null; do sleep 0.3; done',
    'rm -rf "$2.old" && mv "$2" "$2.old" && mv "$3" "$2" && rm -rf "$2.old" || { [ -d "$2.old" ] && [ ! -d "$2" ] && mv "$2.old" "$2"; }',
    'xattr -dr com.apple.quarantine "$2" 2>/dev/null',
    'open "$2"',
  ].join('\n'), { mode: 0o755 });
  spawn('/bin/bash', [sh, String(process.pid), bundle, fresh], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.quit(), 300);
  return true;
});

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
