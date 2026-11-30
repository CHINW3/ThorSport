# ThorSport: handoff for a new conversation (Windows port)

Paste this whole file as your first message in a new Claude Code session on the repo `CHINW3/ThorSport`.
**The task of that session: make a Windows version of the Mac app, then add it to the website.**

## The project
- **ThorSport**: live sports scores (50+ leagues: NHL, NFL, NBA, MLB, MLS, soccer, F1, PGA, CFL, college, junior hockey, cricket, esports), goal horns, shot maps, win chances.
- **Android app** (`app/`, Java, no AndroidX, everything drawn on a Canvas) for the AYN Thor / Retroid Pocket Duo dual-screen handhelds, also phones (portrait "phone layout" since 3.75) and tablets. Current: **3.77** (versionCode 89).
- **Mac app** (`mac/`, Electron 33, vanilla JS, no framework). Current: **1.10.3**.
- **Website**: https://chinw3.github.io/ThorSport/ = branch `gh-pages` (built single `index.html`). Sources on branch `site-source` (`src/body.html`, `src/main.js`, `src/site.css`, `tools/build.py`). **Every site change goes into both branches.**
- **Stats page** (private, not linked anywhere, noindex): https://chinw3.github.io/ThorSport/stats.html, reads `stats.json` on gh-pages, made by `tools/stats.py` via `.github/workflows/stats.yml` (hourly cron + "Run workflow"). The cron had not fired on its own yet when this was written: check `gh run list -w stats.yml`.

