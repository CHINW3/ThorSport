package com.gregoire.thorstandings;

import android.graphics.Color;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/** Reads ESPN's free public JSON feeds (no API key needed). */
public final class Espn {
    private Espn() {}

    /** One league = ESPN path + which standings stats to show. The LAST column is the ranking stat. */
    public static class League {
        public final String label, path, sortStat, tieStat;
        public final String[] colLabels, statNames;
        public int cut, good, bad; // playoff line after rank `cut`; soccer: top `good` green, bottom `bad` red
        public String query = "";  // extra scoreboard parameters (college: every Division I game, not just the top 25)
        public boolean intl;       // national teams: lives in the INTL folder of the league menu, not SOCCER
        League(String label, String path, String[] colLabels, String[] statNames, String sortStat, String tieStat) {
            this.label = label; this.path = path; this.colLabels = colLabels;
            this.statNames = statNames; this.sortStat = sortStat; this.tieStat = tieStat;
        }
        League zones(int cut, int good, int bad) { this.cut = cut; this.good = good; this.bad = bad; return this; }
        League query(String q) { this.query = q; return this; }
        League intl() { this.intl = true; return this; }
        /** National-team friendlies have no table. */
        public boolean noTable() { return path.endsWith("fifa.friendly"); }
        public boolean college() { return path.contains("college"); }
        public boolean soccer() { return path.startsWith("soccer"); }
        public boolean mine() { return "mine".equals(path); }
    }

    private static final String[] SOC_COLS = {"GP", "W", "D", "L", "GD", "PTS"};
    private static final String[] SOC_STATS = {"gamesPlayed", "wins", "ties", "losses", "pointDifferential", "points"};

    private static League soccer(String label, String path, int good, int bad) {
        return new League(label, path, SOC_COLS, SOC_STATS, "points", "pointDifferential").zones(0, good, bad);
    }

    /** Teams whose ESPN colors look wrong on screen or on the stick lights: {card, light A, light B}. */
    static final java.util.Map<String, int[]> COLOR_FIX = new java.util.HashMap<>();
    private static void fix(String key, int card, int a, int b) { COLOR_FIX.put(key, new int[]{0xFF000000 | card, 0xFF000000 | a, 0xFF000000 | b}); }
    static {
        fix("hockey/nhl:VGK", 0xB4975A, 0xFFB000, 0xC8D8E4);   // Golden Knights: gold card; one stick gold, the other steel (icy white), not two yellow ones
        fix("hockey/nhl:MIN", 0x154734, 0x00A040, 0xFF0000);   // Wild: forest green + red
        fix("hockey/nhl:MTL", 0x192168, 0xFF0000, 0x0020FF);   // Canadiens: blue card, red/blue lights
        fix("hockey/nhl:NSH", 0xFFB81C, 0xFFA000, 0x0020A0);   // Predators: gold + navy
        fix("hockey/nhl:COL", 0x4A0E1F, 0xD0001A, 0x0050FF);   // Avalanche: deep burgundy + blue (was pink)
    }

