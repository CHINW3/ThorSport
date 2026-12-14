// ThorSport for Mac and Windows: one window. All the network calls go through the main process, so the sports feeds never hit browser CORS rules.
const { app, BrowserWindow, ipcMain, shell, Menu, dialog, Tray, nativeImage, screen, nativeTheme } = require('electron');
const path = require('path');
const WIN = process.platform === 'win32';
// Microsoft Store build: store.json {"store": true} is written by the msstore workflow only (process.windowsStore = running as an MSIX/AppX package).
// The Store updates the app itself, so the self-updater is off there, and the usage count uses thorsport_store_* keys.
const STORE = WIN && (!!process.windowsStore || (() => { try { return !!require('./store.json').store; } catch (e) { return false; } })());
const UA = STORE ? 'ThorSport-Store' : WIN ? 'ThorSport-Win' : 'ThorSport-Mac';
if (WIN) {
  // = build.appId: Windows notifications need it to match the Start menu shortcut (a Store package gets its id from the package instead)
  if (!process.windowsStore) app.setAppUserModelId('com.gregoire.thorsport.mac');
  // a second launch (Start menu, taskbar) just brings the open window back
  if (!app.requestSingleInstanceLock()) app.exit(0);
  else app.on('second-instance', () => createWindow());
}
// Windows: no vibrancy, so a solid window with the title bar buttons drawn over our top bar (colours follow light/dark)
const winTheme = () => (nativeTheme.shouldUseDarkColors ? { bg: '#1E1E1E', side: '#202022', fg: '#F5F5F7' } : { bg: '#FFFFFF', side: '#F3F3F5', fg: '#1D1D1F' });
const overlay = () => ({ color: winTheme().bg, symbolColor: winTheme().fg, height: 52 });

let mainWin = null;
function createWindow() {
  if (mainWin && !mainWin.isDestroyed()) { mainWin.show(); mainWin.focus(); return; }
  const look = WIN
    ? { backgroundColor: winTheme().side, titleBarStyle: 'hidden', titleBarOverlay: overlay(), icon: path.join(__dirname, 'renderer', 'icon.png'), show: false }
    // native macOS look: translucent sidebar (vibrancy), traffic lights inset in the sidebar, light/dark follows the system
    : { transparent: false, backgroundColor: '#00000000', vibrancy: 'sidebar', visualEffectState: 'followWindow', titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 18 } };
  const win = mainWin = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 620, ...look,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, additionalArguments: STORE ? ['--thorsport-store'] : [] },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  if (WIN) win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    mainWin = null;
    // Windows: closing the window quits, unless the tray score or the widget is on (then ThorSport keeps running there)
    if (WIN && !tray && !prefs.widget) app.quit();
  });
}
if (WIN) nativeTheme.on('updated', () => { if (mainWin && !mainWin.isDestroyed()) { mainWin.setTitleBarOverlay(overlay()); mainWin.setBackgroundColor(winTheme().side); } });

// ---------------------------------------------------------------- widget + menu bar
// prefs.json in the app's data folder: { widget: bool, widgetTop: bool, widgetBounds, menubar: bool }
const fs = require('fs');
const prefsFile = () => path.join(app.getPath('userData'), 'prefs.json');
let prefs = {};
const loadPrefs = () => { try { prefs = JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch (e) { prefs = {}; } };
const savePrefs = () => { try { fs.writeFileSync(prefsFile(), JSON.stringify(prefs)); } catch (e) { /* ignore */ } };

// The widget window always exists (hidden when the widget is off): it is also what keeps the menu-bar score fresh.
let widget = null;
function createWidget() {
  const b = prefs.widgetBounds || (() => { const wa = screen.getPrimaryDisplay().workArea; return { x: wa.x + wa.width - 340, y: wa.y + 20, width: 320, height: 420 }; })();
  widget = new BrowserWindow({
    ...b, minWidth: 260, minHeight: 160, frame: false, transparent: true, resizable: true, hasShadow: true,
    ...(WIN ? { backgroundColor: '#00000000' } : { vibrancy: 'hud', visualEffectState: 'active' }), roundedCorners: true, show: false, skipTaskbar: true, fullscreenable: false,
    minimizable: false, maximizable: false, title: 'ThorSport widget',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, additionalArguments: STORE ? ['--thorsport-store'] : [] },
  });
  widget.setVisibleOnAllWorkspaces(true);
  widget.loadFile(path.join(__dirname, 'renderer', 'widget.html'));
  const keep = () => { if (!widget.isDestroyed()) { prefs.widgetBounds = widget.getBounds(); savePrefs(); } };
  widget.on('moved', keep); widget.on('resized', keep);
  widget.on('close', (e) => { if (!app.quitting) { e.preventDefault(); setWidget(false); } });
  applyWidget();
}
function applyWidget() {
  if (!widget) return;
  widget.setAlwaysOnTop(!!prefs.widgetTop, 'floating');
  if (prefs.widget) widget.showInactive(); else widget.hide();
  updateTrayMenu();
}
function setWidget(on) { prefs.widget = on; savePrefs(); applyWidget(); }