## Rules from the user (also in CLAUDE.md)
- Short, human answers. The user writes English or French: answer in the language they wrote in. Bills and Raiders as examples. Reddit: give text to paste (casual, lowercase, not "AI sounding").
- **The apps are updated separately**: an Android request changes only `app/`, a Mac request only `mac/`, unless the user says "do it on both". A **Windows** request should change only the Windows part (see below), never break the Mac build.
- Never commit the keystore. Finished releases are pushed right away.
- **Push an Android release and a Mac/Windows change in separate pushes**: GitHub Actions only reads the LAST commit's message of a push (`[release]` / `[mac]`), a combined push skips one build.
- Android release order: code commit, then CHANGELOG + README (`# ThorSport X.Y`, `## X.Y` on top), then LAST `app/build.gradle` (versionCode+1, versionName) with message `ThorSport X.Y [release]`.
- The app must not change visibly for the anonymous usage count (user's wish). No tracking beyond what's below.

## Mac app: how it works (the base for Windows)
- `mac/main.js`: main process. One window; **all network calls go through `ipcMain.handle('get')`** (no CORS in the renderer). Also: prefs file (`userData/prefs.json`), desktop **widget** window (`renderer/widget.html`, always exists, hidden when off; feeds the tray), **Tray** (menu-bar score, flash on goal, Quiet mode), **update check** (`latest.json` on the `mac-latest` release, compares versions), **update in place** (downloads the zip, `ditto` unzip, `codesign --verify`, swap script, relaunch), **usage count** (countapi, see below), "Move to Applications" offer (asked as a sheet AFTER the window shows; a dialog before it caused Dock bouncing).
- `mac/preload.js`: `window.api` bridge (get, checkUpdate, info, prefs, setPref, tray, openMain, favsChanged, goalFlash, onQuiet, usage, installUpdate, onUpdateProgress). The sandboxed preload can't `require` local files.
- `mac/renderer/`: `index.html`, `app.js` (UI: sidebar, scores, standings, game page with line score / win-chance graph with hover / NHL shot map / stats / leaders, settings, first-run welcome with language + sports + favourite teams, goal overlay, horns), `feeds.js` (ESPN, HockeyTech, bo3.gg, lolesports, ESPN cricket, Jolpica F1, NHL api-web, statsapi.mlb.com, Polymarket gamma/clob, OpenDota), `i18n.js` (EN/FR), `style.css` (macOS look, light/dark via prefers-color-scheme), `widget.*`, `horns/*.mp3` (32 NHL team horns), `league/*.png`, `teams/cfl/*.png` (CFL team logos made from the user's images).
- **Electron gotchas already solved**: the window-drag region swallows clicks unless controls are `-webkit-app-region: no-drag`; render() skips rebuilding when the HTML is unchanged (smooth live refresh); badges refresh 4 leagues at a time.
- `mac/package.json` build: `electronLanguages: [en, fr]`, `compression: maximum`, `artifactName: ThorSport-${arch}.${ext}`, zip targets arm64 + x64, `afterPack: scripts/adhoc-sign.js` (ad-hoc codesign, mac only).
- `.github/workflows/mac.yml`: runs on `[mac]` commits or "Run workflow"; `concurrency: mac-release` (one at a time, in order). Builds zips, makes styled `.dmg` with `dmgbuild` (`mac/assets/dmg.py`, background `dmg-bg*.png`), writes `latest.json` {version}, publishes to pre-release **`mac-latest`** (fixed names) AND to its own pre-release **`mac-vX.Y.Z`** (download counts add up). A final step tidies `mac-latest` (labels, removes old files). Bump `version` in `mac/package.json` for every Mac release.
- First launch on macOS 15+: System Settings > Privacy & Security > **Open Anyway** (unsigned / not notarized).

## Usage count (anonymous, both apps)
- Free no-signup counter `https://countapi.mileshilliard.com/api/v1/hit/<key>` (GET adds 1; `/get/<key>` reads, 404 = not created yet).
- Keys: `thorsport_opens_<yyyymmdd>` (Android), `thorsport_mac_opens_<yyyymmdd>`, `thorsport_v_<x_y>`, `thorsport_mac_v_<x_y_z>`, `thorsport_fav_<league_path>_<ABBR>` (non-alphanumerics → `_`, e.g. `thorsport_fav_hockey_nhl_MTL`), `thorsport_off_<Sport>`.
- Once a day per install for opens + version (mark saved before sending, survives updates); each favourite team / fully-hidden sport once a day as soon as it's starred.
- **For Windows**: use `thorsport_win_opens_<yyyymmdd>` and `thorsport_win_v_<x_y_z>`, same fav/off keys. Then add Windows to `tools/stats.py` (days: a `win` column; versions: `Windows x.y.z`) and to `stats.html` (a third colour in the chart, e.g. orange, and the legend).

## The Windows port: plan
1. **Reuse the Mac app code.** Best: make `mac/` build for both (electron-builder `--win`), with platform checks in `main.js`, rather than copying it. Keep the Mac build exactly as it is.
2. **main.js changes for Windows** (`process.platform === 'win32'`):
   - Window: no `vibrancy`, no `titleBarStyle: 'hiddenInset'` / `trafficLightPosition`. Use the normal frame, or `titleBarStyle: 'hidden'` + `titleBarOverlay` (colours from the theme). Solid `backgroundColor`. Optionally `backgroundMaterial: 'mica'` on Windows 11.
   - No "Move to Applications" (`offerMove` returns on non-darwin already).
   - Tray: Windows tray icons have no text title (`tray.setTitle` is mac-only): show the score in the tooltip (`setToolTip`) and the menu; the goal "flash" can swap the icon or use a balloon / notification.
   - Update in place: no `ditto` / `codesign`. Simplest: NSIS installer + check `latest.json` and download/run the new `ThorSport-Setup-x.y.z.exe` (or use `electron-updater` with the NSIS target). App user model id: `app.setAppUserModelId('com.gregoire.thorsport')` (needed for notifications).
   - Usage keys: `thorsport_win_*` as above.
3. **Renderer/CSS**: the UI is web; mostly works as is. Use `Segoe UI Variable` / `Segoe UI` fonts on Windows (add `win` class on `<html>` from preload info), hide the mac traffic-light spacing (`.drag` 52px top area), make the drag region match the Windows title bar. Settings text "Mac notifications" → "Notifications" on Windows. The "Open Anyway" note → SmartScreen note ("More info → Run anyway").
4. **package.json**: add `"win": { "target": [{ "target": "nsis", "arch": ["x64", "arm64"] }], "icon": "assets/icon.png" }`, `"nsis": { "oneClick": true, "perMachine": false, "artifactName": "ThorSport-Setup-${version}-${arch}.${ext}" }` (or a fixed name for the website). `afterPack` (adhoc-sign) must skip non-darwin (it already returns when `electronPlatformName !== 'darwin'`). Icon: build a 256px `.ico` or let electron-builder convert `assets/icon.png` (must be ≥256px; it's 1024).
5. **CI**: new `.github/workflows/win.yml`, `runs-on: windows-latest`, trigger `[win]` in the commit message or "Run workflow", `concurrency: win-release`. Build with `npx electron-builder --win --publish never` in `mac/`. Publish to pre-release **`win-latest`** (fixed names + `latest.json` {version}) and to **`win-vX.Y.Z`**; `make_latest: false` (never touch the Android "latest" release). Don't edit `mac.yml`.
6. **Unsigned on Windows**: SmartScreen shows "Windows protected your PC" → "More info" → "Run anyway". Say it on the release page and the website.
7. **Test**: Playwright can load the renderer like `mac/test/shots.js` (route network through curl). The real Windows build can only be tested on the runner / by the user.

## Then: add Windows to the website (only once the build is published)
- Buttons: hero, nav, Install step, footer next to Android + Mac: "Download for Windows" with a Windows icon (add an `#i-windows` SVG symbol next to `#i-apple`, a simple 4-square logo drawn as paths). Link to the newest `win-vX.Y.Z` release asset (like the Mac buttons: JS picks the highest `mac-v` version via api.github.com; do the same for `win-v`), fallback `win-latest`.
- Text: "Works on:" line, lede, FAQ ("Is there a Windows app?"), structured data `operatingSystem: "Android 11+, macOS, Windows"`, title/description (gh-pages `index.html` meta + `site-source/tools/build.py` TITLE_SITE/DESC). Keep the JSON-LD valid (`json.loads` it; a raw newline once broke it).
- Edit both `gh-pages` and `site-source`. The built page has the FAQ text twice (visible + JSON-LD): never string-replace blindly in `gh-pages/index.html`, edit the visible block and rebuild the JSON-LD from it.

## Environment notes
- The session needs the "thorsport" cloud environment (allowed hosts: ESPN, NHL, HockeyTech, bo3, OpenDota, lolesports, Polymarket, statsapi.mlb.com, api.jolpi.ca...). If feeds are blocked, `switch_environment` to it.
- Push needs `add_repo` with push access. Release editing and repo-settings writes are NOT allowed from the session (do it in workflows).
- Android compile check: `javac` the whole `app/src/main/java` against the Robolectric `android-all` jar (download from Maven if missing).

## Open items
- Hourly stats cron: verify it runs by itself.
- Android phone layout: only scores, tabs, header and Settings home were adapted; Settings pages, league menu and game pages still use the Thor layout. Ask the user for screenshots.
- Real macOS widget (WidgetKit) needs a paid Apple Developer account. Notarization too (removes the "Open Anyway" step).
- Google Search Console is verified (file `googled91cf23797fe3f83.html` on gh-pages; sitemap submitted, indexing requested). User should send a Performances screenshot in a week.