    public static final League[] LEAGUES = {
        new League("★ MY TEAMS", "mine", new String[0], new String[0], "", ""),
        new League("NHL", "hockey/nhl",
            new String[]{"GP", "W", "L", "OT", "STRK", "PTS"},
            new String[]{"gamesPlayed", "wins", "losses", "otLosses", "streak", "points"}, "points", "wins").zones(8, 0, 0),
        new League("PWHL", "hockey/pwhl",
            new String[]{"GP", "W", "L", "OTL", "STRK", "PTS"},
            new String[]{"games_played", "wins", "losses", "ot_losses", "streak", "points"}, "points", "regulation_wins").zones(4, 0, 0),
        new League("NBA", "basketball/nba",
            new String[]{"W", "L", "GB", "STRK", "PCT"},
            new String[]{"wins", "losses", "gamesBehind", "streak", "winPercent"}, "winPercent", "wins").zones(6, 0, 0),
        new League("NFL", "football/nfl",
            new String[]{"W", "L", "T", "STRK", "PCT"},
            new String[]{"wins", "losses", "ties", "streak", "winPercent"}, "winPercent", "wins").zones(7, 0, 0),
        new League("MLB", "baseball/mlb",
            new String[]{"W", "L", "GB", "STRK", "PCT"},
            new String[]{"wins", "losses", "gamesBehind", "streak", "winPercent"}, "winPercent", "wins").zones(6, 0, 0),
        new League("WNBA", "basketball/wnba",
            new String[]{"W", "L", "GB", "STRK", "PCT"},
            new String[]{"wins", "losses", "gamesBehind", "streak", "winPercent"}, "winPercent", "wins").zones(4, 0, 0),
        new League("F1", "racing/f1",
            new String[]{"PTS"}, new String[]{"championshipPts"}, "championshipPts", "championshipPts"),
        new League("LOL", "esports/lol", new String[0], new String[0], "", ""),
        soccer("EPL", "soccer/eng.1", 4, 3),
        soccer("MLS", "soccer/usa.1", 0, 0).zones(9, 0, 0),
        soccer("UCL", "soccer/uefa.champions", 8, 12),
        soccer("LA LIGA", "soccer/esp.1", 4, 3),
        soccer("BUNDESLIGA", "soccer/ger.1", 4, 2),
        soccer("SERIE A", "soccer/ita.1", 4, 3),
        soccer("LIGUE 1", "soccer/fra.1", 4, 3),
        // college (added at the end so the saved league of existing users doesn't move)
        new League("NCAAF", "football/college-football",
            new String[]{"W", "L", "PCT"}, new String[]{"wins", "losses", "winPercent"}, "winPercent", "wins").query("groups=80&limit=300"),
        new League("NCAAM", "basketball/mens-college-basketball",
            new String[]{"W", "L", "PCT"}, new String[]{"wins", "losses", "winPercent"}, "winPercent", "wins").query("groups=50&limit=300"),
        new League("NCAAW", "basketball/womens-college-basketball",
            new String[]{"W", "L", "PCT"}, new String[]{"wins", "losses", "winPercent"}, "winPercent", "wins").query("groups=50&limit=300"),
        new League("NCAA HOCKEY", "hockey/mens-college-hockey",
            new String[]{"W", "L", "T", "PCT"}, new String[]{"wins", "losses", "ties", "winPercent"}, "winPercent", "wins").query("limit=300"),
        // English Football League (under SOCCER in the league menu)
        soccer("EFL CHAMP", "soccer/eng.2", 2, 3),
        soccer("EFL LG 1", "soccer/eng.3", 2, 4),
        soccer("EFL LG 2", "soccer/eng.4", 3, 2),
        new League("CRICKET", "cricket/all", new String[0], new String[0], "", ""),
        // International (national teams, under INTL in the league menu). good = top N of each group go through.
        soccer("WORLD CUP", "soccer/fifa.world", 2, 0).intl(),
        soccer("NATIONS LG", "soccer/uefa.nations", 1, 1).intl(),
        soccer("CONCACAF NL", "soccer/concacaf.nations.league", 1, 0).intl(),
        soccer("FRIENDLIES", "soccer/fifa.friendly", 0, 0).intl(),
        olyHockey("OLY HOCKEY", "hockey/olympics-mens-ice-hockey"),
        olyHockey("OLY HOCKEY W", "hockey/olympics-womens-ice-hockey"),
        // American Hockey League (HockeyTech feed, like the PWHL): 4 divisions, the playoff line is the top 4 of each
        new League("AHL", "hockey/ahl",
            new String[]{"GP", "W", "L", "OTL", "PTS", "PCT"},
            new String[]{"games_played", "wins", "losses", "otl_all", "points", "percentage"}, "percentage", "regulation_wins").zones(4, 0, 0),
        // cricket sections (the CRICKET folder): the same feed as "cricket/all", one kind of match each (see Cricket.inSection)
        new League("TEST", "cricket/test", new String[0], new String[0], "", ""),
        new League("ONE-DAY", "cricket/odi", new String[0], new String[0], "", ""),
        new League("T20", "cricket/t20", new String[0], new String[0], "", ""),
        new League("WOMEN'S", "cricket/women", new String[0], new String[0], "", ""),
        new League("DOMESTIC", "cricket/domestic", new String[0], new String[0], "", ""),
        // Quebec Major Junior Hockey League (HockeyTech feed): two conferences, 8 teams of each make the playoffs
        new League("QMJHL", "hockey/qmjhl",
            new String[]{"GP", "W", "L", "OTL", "PTS", "PCT"},
            new String[]{"games_played", "wins", "losses", "otl_all", "points", "percentage"}, "percentage", "regulation_wins").zones(8, 0, 0),
        // more hockey (HockeyTech feeds, same as the QMJHL)
        // PGA Tour: the week's tournament and its leaderboard (see Golf.java)
        new League("PGA", "golf/pga", new String[0], new String[0], "", ""),
        new League("OHL", "hockey/ohl", new String[]{"GP", "W", "L", "OTL", "PTS", "PCT"},
            new String[]{"games_played", "wins", "losses", "otl_all", "points", "percentage"}, "percentage", "regulation_wins").zones(8, 0, 0),
        new League("WHL", "hockey/whl", new String[]{"GP", "W", "L", "OTL", "PTS", "PCT"},
            new String[]{"games_played", "wins", "losses", "otl_all", "points", "percentage"}, "percentage", "regulation_wins").zones(8, 0, 0),
        new League("ECHL", "hockey/echl", new String[]{"GP", "W", "L", "OTL", "PTS", "PCT"},
            new String[]{"games_played", "wins", "losses", "otl_all", "points", "percentage"}, "percentage", "regulation_wins").zones(7, 0, 0),
        new League("USHL", "hockey/ushl", new String[]{"GP", "W", "L", "OTL", "PTS", "PCT"},
            new String[]{"games_played", "wins", "losses", "otl_all", "points", "percentage"}, "percentage", "regulation_wins").zones(8, 0, 0),
        new League("CS2", "esports/cs2", new String[0], new String[0], "", ""),
        new League("VALORANT", "esports/valorant", new String[0], new String[0], "", ""),
        new League("DOTA 2", "esports/dota2", new String[0], new String[0], "", ""),
        new League("R6 SIEGE", "esports/r6", new String[0], new String[0], "", ""),
        // Canadian Football League (ESPN scores; ESPN publishes no CFL standings table)
        new League("CFL", "football/cfl",
            new String[]{"W", "L", "T", "PTS"}, new String[]{"wins", "losses", "ties", "points"}, "points", "wins").zones(3, 0, 0),
        // RUGBY folder (ESPN rugby feeds: numeric league ids; rugby league = NRL)
        new League("SIX NATIONS", "rugby/180659", new String[]{"GP", "W", "D", "L", "PD", "BP", "PTS"}, new String[]{"gamesPlayed", "gamesWon", "gamesDrawn", "gamesLost", "pointsDifference", "bonusPoints", "points"}, "points", "pointsDifference"),
        new League("RUGBY CHAMP", "rugby/244293", new String[]{"GP", "W", "D", "L", "PD", "BP", "PTS"}, new String[]{"gamesPlayed", "gamesWon", "gamesDrawn", "gamesLost", "pointsDifference", "bonusPoints", "points"}, "points", "pointsDifference"),
        new League("RUGBY WORLD CUP", "rugby/164205", new String[]{"GP", "W", "D", "L", "PD", "BP", "PTS"}, new String[]{"gamesPlayed", "gamesWon", "gamesDrawn", "gamesLost", "pointsDifference", "bonusPoints", "points"}, "points", "pointsDifference").zones(2, 0, 0),
        new League("PREMIERSHIP", "rugby/267979", new String[]{"GP", "W", "D", "L", "PD", "BP", "PTS"}, new String[]{"gamesPlayed", "gamesWon", "gamesDrawn", "gamesLost", "pointsDifference", "bonusPoints", "points"}, "points", "pointsDifference").zones(4, 0, 0),
        new League("TOP 14", "rugby/270559", new String[]{"GP", "W", "D", "L", "PD", "BP", "PTS"}, new String[]{"gamesPlayed", "gamesWon", "gamesDrawn", "gamesLost", "pointsDifference", "bonusPoints", "points"}, "points", "pointsDifference").zones(6, 0, 0),
        new League("URC", "rugby/270557", new String[]{"GP", "W", "D", "L", "PD", "BP", "PTS"}, new String[]{"gamesPlayed", "gamesWon", "gamesDrawn", "gamesLost", "pointsDifference", "bonusPoints", "points"}, "points", "pointsDifference").zones(8, 0, 0),
        new League("SUPER RUGBY", "rugby/242041", new String[]{"GP", "W", "D", "L", "PD", "BP", "PTS"}, new String[]{"gamesPlayed", "gamesWon", "gamesDrawn", "gamesLost", "pointsDifference", "bonusPoints", "points"}, "points", "pointsDifference").zones(6, 0, 0),
        new League("RUGBY TESTS", "rugby/289234", new String[0], new String[0], "", ""),
        new League("NRL", "rugby-league/3", new String[]{"GP", "W", "D", "L", "PD", "BP", "PTS"}, new String[]{"gamesPlayed", "gamesWon", "gamesDrawn", "gamesLost", "pointsDifference", "bonusPoints", "points"}, "points", "pointsDifference").zones(8, 0, 0),
        // AFL (Australian rules football): the ladder is sorted by points, then percentage
        new League("AFL", "australian-football/afl",
            new String[]{"P", "W", "L", "D", "%", "PTS"}, new String[]{"gamesPlayed", "wins", "losses", "ties", "percentage", "points"}, "points", "percentage").zones(8, 0, 0),
        // more soccer (SOCCER folder): the other two UEFA cups (same 36-team league phase as the UCL) and Liga MX
        soccer("UEL", "soccer/uefa.europa", 8, 12),
        soccer("UECL", "soccer/uefa.europa.conf", 8, 12),
        soccer("LIGA MX", "soccer/mex.1", 6, 0).zones(10, 6, 0),
    };

