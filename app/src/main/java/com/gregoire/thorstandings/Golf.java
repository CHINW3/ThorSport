package com.gregoire.thorstandings;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * PGA Tour, from ESPN's golf scoreboard: the week's tournament with its whole leaderboard.
 * One Game per tournament (sport "golf"); the leaderboard rows are in Game.board:
 * {pos, name, flag url, total, today, thru, R1, R2, R3, R4}.
 */
final class Golf {
    private Golf() {}

    static boolean is(Espn.League lg) { return lg.path.startsWith("golf"); }

    static final int GREEN = 0xFF2E9E5B;

    static Model.Scoreboard scores(Espn.League lg, String date, boolean fromCache) throws Exception {
        String url = "https://site.api.espn.com/apis/site/v2/sports/" + lg.path + "/scoreboard" + (date == null ? "" : "?dates=" + date);
        String body = fromCache ? Espn.cached(url) : Espn.get(url);
        if (body == null) throw new Exception("No cache");
        JSONObject root = new JSONObject(body);
        Model.Scoreboard sb = new Model.Scoreboard();
        JSONArray events = root.optJSONArray("events");
        for (int i = 0; events != null && i < events.length(); i++) {
            Model.Game g = tournament(lg, events.optJSONObject(i));
            if (g != null) sb.games.add(g);
        }
        sb.games.sort((a, b) -> {
            int ra = Espn.rank(a), rb = Espn.rank(b);
            return ra != rb ? ra - rb : Long.compare(a.startMs, b.startMs);
        });
        return sb;
    }

