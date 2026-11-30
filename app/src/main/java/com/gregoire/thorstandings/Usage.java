package com.gregoire.thorstandings;

import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Locale;

/**
 * A rough, anonymous count of how many people use the app and which version: once a day, a background
 * thread hits two counters (no account, no device ID, no personal data) at countapi.mileshilliard.com
 * (a free, no-signup hit counter: a GET request that adds 1 to a named number). Off in Settings turns it off.
 */
final class Usage {
    private Usage() {}

    private static final String BASE = "https://countapi.mileshilliard.com/api/v1/hit/";

    static void ping(String version, String lastDay, java.util.function.Consumer<String> onDone) {
        ping(version, lastDay, new java.util.ArrayList<>(), onDone);
    }

    /**
     * extra = more counters to add 1 to, once a day: "thorsport_fav_<league>_<team>" for each favourite team and
     * "thorsport_off_<sport>" for each sport switched off completely (the same names as the Mac app, so they add up).
     */
    static void ping(String version, String lastDay, java.util.List<String> extra, java.util.function.Consumer<String> onDone) {
        new Thread(() -> {
            String today = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new java.util.Date());
            if (today.equals(lastDay)) return;   // already counted today
            boolean ok = hit("thorsport_opens_" + today) & hit("thorsport_v_" + version.replace('.', '_'));
            for (String k : extra) hit(k);
            if (ok) onDone.accept(today);
        }).start();
    }

    /** A counter name: letters and digits, everything else "_" (e.g. "hockey/nhl|MTL" -> "hockey_nhl_MTL"). */
    static String key(String s) {
        String k = s.replaceAll("[^A-Za-z0-9]+", "_");
        return k.length() > 60 ? k.substring(0, 60) : k;
    }

    /** The counters for the favourite teams (up to 20) and the sports switched off completely. */
    static java.util.List<String> extraKeys(java.util.Set<String> favKeys, java.util.Set<String> hiddenLeagues) {
        java.util.List<String> out = new java.util.ArrayList<>();
        int n = 0;
        for (String f : favKeys) { if (n++ >= 20) break; out.add("thorsport_fav_" + key(f)); }
        String[][] sports = {{"Hockey", "hockey/"}, {"Basketball", "basketball/"}, {"Football", "football/"}, {"Baseball", "baseball/"},
            {"Soccer", "soccer/"}, {"Racing & golf", "racing/", "golf/"}, {"Cricket", "cricket/"}, {"Esports", "esports/"}};
        for (String[] sp : sports) {
            boolean any = false, allOff = true;
            for (Espn.League l : Espn.LEAGUES) {
                boolean in = false;
                for (int i = 1; i < sp.length; i++) if (l.path.startsWith(sp[i])) in = true;
                if (!in) continue;
                any = true;
                if (!hiddenLeagues.contains(l.path)) { allOff = false; break; }
            }
            if (any && allOff) out.add("thorsport_off_" + key(sp[0]));
        }
        return out;
    }

    private static boolean hit(String key) {
        try {
            HttpURLConnection con = (HttpURLConnection) new URL(BASE + key).openConnection();
            con.setConnectTimeout(6000);
            con.setReadTimeout(6000);
            int code = con.getResponseCode();
            con.disconnect();
            return code == 200;
        } catch (Exception e) {
            return false;
        }
    }
}