    /** Olympic hockey (IIHF 3-2-1-0 points). ESPN gives no "wins": standings() works it out. */
    private static League olyHockey(String label, String path) {
        return new League(label, path, new String[]{"GP", "W", "OTW", "OTL", "L", "PTS"},
            new String[]{"gamesPlayed", "wins", "OTWins", "OTLosses", "losses", "points"}, "points", "pointDifferential")
            .zones(0, 1, 0).intl();
    }

    /**
     * The order of the league menu and of L2 / R2: leagues of one sport sit together (hockey, basketball, football, baseball,
     * then F1 / LoL / cricket), then the folders SOCCER, COLLEGE and INTL. LEAGUES itself never changes order: the league you
     * left the app on is saved as a position in it.
     */
    public static final int[] ORDER = buildOrder();

    /** 0 = the main menu, 1 = SOCCER folder, 2 = COLLEGE folder, 3 = INTL folder, 4 = CRICKET folder, 5 = ESPORTS folder, 6 = MORE HOCKEY folder. */
    public static int folderOf(League l) { return l.path.startsWith("rugby") ? 7 : isJuniorHockey(l.path) ? 6 : l.path.startsWith("esports") ? 5 : l.path.startsWith("cricket") ? 4 : l.college() ? 2 : l.intl ? 3 : l.soccer() ? 1 : 0; }

    /** The MORE HOCKEY folder: the junior leagues and the ECHL. */
    static boolean isJuniorHockey(String p) { return p.endsWith("/qmjhl") || p.endsWith("/ohl") || p.endsWith("/whl") || p.endsWith("/echl") || p.endsWith("/ushl"); }

    private static int[] buildOrder() {
        String[] first = {"mine", "hockey/nhl", "hockey/ahl", "hockey/pwhl", "basketball/nba", "basketball/wnba", "football/nfl", "football/cfl",
            "australian-football/afl", "baseball/mlb", "racing/f1", "golf/pga"};
        List<Integer> out = new ArrayList<>();
        for (String p : first) for (int i = 0; i < LEAGUES.length; i++) if (LEAGUES[i].path.equals(p)) out.add(i);
        String[] soccerFirst = {"soccer/eng.1", "soccer/usa.1", "soccer/mex.1", "soccer/uefa.champions", "soccer/uefa.europa", "soccer/uefa.europa.conf"};
        for (int g : new int[]{0, 6, 5, 1, 7, 4, 2, 3}) {   // then the rest of the main menu, and each folder (SOCCER, CRICKET, COLLEGE, INTL), in the order of LEAGUES
            if (g == 1) for (String p : soccerFirst) for (int i = 0; i < LEAGUES.length; i++) if (LEAGUES[i].path.equals(p) && !out.contains(i)) out.add(i);   // the 3 UEFA cups together, Liga MX next to MLS
            for (int i = 0; i < LEAGUES.length; i++) if (folderOf(LEAGUES[i]) == g && !out.contains(i)) out.add(i);
        }
        int[] a = new int[out.size()];
        for (int i = 0; i < a.length; i++) a[i] = out.get(i);
        return a;
    }

    /** The league before (dir -1) or after (+1) this one in the menu order. */
    public static int neighbor(int idx, int dir) {
        int pos = 0;
        for (int k = 0; k < ORDER.length; k++) if (ORDER[k] == idx) pos = k;
        return ORDER[((pos + dir) % ORDER.length + ORDER.length) % ORDER.length];
    }

    /** Folder where the last good answer of every feed is kept (instant start + offline). */
    public static java.io.File cacheDir;

    private static java.io.File cacheFile(String url) {
        return cacheDir == null ? null : new java.io.File(cacheDir, "feed_" + Integer.toHexString(url.hashCode()) + ".json");
    }

    /** Last saved copy of a feed, or null. */
    static String cached(String url) {
        try {
            java.io.File f = cacheFile(url);
            if (f == null || !f.exists()) return null;
            return new String(java.nio.file.Files.readAllBytes(f.toPath()), "UTF-8");
        } catch (Exception e) {
            return null;
        }
    }

    private static final Map<String, Integer> savedHash = new java.util.concurrent.ConcurrentHashMap<>();

    static String get(String url) throws Exception { return get(url, null, null); }

    /** Every team of an ESPN league from its team list: for the team picker when the league has no standings table (CFL). */
    static List<Model.Team> teamList(League lg) throws Exception {
        List<Model.Team> out = new ArrayList<>();
        JSONObject root = new JSONObject(get("https://site.api.espn.com/apis/site/v2/sports/" + lg.path + "/teams?limit=500"));
        JSONArray sports = root.optJSONArray("sports");
        JSONObject sp = sports == null ? null : sports.optJSONObject(0);
        JSONArray leagues = sp == null ? null : sp.optJSONArray("leagues");
        JSONObject l0 = leagues == null ? null : leagues.optJSONObject(0);
        JSONArray arr = l0 == null ? null : l0.optJSONArray("teams");
        for (int i = 0; arr != null && i < arr.length(); i++) {
            JSONObject wrap = arr.optJSONObject(i), team = wrap == null ? null : wrap.optJSONObject("team");
            if (team == null || !team.optBoolean("isActive", true)) continue;
            Model.Team t = new Model.Team();
            t.abbr = team.optString("abbreviation", "");
            t.name = team.optString("shortDisplayName", team.optString("displayName", t.abbr));
            t.logo = OfflineLogos.wrap(lg.path, team.optString("displayName", ""), pickLogo(team.optJSONArray("logos")));
            if (!t.abbr.isEmpty()) out.add(t);
        }
        return out;
    }

    /** Like get(), but the answer is not saved to the offline copy (for feeds that are asked every few seconds). */
    static String getFresh(String url) throws Exception { return fetch(url, null, null); }