    private static long time(String iso) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date d = f.parse(iso);
            return d == null ? 0 : d.getTime();
        } catch (Exception e) { return 0; }
    }

    private static Model.Game tournament(Espn.League lg, JSONObject ev) {
        if (ev == null) return null;
        Model.Game g = new Model.Game();
        g.id = "golf" + ev.optString("id");
        g.sport = "golf";
        g.league = lg.path;
        g.event = ev.optString("name", "Tournament");
        g.startMs = time(ev.optString("date", ""));
        JSONObject st = ev.optJSONObject("status");
        JSONObject type = st == null ? null : st.optJSONObject("type");
        String state = type == null ? "pre" : type.optString("state", "pre");
        g.state = state;
        JSONArray comps = ev.optJSONArray("competitions");
        JSONObject comp = comps == null ? null : comps.optJSONObject(0);
        int round = 0;
        if (comp != null) {
            JSONObject cs = comp.optJSONObject("status");
            round = cs == null ? 0 : cs.optInt("period", 0);
            g.tv = comp.optString("broadcast", "");
            JSONArray venue = comp.optJSONArray("venue") == null ? null : comp.optJSONArray("venue");
            JSONObject v = comp.optJSONObject("venue");
            if (v != null) g.venue = v.optString("fullName", "");
            JSONArray people = comp.optJSONArray("competitors");
            if (people != null) board(g, people);
        }
        if (g.isLive()) g.detail = ThorView.tr("Round ", "Ronde ") + Math.max(1, round);
        else if (g.isFinal()) g.detail = ThorView.tr("Final", "Final");
        else g.detail = g.startMs > 0 ? new SimpleDateFormat("EEE d MMM", Locale.getDefault()).format(new Date(g.startMs)).toUpperCase(Locale.ROOT) : "";
        g.away.abbr = "PGA";
        g.away.name = g.event;
        g.away.color = GREEN;
        g.away.ledA = GREEN; g.away.ledB = 0xFFFFFFFF;
        g.home.abbr = g.board.isEmpty() ? "" : last(g.board.get(0)[1]);
        g.home.name = g.board.isEmpty() ? "" : g.board.get(0)[1];
        g.home.score = g.board.isEmpty() ? "" : g.board.get(0)[3];
        g.home.color = GREEN; g.home.ledA = GREEN; g.home.ledB = 0xFFFFFFFF;
        return g;
    }

    private static String last(String full) {
        int sp = full.lastIndexOf(' ');
        return (sp >= 0 ? full.substring(sp + 1) : full).toUpperCase(Locale.ROOT);
    }

    /** "-12" -> -12, "E" -> 0, "+3" -> 3; anything else (CUT, WD, "--") -> a big number. */
    static int par(String s) {
        if (s == null) return 999;
        s = s.trim();
        if (s.equals("E")) return 0;
        try { return Integer.parseInt(s.startsWith("+") ? s.substring(1) : s); } catch (Exception e) { return 999; }
    }

    private static void board(Model.Game g, JSONArray people) {
        int n = people.length();
        String[][] rows = new String[n][];
        int[] order = new int[n];
        for (int i = 0; i < n; i++) {
            JSONObject c = people.optJSONObject(i);
            if (c == null) { rows[i] = new String[10]; java.util.Arrays.fill(rows[i], ""); continue; }
            JSONObject ath = c.optJSONObject("athlete");
            JSONObject flag = ath == null ? null : ath.optJSONObject("flag");
            String[] r = new String[10];
            r[0] = "";
            r[1] = ath == null ? "" : ath.optString("displayName", ath.optString("fullName", ""));
            r[2] = flag == null ? "" : flag.optString("href", "");
            String total = c.optString("score", "");
            r[3] = total.isEmpty() ? "–" : total;
            order[i] = c.optInt("order", i + 1);
            JSONArray rounds = c.optJSONArray("linescores");
            String today = "–", thru = "";
            for (int k = 0; k < 4; k++) r[6 + k] = "";
            int liveRound = -1;
            for (int k = 0; rounds != null && k < rounds.length(); k++) {
                JSONObject rd = rounds.optJSONObject(k);
                if (rd == null) continue;
                JSONArray holes = rd.optJSONArray("linescores");
                int played = 0;
                for (int h = 0; holes != null && h < holes.length(); h++) { JSONObject ho = holes.optJSONObject(h); if (ho != null && ho.has("value")) played++; }
                double strokes = rd.optDouble("value", 0);
                int idx = rd.optInt("period", k + 1) - 1;
                if (played >= 18 || (holes == null && strokes > 0)) { if (idx >= 0 && idx < 4) r[6 + idx] = String.valueOf((int) strokes); today = rd.optString("displayValue", "–"); thru = "F"; }
                else if (played > 0) { liveRound = idx; today = rd.optString("displayValue", "–"); thru = String.valueOf(played); if (idx >= 0 && idx < 4) r[6 + idx] = String.valueOf((int) strokes); }
            }
            JSONObject cst = c.optJSONObject("status");
            if (cst != null) {   // some feeds say "CUT", "WD" or a tee time
                String dv = cst.optString("displayValue", "");
                JSONObject ct = cst.optJSONObject("type");
                String nm = ct == null ? "" : ct.optString("name", "");
                if (nm.contains("CUT") || dv.equals("CUT")) { thru = "CUT"; today = "–"; }
                else if (nm.contains("WD") || dv.equals("WD")) { thru = "WD"; today = "–"; }
                else if (thru.isEmpty() && !dv.isEmpty()) thru = dv;
            }
            r[4] = today;
            r[5] = thru;
            rows[i] = r;
        }
        // positions: ties share a rank ("T3")
        Integer[] idxs = new Integer[n];
        for (int i = 0; i < n; i++) idxs[i] = i;
        java.util.Arrays.sort(idxs, (a, b) -> Integer.compare(order[a], order[b]));
        int[] pos = new int[n];
        for (int k = 0; k < n; k++) {
            int cur = idxs[k];
            pos[k] = k > 0 && rows[cur][3].equals(rows[idxs[k - 1]][3]) ? pos[k - 1] : k + 1;
        }
        for (int k = 0; k < n; k++) {
            boolean tie = (k > 0 && pos[k] == pos[k - 1]) || (k + 1 < n && pos[k + 1] == pos[k]);
            String[] r = rows[idxs[k]];
            r[0] = (tie ? "T" : "") + pos[k];
            if ("CUT".equals(r[5]) || "WD".equals(r[5])) r[0] = r[5];
            g.board.add(r);
        }
    }
}