let tray = null, trayGames = [];
function setMenubar(on) {
  prefs.menubar = on; savePrefs();
  if (on && !tray) {
    const img = nativeImage.createFromPath(path.join(__dirname, 'renderer', 'icon.png')).resize({ width: 16, height: 16 });
    tray = new Tray(img); tray.setToolTip('ThorSport'); setTrayText(lastTitle);
    if (WIN) tray.on('click', () => createWindow());   // Windows: left click opens, right click shows the menu
    updateTrayMenu();
  } else if (!on && tray) { tray.destroy(); tray = null; }
}
// macOS shows text next to the menu bar icon; a Windows tray icon has no text, so the score goes in its tooltip (and the menu)
function setTrayText(t) { if (!tray) return; if (WIN) tray.setToolTip((t || 'ThorSport').slice(0, 127)); else tray.setTitle(t ? ' ' + t : ''); }   // mac: no game = just the icon
function updateTrayMenu() {
  if (!tray) return;
  const items = trayGames.length ? trayGames.map((g) => ({ label: g, enabled: false })) : [{ label: 'No games for your teams today', enabled: false }];
  tray.setContextMenu(Menu.buildFromTemplate([...items, { type: 'separator' },
    ...(WIN && lastTitle !== 'ThorSport' ? [{ label: lastTitle, enabled: false }] : []),
    { label: 'Open ThorSport', click: () => createWindow() },
    { label: 'Desktop widget', type: 'checkbox', checked: !!prefs.widget, click: (m) => setWidget(m.checked) },
    { label: 'Quiet mode (no horn, no animation)', type: 'checkbox', checked: !!prefs.quiet, click: (m) => setQuiet(m.checked) },
    { type: 'separator' }, { label: 'Quit ThorSport', role: 'quit' }]));
}
function setQuiet(on) {
  prefs.quiet = on; savePrefs(); updateTrayMenu();
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('quiet', on);
}
// a goal for a starred team: the menu bar score flashes for a few seconds (works even when the window is hidden)
let flashTimer = null, lastTitle = '';
ipcMain.on('goalFlash', (_e, text) => {
  if (WIN) {
    // Windows: the taskbar button flashes orange, and the tray shows a balloon (a Windows notification) when it is on
    if (mainWin && !mainWin.isDestroyed() && !mainWin.isFocused()) mainWin.flashFrame(true);
    if (tray) { try { tray.displayBalloon({ title: '🚨 ' + text, content: 'ThorSport', iconType: 'none', noSound: true }); } catch (e) { /* */ } setTrayText('🚨 ' + text); setTimeout(() => setTrayText(lastTitle), 10000); }
    return;
  }
  if (!tray) return;
  clearInterval(flashTimer);
  let n = 0;
  flashTimer = setInterval(() => {
    setTrayText(n % 2 ? lastTitle : '🚨 ' + text);
    if (++n >= 12) { clearInterval(flashTimer); flashTimer = null; setTrayText(lastTitle); }
  }, 700);
});
// the widget page sends { title, lines } after each refresh
ipcMain.on('tray', (_e, d) => {
  trayGames = (d && d.lines) || [];
  lastTitle = (d && typeof d.title === 'string') ? d.title : '';
  if (tray) { if (!flashTimer) setTrayText(lastTitle); updateTrayMenu(); }
});
ipcMain.handle('prefs', () => prefs);
ipcMain.handle('info', () => ({ version: app.getVersion(), platform: process.platform, store: STORE }));
ipcMain.handle('setPref', (_e, k, v) => {
  if (k === 'widget') setWidget(!!v);
  else if (k === 'widgetTop') { prefs.widgetTop = !!v; savePrefs(); applyWidget(); }
  else if (k === 'menubar') setMenubar(!!v);
  if (widget && !widget.isDestroyed()) widget.webContents.send('prefsChanged');
  return prefs;
});
ipcMain.on('openMain', () => createWindow());
ipcMain.on('favsChanged', () => { if (widget && !widget.isDestroyed()) widget.webContents.send('prefsChanged'); });