    static String get(String url, String header, String value) throws Exception {
        String body = fetch(url, header, value);
        // Live games poll every few seconds and the feed is often unchanged: only rewrite the saved copy when it differs
        // (saves flash writes and battery).
        Integer h = body.hashCode(), old = savedHash.put(url, h);
        if (!h.equals(old)) try {
            java.io.File f = cacheFile(url);
            if (f != null) java.nio.file.Files.write(f.toPath(), body.getBytes("UTF-8"));
        } catch (Exception ignored) { savedHash.remove(url); }
        return body;
    }

    private static String fetch(String url, String header, String value) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        if (header != null) con.setRequestProperty(header, value);
        con.setConnectTimeout(10000);
        con.setReadTimeout(15000);
        con.setRequestProperty("User-Agent", "Mozilla/5.0 ThorStandings");
        StringBuilder sb = new StringBuilder(16384);
        try (InputStreamReader r = new InputStreamReader(con.getInputStream(), "UTF-8")) {
            char[] buf = new char[8192];   // big chunks instead of line by line (ESPN sends one huge line anyway)
            int n;
            while ((n = r.read(buf)) > 0) sb.append(buf, 0, n);
        } finally {
            con.disconnect();
        }
        return sb.toString();
    }

    static String standingsUrl(League lg) { return "https://site.api.espn.com/apis/v2/sports/" + lg.path + "/standings"; }

    static String scoresUrl(League lg, String date) {
        String q = (date == null ? "" : "dates=" + date);
        if (!lg.query.isEmpty()) q = q.isEmpty() ? lg.query : q + "&" + lg.query;
        return "https://site.api.espn.com/apis/site/v2/sports/" + lg.path + "/scoreboard" + (q.isEmpty() ? "" : "?" + q);
    }

    // ------------------------------------------------------------------ standings
    public static List<Model.Group> standings(League lg, boolean fromCache) throws Exception {
        if (Pwhl.is(lg)) return Pwhl.standings(lg, fromCache);
        if (Cricket.is(lg)) return new java.util.ArrayList<>();
        String body = fromCache ? cached(standingsUrl(lg)) : get(standingsUrl(lg));
        if (body == null) throw new Exception("No cache");
        JSONObject root = new JSONObject(body);
        JSONArray children = root.optJSONArray("children");
        List<JSONObject> nodes = new ArrayList<>();
        if (children != null && children.length() > 0) {
            for (int i = 0; i < children.length(); i++) nodes.add(children.getJSONObject(i));
        } else {
            nodes.add(root);
        }

        List<Model.Group> out = new ArrayList<>();
        for (JSONObject node : nodes) {
            JSONObject st = node.optJSONObject("standings");
            JSONArray entries = st == null ? null : st.optJSONArray("entries");
            if (entries == null) continue;

            Model.Group g = new Model.Group();
            g.title = node.optString("name", lg.label);
            for (int i = 0; i < entries.length(); i++) {
                JSONObject e = entries.getJSONObject(i);
                JSONObject team = e.optJSONObject("team");
                JSONObject athlete = e.optJSONObject("athlete");
                if (team == null && athlete == null) continue;

                Map<String, String> disp = new HashMap<>();
                Map<String, Double> num = new HashMap<>();
                JSONArray stats = e.optJSONArray("stats");
                if (stats != null) {
                    for (int s = 0; s < stats.length(); s++) {
                        JSONObject so = stats.getJSONObject(s);
                        String name = so.optString("name");
                        if (name.isEmpty() || disp.containsKey(name)) continue;
                        disp.put(name, so.optString("displayValue", "-"));
                        num.put(name, so.optDouble("value", 0));
                    }
                }
                if (lg.intl && !num.containsKey("wins") && num.containsKey("OTWins") && num.containsKey("points")) {
                    // IIHF: win 3, OT/SO win 2, OT/SO loss 1 → regulation wins from the points
                    long w = Math.round((num.get("points") - 2 * num.get("OTWins") - num.getOrDefault("OTLosses", 0.0)) / 3);
                    disp.put("wins", String.valueOf(Math.max(0, w)));
                    num.put("wins", (double) Math.max(0, w));
                }
                if (lg.intl) for (Map.Entry<String, String> d : disp.entrySet())   // "9.0" → "9"
                    if (d.getValue().endsWith(".0")) d.setValue(d.getValue().substring(0, d.getValue().length() - 2));

                Model.Team t = new Model.Team();
                if (team != null) {
                    t.abbr = team.optString("abbreviation", "");
                    t.name = team.optString("shortDisplayName", team.optString("displayName", t.abbr));
                    t.logo = OfflineLogos.wrap(lg.path, team.optString("displayName", ""), pickLogo(team.optJSONArray("logos")));
                } else {  // F1 drivers
                    t.abbr = athlete.optString("abbreviation", "");
                    t.name = athlete.optString("shortName", athlete.optString("displayName", t.abbr));
                    JSONObject flag = athlete.optJSONObject("flag");
                    t.logo = flag == null ? null : flag.optString("href", null);
                }
                t.vals = new String[lg.statNames.length];
                for (int k = 0; k < lg.statNames.length; k++) {
                    String v = disp.get(lg.statNames[k]);
                    t.vals[k] = (v == null || v.isEmpty()) ? "-" : v;
                }
                Double sk = num.get(lg.sortStat), tk = num.get(lg.tieStat);
                t.sortKey = sk == null ? 0 : sk;
                Double ps = num.get("playoffSeed");
                t.seed = ps == null ? 0 : (int) Math.round(ps);
                t.tieKey = tk == null ? 0 : tk;
                g.teams.add(t);
            }
            g.teams.sort((a, b) -> {
                int c = Double.compare(b.sortKey, a.sortKey);
                return c != 0 ? c : Double.compare(b.tieKey, a.tieKey);
            });
            for (int r = 0; r < g.teams.size(); r++) g.teams.get(r).rank = r + 1;
            if (!g.teams.isEmpty()) out.add(g);
        }
        if (out.isEmpty()) throw new Exception("No standings");
        return out;
    }

    /** Prefer the logo made for dark backgrounds. */
    private static String pickLogo(JSONArray logos) {
        if (logos == null || logos.length() == 0) return null;
        String first = null;
        for (int i = 0; i < logos.length(); i++) {
            JSONObject l = logos.optJSONObject(i);
            if (l == null) continue;
            String href = l.optString("href", null);
            if (first == null) first = href;
            JSONArray rel = l.optJSONArray("rel");
            if (rel != null && rel.toString().contains("\"dark\"")) return href;
        }
        return first;
    }

    // ------------------------------------------------------------------ scores
    /** True when the scoreboard ESPN sent for "today" is dated more than 2 days away (weekly leagues like the NFL send no day: false). */
    static boolean farDay(JSONObject root) {
        JSONObject day = root.optJSONObject("day");
        String d = day == null ? "" : day.optString("date", "");
        if (d.length() < 10) return false;
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            long diff = Math.abs(f.parse(d.substring(0, 10)).getTime() - System.currentTimeMillis());
            return diff > 2L * 24 * 3600 * 1000 + 12L * 3600 * 1000;
        } catch (Exception e) { return false; }
    }

    /** "MLB · off-season · next games Thu, Feb 19" from the day ESPN jumped to. */
    static String offSeasonNote(League lg, JSONObject root) {
        try {
            String d = root.optJSONObject("day").optString("date", "");
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            in.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date when = in.parse(d.substring(0, 10));
            boolean fr = ThorView.fr;
            String day = new SimpleDateFormat(fr ? "EEE d MMM" : "EEE, MMM d", fr ? Locale.FRENCH : Locale.US).format(when);
            return lg.label + (fr ? " · hors saison · prochains matchs " : " · off-season · next games ") + day;
        } catch (Exception e) { return null; }
    }

    /** One team's last result and next game (ESPN team schedule), e.g. "MTL: W 4–2 vs EDM · next BOS @ MTL Sat 7:00 PM (in 5 h)". */
    static String nextGame(League lg, String abbr) {
        try {
            JSONObject root = new JSONObject(get("https://site.api.espn.com/apis/site/v2/sports/" + lg.path + "/teams/" + abbr + "/schedule"));
            JSONArray ev = root.optJSONArray("events");
            SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", Locale.US);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));
            long now = System.currentTimeMillis();
            boolean fr = ThorView.fr;
            String last = null, next = null;
            for (int i = 0; ev != null && i < ev.length(); i++) {
                JSONObject e = ev.optJSONObject(i);
                if (e == null) continue;
                long t = iso.parse(e.optString("date")).getTime();
                JSONObject comp = e.optJSONArray("competitions") == null ? null : e.optJSONArray("competitions").optJSONObject(0);
                JSONObject st = comp == null ? null : comp.optJSONObject("status");
                boolean done = st != null && st.optJSONObject("type") != null && st.optJSONObject("type").optBoolean("completed", false);
                if (done && comp != null) {   // keep the most recent result
                    JSONArray cs = comp.optJSONArray("competitors");
                    JSONObject me = null, them = null;
                    for (int k = 0; cs != null && k < cs.length(); k++) {
                        JSONObject c = cs.optJSONObject(k);
                        JSONObject tm = c == null ? null : c.optJSONObject("team");
                        if (tm != null && abbr.equalsIgnoreCase(tm.optString("abbreviation"))) me = c; else them = c;
                    }
                    if (me != null && them != null) {
                        String ms = score(me), ts = score(them);
                        boolean win = me.optBoolean("winner", false), tie = !win && !them.optBoolean("winner", false);
                        last = abbr + ": " + (win ? (fr ? "V " : "W ") : tie ? (fr ? "N " : "T ") : (fr ? "D " : "L ")) + ms + "–" + ts
                            + (fr ? " contre " : " vs ") + them.optJSONObject("team").optString("abbreviation", "");
                    }
                } else if (next == null && t > now - 3 * 3600_000L) {
                    String when = new SimpleDateFormat(fr ? "EEE d MMM HH:mm" : "EEE, MMM d h:mm a", fr ? Locale.FRENCH : Locale.US).format(new Date(t));
                    long in = t - now;
                    String cd = in > 0 && in < 24 * 3600_000L ? (fr ? " (dans " : " (in ") + (in >= 3600_000L ? in / 3600_000L + " h" : Math.max(1, in / 60_000L) + " min") + ")" : "";
                    next = e.optString("shortName", abbr) + " · " + when + cd;
                }
            }
            if (last == null && next == null) return null;
            return (last != null ? last : abbr) + (next != null ? (fr ? " · prochain " : " · next ") + next : "");
        } catch (Exception ignored) { }
        return null;
    }

    private static String score(JSONObject competitor) {
        Object s = competitor.opt("score");
        if (s instanceof JSONObject) return ((JSONObject) s).optString("displayValue", "");
        return s == null ? "" : String.valueOf(s);
    }

    /** date = "yyyyMMdd" or null for today. */
    public static Model.Scoreboard scores(League lg, String date, boolean fromCache) throws Exception {
        if (Pwhl.is(lg)) return Pwhl.scores(lg, date, fromCache);
        if (Cricket.is(lg)) return Cricket.scores(lg, date, fromCache);
        if (Esports.is(lg)) return Esports.scores(lg, date, fromCache);
        if (Golf.is(lg)) return Golf.scores(lg, date, fromCache);
        String url = scoresUrl(lg, date);
        String body = fromCache ? cached(url) : get(url);
        if (body == null) throw new Exception("No cache");
        JSONObject root = new JSONObject(body);
        Model.Scoreboard sb = new Model.Scoreboard();
        JSONArray leagues = root.optJSONArray("leagues");
        if (leagues != null && leagues.length() > 0) sb.leagueLogo = pickLogo(leagues.getJSONObject(0).optJSONArray("logos"));

        JSONArray events = root.optJSONArray("events");
        if (events == null) return sb;
        if (date == null && farDay(root)) { sb.note = offSeasonNote(lg, root); return sb; }   // off-season: asked for today, ESPN jumps to its next game day (MLB in November -> spring training in February)
        String sport = lg.path.split("/")[0];
        if ("racing".equals(sport)) { racing(events, sb); for (Model.Game g : sb.games) g.league = lg.path; return sb; }

        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", Locale.US);
        iso.setTimeZone(TimeZone.getTimeZone("UTC"));

        for (int i = 0; i < events.length(); i++) {
            JSONObject ev = events.getJSONObject(i);
            JSONArray comps = ev.optJSONArray("competitions");
            if (comps == null || comps.length() == 0) continue;
            JSONObject comp = comps.getJSONObject(0);

            Model.Game g = new Model.Game();
            g.id = ev.optString("id", comp.optString("id", String.valueOf(i)));
            g.sport = sport;
            g.league = lg.path;
            JSONObject status = comp.optJSONObject("status");
            if (status == null) status = ev.optJSONObject("status");
            if (status != null) {
                g.period = status.optInt("period", 0);
                g.clock = status.optString("displayClock", "");
                JSONObject type = status.optJSONObject("type");
                if (type != null) {
                    g.state = type.optString("state", "pre");
                    g.detail = type.optString("shortDetail", type.optString("detail", ""));
                }
            }
            try {
                Date d = iso.parse(ev.optString("date", ""));
                if (d != null) g.startMs = d.getTime();
            } catch (Exception ignored) { }

            JSONObject situation = comp.optJSONObject("situation");
            String possessionId = "";
            if (situation != null) {
                JSONObject lp = situation.optJSONObject("lastPlay");
                if (lp != null) g.lastPlay = lp.optString("text", "");
                g.downText = situation.optString("downDistanceText", "");
                g.possessionText = situation.optString("possessionText", "");
                g.down = situation.optInt("down", -1);
                g.toGo = situation.optInt("distance", -1);
                g.redZone = situation.optBoolean("isRedZone", false);
                g.awayTimeouts = situation.optInt("awayTimeouts", -1);
                g.homeTimeouts = situation.optInt("homeTimeouts", -1);
                possessionId = situation.optString("possession", "");
                g.balls = situation.optInt("balls", -1);
                g.strikes = situation.optInt("strikes", -1);
                g.outs = situation.optInt("outs", -1);
                String[] keys = {"onFirst", "onSecond", "onThird"};
                for (int b = 0; b < 3; b++) {   // either true/false or the runner (with athlete) depending on the feed
                    Object o = situation.opt(keys[b]);
                    if (o instanceof Boolean) g.bases[b] = (Boolean) o;
                    else if (o instanceof JSONObject) { g.bases[b] = true; g.runners[b] = athleteName((JSONObject) o); }
                }
                JSONObject bat = situation.optJSONObject("batter"), pit = situation.optJSONObject("pitcher");
                if (bat != null) { g.batter = athleteName(bat); g.batterInfo = bat.optString("summary", ""); }
                if (pit != null) { g.pitcher = athleteName(pit); g.pitcherInfo = pit.optString("summary", ""); }
            }
            JSONObject seasonObj = ev.optJSONObject("season");
            g.preseason = seasonObj != null && seasonObj.optInt("type", 2) == 1;
            JSONObject series = comp.optJSONObject("series");
            if (series != null) g.series = series.optString("summary", "");
            JSONArray notes = comp.optJSONArray("notes");
            if (notes != null && notes.length() > 0 && notes.optJSONObject(0) != null)
                g.note = notes.optJSONObject(0).optString("headline", "");
            JSONObject venue = comp.optJSONObject("venue");
            if (venue != null) g.venue = venue.optString("fullName", "");
            JSONArray bc = comp.optJSONArray("broadcasts");
            if (bc != null && bc.length() > 0) {
                JSONArray names = bc.getJSONObject(0).optJSONArray("names");
                if (names != null && names.length() > 0) g.tv = names.optString(0, "");
            }
            JSONArray heads = comp.optJSONArray("headlines");
            if (heads != null && heads.length() > 0) {
                JSONObject hd = heads.getJSONObject(0);
                g.headline = hd.optString("shortLinkText", hd.optString("description", ""));
            }

            JSONArray cs = comp.optJSONArray("competitors");
            if (cs == null) continue;
            for (int c = 0; c < cs.length(); c++) {
                JSONObject co = cs.getJSONObject(c);
                Model.Side s = "home".equals(co.optString("homeAway")) ? g.home : g.away;
                JSONObject t = co.optJSONObject("team");
                if (t != null) {
                    s.abbr = t.optString("abbreviation", "");
                    s.name = t.optString("shortDisplayName", t.optString("name", s.abbr));
                    String dark = t.optString("logoDark", "");
                    s.logo = OfflineLogos.wrap(lg.path, t.optString("displayName", ""), !dark.isEmpty() ? dark : t.optString("logo", null));
                    s.color = pickColor(t.optString("color", ""), t.optString("alternateColor", ""));
                    s.ledA = parse(t.optString("color", ""));
                    s.ledB = parse(t.optString("alternateColor", ""));
                    int[] fix = COLOR_FIX.get(lg.path + ":" + s.abbr);   // {card, light A, light B}
                    if (fix != null) { s.color = fix[0]; s.ledA = fix[1]; s.ledB = fix[2]; }
                    if (lg.intl && t.optString("color", "").isEmpty()) {   // Olympic teams come without colors: use the flag
                        int[] flag = Cricket.flag(s.abbr, t.optString("displayName", ""));
                        if (flag != null) { s.color = pickColor(hex(flag[0]), hex(flag[1])); s.ledA = flag[0]; s.ledB = flag[1]; }
                    }
                    s.teamId = t.optString("id", "");
                }
                // college: AP / coaches top-25 rank in front of the name ("#9 Texas Tech")
                JSONObject cr = co.optJSONObject("curatedRank");
                int rank = cr == null ? 0 : cr.optInt("current", 0);
                if (lg.college() && rank > 0 && rank <= 25) s.name = "#" + rank + " " + s.name;
                JSONArray lead = co.optJSONArray("leaders");
                if (lead != null && lead.length() > 0) {
                    JSONObject cat = lead.optJSONObject(0);
                    JSONArray ls0 = cat == null ? null : cat.optJSONArray("leaders");
                    JSONObject top = ls0 == null || ls0.length() == 0 ? null : ls0.optJSONObject(0);
                    JSONObject ath = top == null ? null : top.optJSONObject("athlete");
                    if (ath != null) s.leader = ath.optString("shortName", ath.optString("displayName", "")) + " " + top.optString("displayValue", "");
                }
                s.score = co.optString("score", "");
                s.winner = co.optBoolean("winner", false);
                JSONArray recs = co.optJSONArray("records");
                if (recs != null && recs.length() > 0) s.record = recs.getJSONObject(0).optString("summary", "");
                JSONArray ls = co.optJSONArray("linescores");
                if (ls != null) {
                    for (int k = 0; k < ls.length(); k++) {
                        JSONObject l = ls.optJSONObject(k);
                        if (l != null) s.lines.add(l.optString("displayValue", String.valueOf((int) l.optDouble("value", 0))));
                    }
                }
                JSONArray st = co.optJSONArray("statistics");
                if (st != null) {
                    for (int k = 0; k < st.length(); k++) {
                        JSONObject so = st.optJSONObject(k);
                        if (so != null && "saves".equals(so.optString("name"))) {
                            try { s.saves = (int) Double.parseDouble(so.optString("displayValue", "-1")); }
                            catch (Exception ignored) { }
                        }
                    }
                }
            }
            if (!possessionId.isEmpty())
                g.possession = possessionId.equals(g.home.teamId) ? "home" : possessionId.equals(g.away.teamId) ? "away" : "";
            if ("football".equals(sport)) footballSpot(g);

            // Soccer goals and red cards (and any sport that lists scoring details)
            JSONArray det = comp.optJSONArray("details");
            if (det != null) {
                for (int k = 0; k < det.length(); k++) {
                    JSONObject d = det.optJSONObject(k);
                    boolean red = d != null && d.optBoolean("redCard", false);
                    if (d == null || !d.optBoolean("scoringPlay", false) && !red) continue;
                    Model.Goal goal = new Model.Goal();
                    goal.red = red;
                    JSONObject tm = d.optJSONObject("team");
                    goal.home = tm != null && tm.optString("id", "").equals(g.home.teamId);
                    JSONObject clk = d.optJSONObject("clock");
                    goal.time = clk == null ? "" : clk.optString("displayValue", "");
                    JSONArray who = d.optJSONArray("athletesInvolved");
                    JSONObject a0 = who == null || who.length() == 0 ? null : who.optJSONObject(0);
                    goal.who = a0 == null ? "Goal" : a0.optString("shortName", a0.optString("displayName", "Goal"));
                    if (d.optBoolean("penaltyKick", false)) goal.extra = "PEN";
                    if (d.optBoolean("ownGoal", false)) goal.extra = "OG";
                    g.goals.add(goal);
                }
            }
            // Betting odds from ESPN (fallback when Polymarket has nothing)
            JSONArray odds = comp.optJSONArray("odds");
            if (odds != null && odds.length() > 0) readOdds(g, odds.optJSONObject(0));

            // Hockey shots on goal = your goals + the other goalie's saves.
            if ("hockey".equals(sport) && !"pre".equals(g.state)) {
                if (g.home.saves >= 0 && g.away.scoreInt() >= 0) g.away.shots = g.away.scoreInt() + g.home.saves;
                if (g.away.saves >= 0 && g.home.scoreInt() >= 0) g.home.shots = g.home.scoreInt() + g.away.saves;
            }
            sb.games.add(g);
        }
        if (date == null && "football".equals(sport)) onlyToday(sb.games);
        // Live games first, then upcoming (by start time), then finished.
        sb.games.sort((a, b) -> {
            int ra = rank(a), rb = rank(b);
            if (ra != rb) return ra - rb;
            return Long.compare(a.startMs, b.startMs);
        });
        return sb;
    }

    /**
     * Without a date, ESPN answers a football request with the whole week (Thursday to Monday, and it only moves on to the next
     * week on Wednesday). So on a Tuesday the app showed Sunday's finished games under TODAY (your Bills, who were not playing).
     * "Today" keeps: games that start today (your clock), games still live, and games that started within the last 5 hours
     * (a late game that crosses midnight).
     */
    private static void onlyToday(List<Model.Game> games) {
        java.util.Calendar c = java.util.Calendar.getInstance();
        c.set(java.util.Calendar.HOUR_OF_DAY, 0); c.set(java.util.Calendar.MINUTE, 0);
        c.set(java.util.Calendar.SECOND, 0); c.set(java.util.Calendar.MILLISECOND, 0);
        final long dayStart = c.getTimeInMillis();
        c.add(java.util.Calendar.DAY_OF_YEAR, 1);
        final long dayEnd = c.getTimeInMillis(), now = System.currentTimeMillis();
        games.removeIf(g -> !(g.startMs <= 0 || g.isLive()
            || (g.startMs >= dayStart && g.startMs < dayEnd)
            || (g.startMs <= now && g.startMs + 5 * 3600_000L >= now)));
    }

    /** F1: every session (FP1, Qualifying, Race…) of each Grand Prix becomes one card. */
    private static void racing(JSONArray events, Model.Scoreboard sb) throws Exception {
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", Locale.US);
        iso.setTimeZone(TimeZone.getTimeZone("UTC"));
        for (int i = 0; i < events.length(); i++) {
            JSONObject ev = events.getJSONObject(i);
            String eventName = ev.optString("shortName", ev.optString("name", "Grand Prix"));
            JSONObject circuit = ev.optJSONObject("circuit");
            String circuitName = circuit == null ? "" : circuit.optString("fullName", "");
            JSONArray comps = ev.optJSONArray("competitions");
            if (comps == null) continue;
            for (int k = 0; k < comps.length(); k++) {
                JSONObject comp = comps.getJSONObject(k);
                Model.Game g = new Model.Game();
                g.id = ev.optString("id") + "-" + comp.optString("id", String.valueOf(k));
                g.sport = "racing";
                g.event = eventName.replace("Grand Prix", "GP");
                g.venue = circuitName;
                JSONObject type = comp.optJSONObject("type");
                String session = type == null ? "" : type.optString("abbreviation", "");
                g.away.name = session;
                g.away.abbr = session.toUpperCase();
                g.home.name = g.event;
                JSONObject status = comp.optJSONObject("status");
                if (status != null) {
                    JSONObject st = status.optJSONObject("type");
                    if (st != null) {
                        g.state = st.optString("state", "pre");
                        g.detail = st.optString("shortDetail", st.optString("detail", ""));
                    }
                    g.clock = status.optString("displayClock", "");
                }
                try {
                    Date d = iso.parse(comp.optString("date", ""));
                    if (d != null) g.startMs = d.getTime();
                } catch (Exception ignored) { }
                JSONArray bc = comp.optJSONArray("broadcasts");
                if (bc != null && bc.length() > 0) {
                    JSONArray names = bc.getJSONObject(0).optJSONArray("names");
                    if (names != null && names.length() > 0) g.tv = names.optString(0, "");
                }
                JSONArray cs = comp.optJSONArray("competitors");
                if (cs != null) {
                    List<JSONObject> order = new ArrayList<>();
                    for (int c = 0; c < cs.length(); c++) order.add(cs.getJSONObject(c));
                    order.sort((a, b) -> a.optInt("order", 999) - b.optInt("order", 999));
                    for (JSONObject co : order) {
                        JSONObject ath = co.optJSONObject("athlete");
                        if (ath == null) continue;
                        g.results.add(ath.optString("shortName", ath.optString("displayName", "?")));
                        if (g.results.size() >= 10) break;
                    }
                }
                g.away.color = 0xFFE10600; // F1 red
                g.home.color = 0xFF3A3F4A;
                sb.games.add(g);
            }
        }
        sb.games.sort((a, b) -> {
            int ra = rank(a), rb = rank(b);
            if (ra != rb) return ra - rb;
            return ra == 2 ? Long.compare(b.startMs, a.startMs) : Long.compare(a.startMs, b.startMs);
        });
    }

    /**
     * Where the ball is, from "KC 25" / "50" (possessionText, or the end of "1st & 10 at KC 25").
     * Field coordinates: 0 = away team's goal line (left side of the screen), 100 = home goal line (right).
     */
    static void footballSpot(Model.Game g) {
        String spot = g.possessionText;
        if (spot.isEmpty() && g.downText.contains(" at ")) spot = g.downText.substring(g.downText.lastIndexOf(" at ") + 4);
        spot = spot.trim();
        try {
            String[] parts = spot.split(" ");
            int n = Integer.parseInt(parts[parts.length - 1].replaceAll("[^0-9]", ""));
            if (parts.length == 1) g.ballYard = n == 50 ? 50 : -1;
            else if (parts[0].equalsIgnoreCase(g.home.abbr)) g.ballYard = 100 - n;
            else if (parts[0].equalsIgnoreCase(g.away.abbr)) g.ballYard = n;
        } catch (Exception ignored) { }
        if (g.down < 0 || g.toGo < 0) {   // "3rd & 7" / "1st & Goal"
            try {
                String t = g.downText.toLowerCase(java.util.Locale.US);
                g.down = Integer.parseInt(t.substring(0, 1));
                String after = t.substring(t.indexOf('&') + 1).trim().split(" ")[0];
                g.toGo = after.startsWith("goal") ? 0 : Integer.parseInt(after);
            } catch (Exception ignored) { }
        }
    }

    /** The league's own logo (dark version), from the saved scoreboard or a fresh one. */
    /** Leagues whose logo we know without asking ESPN. */
    static String fixedLogo(League lg) {
        if (lg.path.startsWith("esports/lol")) return "asset:league/lol.png";
        if (lg.path.equals("esports/cs2")) return "asset:league/cs2.png";
        if (lg.path.equals("esports/valorant")) return "asset:league/valorant.png";
        if (lg.path.equals("esports/dota2")) return "asset:league/dota2.png";
        if (lg.path.equals("esports/r6")) return "asset:league/r6.png";
        if (lg.path.startsWith("esports")) return "asset:league/esports.png";
        if (lg.path.endsWith("/pwhl")) return "asset:league/pwhl.png";
        if (lg.path.endsWith("/ahl")) return "asset:league/ahl.png";
        if (lg.path.endsWith("/qmjhl")) return "asset:league/qmjhl.png";
        if (lg.path.endsWith("/ohl")) return "asset:league/ohl.png";
        if (lg.path.endsWith("/whl")) return "asset:league/whl.png";
        if (lg.path.endsWith("/echl")) return "asset:league/echl.png";
        if (lg.path.endsWith("/ushl")) return "asset:league/ushl.png";
        if (lg.path.startsWith("cricket")) return "asset:league/cricket.png";
        if (lg.path.endsWith("mens-college-hockey")) return "asset:league/ncaa_hockey.png";
        String packed = OfflineLogos.league(lg.path);
        if (packed != null) return packed;
        if (lg.path.equals("racing/f1")) return "asset:league/f1.png";
        if (lg.path.equals("racing/f1x")) return "https://a.espncdn.com/i/teamlogos/leagues/500/f1.png|https://a.espncdn.com/combiner/i?img=/i/teamlogos/leagues/500/f1.png";
        return null;
    }

    static String leagueLogo(League lg) {
        String fixed = fixedLogo(lg);
        if (fixed != null) return fixed;
        if (lg.mine() || lg.path.endsWith("/pwhl") || Pwhl.is(lg) || lg.path.startsWith("esports")) return null;
        try {
            String url = scoresUrl(lg, null);
            String body = cached(url);
            if (body == null) body = get(url);
            JSONArray leagues = new JSONObject(body).optJSONArray("leagues");
            if (leagues == null || leagues.length() == 0) return null;
            return pickLogo(leagues.getJSONObject(0).optJSONArray("logos"));
        } catch (Exception e) {
            return null;
        }
    }

    /** {athlete:{shortName}} or {shortName} -> "A. Judge" */
    private static String athleteName(JSONObject o) {
        JSONObject a = o.optJSONObject("athlete");
        if (a == null) a = o;
        return a.optString("shortName", a.optString("displayName", a.optString("fullName", "")));
    }

    /** American moneyline ("+150", -180) -> implied chance. */
    static float implied(String ml) {
        try {
            double v = Double.parseDouble(ml.replace("+", "").trim());
            if (v == 0) return -1;
            return (float) (v < 0 ? -v / (-v + 100) : 100 / (v + 100));
        } catch (Exception e) {
            return -1;
        }
    }

    private static String mlString(JSONObject o, String... path) {
        JSONObject cur = o;
        for (int i = 0; i < path.length - 1 && cur != null; i++) cur = cur.optJSONObject(path[i]);
        return cur == null ? "" : cur.optString(path[path.length - 1], "");
    }

    private static void readOdds(Model.Game g, JSONObject o) {
        if (o == null) return;
        String a = mlString(o, "awayTeamOdds", "moneyLine"), h = mlString(o, "homeTeamOdds", "moneyLine");
        if (a.isEmpty()) a = mlString(o, "moneyline", "away", "close", "odds");
        if (h.isEmpty()) h = mlString(o, "moneyline", "home", "close", "odds");
        String d = mlString(o, "drawOdds", "moneyLine");
        float pa = implied(a), ph = implied(h), pd = implied(d);
        if (pa < 0 || ph < 0) return;
        float sum = pa + ph + (pd > 0 ? pd : 0);  // remove the bookmaker margin
        g.away.odds = pa / sum;
        g.home.odds = ph / sum;
        g.drawOdds = pd > 0 ? pd / sum : -1;
        JSONObject prov = o.optJSONObject("provider");
        g.oddsSource = prov == null ? "ODDS" : prov.optString("name", "ODDS").toUpperCase();
    }

    static int rank(Model.Game g) {
        return g.isLive() ? 0 : (g.isFinal() ? 2 : 1);
    }

    /** Team color, but swap to the alternate color if the main one is too dark to see on black. */
    static int pickColor(String main, String alt) {
        int m = parse(main), a = parse(alt);
        if (m != 0 && lum(m) > 0.08) return m;
        if (a != 0 && lum(a) > 0.08) return a;
        return m != 0 ? m : 0xFF3A3F4A;
    }

    private static String hex(int c) { return String.format(Locale.US, "%06X", c & 0xFFFFFF); }

    private static int parse(String hex) {
        try {
            if (hex == null || hex.length() != 6) return 0;
            return Color.parseColor("#" + hex);
        } catch (Exception e) {
            return 0;
        }
    }

    private static double lum(int c) {
        return (0.2126 * Color.red(c) + 0.7152 * Color.green(c) + 0.0722 * Color.blue(c)) / 255.0;
    }
}
