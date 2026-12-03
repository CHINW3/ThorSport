# ThorSport on the Microsoft Store

## Build a Store package
1. `mac/package.json` → `build.appx`: `identityName`, `publisher` (CN=…), `publisherDisplayName` = Partner Center → the app → Product management → **Product identity**.
2. Commit with `[store]` in the message (or GitHub → Actions → "Build Microsoft Store package" → Run workflow).
3. Download the artifact `ThorSport-msstore-N` from the run page: `ThorSport-Store-x64.appx` + `ThorSport-Store-arm64.appx`. Upload both in the submission (Packages).

New version: bump `version` in `mac/package.json` (the Store needs it higher than the last one), run the workflow, new submission.
The Store build is the same app with the self-updater off (`store.json` / `process.windowsStore`) and usage keys `thorsport_store_*`.

## Listing text (paste in Partner Center → Store listings → English)

**Product name:** ThorSport

**Short description (≤ 100 chars shown):**
Live scores for 50+ leagues on your desktop: goal horns, shot maps, win chances and a score widget.

**Description:**
ThorSport puts live scores for the leagues you follow on your Windows desktop, in one fast, clean app.

Follow the Bills, the Raiders, your hockey club or your favourite rugby team: star them and ThorSport shows their games first, plays a goal horn when they score and keeps their score in a small desktop widget and in the system tray.

• 50+ leagues: hockey (pro, junior, college), football, basketball, baseball, soccer, rugby, F1, golf, cricket and esports
• Live scores that refresh on their own, with play-by-play and box scores
• Game pages with line scores, a win-chance graph, team and player stats and leaders
• Hockey shot maps
• Standings and schedules, day by day
• Goal alerts with an animation and a horn for the teams you follow
• Desktop widget and system tray score for your teams
• Light and dark mode, English and French
• Free, no account, no ads

Scores come from public sports feeds. ThorSport is an independent app, not affiliated with or endorsed by any league or team.

**What's new in this version:** First version on the Microsoft Store.

**Product features (one per line):**
Live scores for 50+ leagues
Goal horn and animation when your team scores
Desktop widget and tray score
Win-chance graph for live games
Hockey shot maps
Standings, schedules and box scores
Light and dark mode
English and French

**Search terms (max 7):** live scores, sports scores, hockey scores, football scores, score widget, goal horn, rugby scores

**Copyright:** © 2026 ThorSport
**Website:** https://chinw3.github.io/ThorSport/
**Support contact:** https://github.com/CHINW3/ThorSport/issues
**Privacy policy URL:** https://chinw3.github.io/ThorSport/privacy.html

French listing (optional, the app is in French too): same text translated, can be added later.

## Properties
- Category: **Sports** (no subcategory needed)
- Privacy policy: yes, URL above. "This product accesses, collects or transmits personal information": **No** (anonymous counters only).
- Product declarations: no special hardware, no in-app purchases, no ads. "Depends on Internet": yes if asked.

## Age ratings (IARC questionnaire)
- Category: **Reference, News or Educational / Utility** if offered, else "Game or app that isn't…" → pick the non-game app path.
- Violence, fear, sexuality, language, drugs, gambling: **No** to all.
- Does the app let users interact or exchange content? **No.**
- Does it share the user's location? **No.**
- Digital purchases? **No.**
- Gambling / simulated gambling? **No** (the win chances are information only; no betting, no money).
- Unrestricted internet / web browsing? **No** (it only opens links in the browser).
Expected result: rated for everyone (3+ / E).

## Screenshots (on Windows, 1366×768 or bigger, PNG)
1. Scores grid on a busy day (e.g. NFL Sunday)
2. A game page with the shot map (NHL)
3. Standings
4. Settings
5. The desktop widget next to another window
