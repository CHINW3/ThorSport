# ThorSport for Mac

The ThorSport idea as a Mac window: every league's scores and standings, the PGA Tour leaderboard, esports, live refresh, and goal alerts (a horn and a notification) for the teams you follow with the ★.

- Leagues: hockey (NHL with goal scorers, AHL, PWHL, QMJHL, OHL, WHL, USHL, ECHL, NCAA), basketball, football, baseball, soccer, Formula 1 (race weekend, last result, championships), PGA Tour, cricket (all formats), and esports (League of Legends, CS2, Valorant, Dota 2, R6 Siege).
- Left: the leagues, in folders. A red number = games live right now.
- Keys: ← → change day, T today, R refresh, ↑ ↓ change league, Esc close a game.
- Click a game for the big scoreboard (esports show the bookmakers' win chance).
- Hover a game and click ★ next to a team to follow it; the **My teams** page then shows only their games.

Run it from source: `cd mac && npm install && npm start`.

## Windows
The same code builds for Windows (`npm run dist:win`, an NSIS installer). `main.js` checks `process.platform`: on Windows the window has a normal title bar with the Windows buttons drawn over the top bar, the score goes in the system tray tooltip, a goal flashes the taskbar button, and updates download and run the new `ThorSport-Setup-*.exe` silently. The page gets an `html.win` class (Segoe UI, no traffic-light space).
Get it: the **ThorSport for Windows** pre-release (`win-latest`, and `win-vX.Y.Z` per version), built by the "Build Windows app" action when a commit message contains `[win]`. Unsigned: SmartScreen says "Windows protected your PC" → **More info → Run anyway**.
Get the app: the **ThorSport for Mac** pre-release on the Releases page (built by the "Build Mac app" action when a commit message contains `[mac]`, or from Actions → Run workflow).

The data comes from the same public feeds as the Android app (ESPN, HockeyTech, bo3.gg). Nothing is sent anywhere else.
