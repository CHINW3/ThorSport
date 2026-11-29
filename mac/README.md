# ThorSport for Mac

The ThorSport idea as a Mac window: every league's scores and standings, the PGA Tour leaderboard, esports, live refresh, and goal alerts (a horn and a notification) for the teams you follow with the ★.

- Left: the leagues, in folders. A red number = games live right now.
- Keys: ← → change day, T today, R refresh, ↑ ↓ change league, Esc close a game.
- Click a game for the big scoreboard (esports show the bookmakers' win chance).
- Hover a game and click ★ next to a team to follow it; the **My teams** page then shows only their games.

Run it from source: `cd mac && npm install && npm start`.
Get the app: the **ThorSport for Mac** pre-release on the Releases page (built by the "Build Mac app" action when a commit message contains `[mac]`, or from Actions → Run workflow).

The data comes from the same public feeds as the Android app (ESPN, HockeyTech, bo3.gg). Nothing is sent anywhere else.
