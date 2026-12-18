# ThorSport: rules for Claude

## Keep the two apps separate
- **Android app (AYN Thor) and Mac app are updated separately.** When the user asks for a change to the Android app, change ONLY the Android app (`app/`). Do NOT touch the Mac app (`mac/`), and do not make `[mac]` commits, unless the user explicitly says to do it on the Mac too.
- The same the other way: a Mac request changes only `mac/`, unless the user says to also do it on the Android app.

## Talking to the user
- **Start every reply with the user's message rewritten as a clear, well-written prompt** (a short quote block: "Your request, cleaned up:"), then do the work. The user writes fast in English/French with typos; this shows them how to write better prompts.
- Keep answers short and human. Use the Bills and Raiders as examples.
- Reddit is blocked for them: give text to paste.

## Android release (AYN Thor)
- Bump `versionCode` + `versionName` in `app/build.gradle`, README title `# ThorSport X.Y`, add `## X.Y` at the top of `CHANGELOG.md`.
- Commit order: code, then CHANGELOG + README, then LAST `app/build.gradle` with the message `ThorSport X.Y [release]`. GitHub Actions builds the APK only on `[release]` commits.
- Finished releases are pushed right away.
- `Espn.LEAGUES` order must never change (saved index in prefs): append new leagues at the END.
- Never commit the keystore anywhere new.
- Compile check: `javac` the whole app against the Robolectric `android-all` jar.

## Mac app (`mac/`, Electron)
- Builds only when a commit message contains `[mac]` (or Run workflow). Publishes to the pre-release `mac-latest` (never "latest").
- Bump `version` in `mac/package.json` for every Mac release: the in-app updater compares it with `latest.json` on the release.

## Windows app (same code as the Mac app, in `mac/`)
- Windows-only changes go behind `process.platform === 'win32'` (main.js) or `html.win` / `window.OS` (renderer). Never break the Mac build.
- Builds only when a commit message contains `[win]` (or Run workflow): `.github/workflows/win.yml` → pre-releases `win-latest` (fixed names + latest.json) and `win-vX.Y.Z`. Never "latest".
- Same `version` in `mac/package.json` as the Mac app. `[mac] [win]` in one message builds both.

## Stats page
- When the user asks to update the stats ("update stat website" etc.): run `gh workflow run stats.yml`, wait for it, summarize the numbers, and **always give the link**: https://chinw3.github.io/ThorSport/stats.html