ipcMain.handle('get', async (_e, url, headers) => {
  const res = await fetch(url, { headers: { 'User-Agent': UA, ...(headers || {}) } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return await res.text();
});

// First launch from Downloads or the .dmg: offer to move ThorSport into Applications (it relaunches from there).
// Asked as a sheet on the main window AFTER it is shown: a dialog before any window could hide behind Finder
// and leave the app bouncing in the Dock, waiting for an answer nobody could see.
async function offerMove(win) {
  if (process.platform !== 'darwin' || !app.isPackaged || app.isInApplicationsFolder()) return;
  app.focus({ steal: true });
  const { response } = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['Move to Applications', 'Not now'], defaultId: 0, cancelId: 1,
    message: 'Move ThorSport to your Applications folder?',
    detail: 'That way it stays put and shows up in Launchpad and Spotlight.',
  });
  if (response !== 0) return;
  try { app.moveToApplicationsFolder(); }
  catch (e) { dialog.showMessageBox(win, { type: 'warning', message: 'Could not move ThorSport', detail: String(e.message || e) }); }
}

// ---------------------------------------------------------------- anonymous daily usage count
// Same free, no-signup counter as the Android app (countapi.mileshilliard.com: a GET adds 1 to a named number).
// Once a day: +1 "Mac opened today", +1 for this version, +1 for each favourite team and each fully hidden sport.
// No account, no device id, nothing personal. Off in Settings (About) turns it off.
const COUNT = 'https://countapi.mileshilliard.com/api/v1/hit/';
const ckey = (s) => String(s).replace(/[^A-Za-z0-9]+/g, '_').slice(0, 60);
// Opens + version: once a day. Favourite teams and hidden sports: each one once a day, as soon as it is starred
// (not only at launch), so a team starred in the afternoon is counted that same day.
let usageBusy = false;
ipcMain.on('usage', async (_e, d) => {
  if (!d || prefs.usageOff || usageBusy) return;
  usageBusy = true;
  try {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    if (!prefs.usageSeen || prefs.usageSeen.day !== today) prefs.usageSeen = { day: today, keys: [] };
    const seen = new Set(prefs.usageSeen.keys);
    const keys = [];
    const os = STORE ? 'store' : WIN ? 'win' : 'mac';
    if (prefs.usageDay !== today) keys.push('thorsport_' + os + '_opens_' + today, 'thorsport_' + os + '_v_' + ckey(app.getVersion()));
    for (const f of (d.favs || []).slice(0, 100)) keys.push('thorsport_fav_' + ckey(f));
    for (const g of (d.hiddenSports || []).slice(0, 10)) keys.push('thorsport_off_' + ckey(g));
    for (const k of keys) {
      if (seen.has(k)) continue;
      try {
        const r = await fetch(COUNT + k, { headers: { 'User-Agent': UA } });
        if (!r.ok) continue;
        if (k.includes('_opens_')) prefs.usageDay = today;
        else if (!k.includes('_v_')) seen.add(k);
      } catch (e) { /* offline: try again later */ }
    }
    prefs.usageSeen.keys = [...seen]; savePrefs();
  } finally { usageBusy = false; }
});
ipcMain.handle('setUsage', (_e, on) => { prefs.usageOff = !on; savePrefs(); return !prefs.usageOff; });

// a startup error must show up, never leave the app silently stuck
process.on('uncaughtException', (e) => { try { dialog.showErrorBox('ThorSport hit a problem', String((e && e.stack) || e)); } catch (x) { /* */ } });

// Updates: each build publishes latest.json ({ version }) on the mac-latest / win-latest release; a higher version than ours = an update.
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
ipcMain.handle('checkUpdate', async () => {
  if (STORE) return { latest: true };   // Store policy: updates come from the Microsoft Store
  const res = await fetch('https://api.github.com/repos/CHINW3/ThorSport/releases/tags/' + (WIN ? 'win' : 'mac') + '-latest', { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const rel = await res.json(), arch = process.arch === 'arm64' ? 'arm64' : 'x64', assets = rel.assets || [];
  const meta = assets.find((x) => x.name === 'latest.json');
  if (!meta) return { latest: true };
  const latest = await (await fetch(meta.browser_download_url, { headers: { 'User-Agent': UA } })).json();
  if (!newer(latest.version, app.getVersion())) return { latest: true, version: latest.version };
  if (WIN) {   // Windows: the installer is both the download and the update (it replaces the app in place)
    const exe = assets.find((x) => x.name === 'ThorSport-Setup-' + arch + '.exe') || assets.find((x) => x.name === 'ThorSport-Setup-x64.exe');
    return { url: exe && exe.browser_download_url, zip: exe && exe.browser_download_url, date: latest.version, version: latest.version };
  }
  const dmg = assets.find((x) => x.name === 'ThorSport-' + arch + '.dmg'), zip = assets.find((x) => x.name === 'ThorSport-' + arch + '.zip');
  return { url: dmg && dmg.browser_download_url, zip: zip && zip.browser_download_url, date: latest.version, version: latest.version };
});

// Update in place: download the .zip, unpack it next to the app, swap the two once this app has quit, open the new one.
ipcMain.handle('installUpdate', async (e, zipUrl) => {
  if (STORE) throw new Error('updates come from the Microsoft Store');
  if (WIN) return installWin(e, zipUrl);
  const fs = require('fs'), os = require('os'), { execFileSync, spawn } = require('child_process');
  const bundle = path.resolve(app.getPath('exe'), '../../..');            // .../ThorSport.app
  if (!app.isPackaged || !bundle.endsWith('.app')) throw new Error('not a packaged app');
  fs.accessSync(path.dirname(bundle), fs.constants.W_OK);                 // throws when the folder is not ours to write
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thorsport-'));
  const res = await fetch(zipUrl, { headers: { 'User-Agent': UA } });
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

// Windows update: download ThorSport-Setup.exe and run it silently once we have quit. The one-click installer
// replaces the app where it is, and --force-run opens the new version (same flags electron-updater uses).
async function installWin(e, url) {
  const os = require('os'), { spawn } = require('child_process');
  if (!app.isPackaged) throw new Error('not a packaged app');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thorsport-'));
  const exe = path.join(tmp, 'ThorSport-Setup.exe');
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const total = +res.headers.get('content-length') || 0, out = fs.createWriteStream(exe);
  let got = 0, last = 0;
  for await (const chunk of res.body) {
    out.write(chunk); got += chunk.length;
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct !== last) { last = pct; e.sender.send('updateProgress', pct); }
  }
  await new Promise((r, j) => out.end((err) => (err ? j(err) : r())));
  if (total && fs.statSync(exe).size !== total) throw new Error('incomplete download');
  spawn(exe, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => { app.quitting = true; app.quit(); }, 300);
  return true;
}

app.whenReady().then(() => {
  if (WIN) Menu.setApplicationMenu(null);   // no menu bar on Windows: the title bar is ours
  else Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }] },
    { role: 'windowMenu' },
  ]));
  loadPrefs();
  createWindow();
  mainWin.once('ready-to-show', () => { mainWin.show(); offerMove(mainWin).catch(() => {}); });
  try { createWidget(); } catch (e) { /* the widget is optional */ }
  try { if (prefs.menubar) setMenubar(true); } catch (e) { /* the menu bar item is optional */ }
  app.on('activate', () => { if (!mainWin) createWindow(); });
});
app.on('before-quit', () => { app.quitting = true; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
