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

    /**
     * Opens + version, at most once a day per install, safe against the screen being rebuilt several times
     * (two screens, rotation, reopening): the day is marked as counted BEFORE anything is sent, inside a lock,
     * so a second call the same day does nothing. If the network fails, the mark is removed to try again later.
     * The mark lives in the app's prefs, which survive app updates: an update the same day never counts twice.
     */
    static void pingOnce(android.content.SharedPreferences prefs, String version) {
        final String today = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new java.util.Date());
        synchronized (Usage.class) {
            if (today.equals(prefs.getString("usageDay", ""))) return;
            prefs.edit().putString("usageDay", today).commit();   // claimed now (commit = written before we go on)
        }
        new Thread(() -> {
            boolean ok = hit("thorsport_opens_" + today);
            if (ok) hit("thorsport_v_" + version.replace('.', '_'));
            else synchronized (Usage.class) { if (today.equals(prefs.getString("usageDay", ""))) prefs.edit().putString("usageDay", "").apply(); }
        }).start();
    }

    /**
     * Favourite teams and switched-off sports: each counter +1 once a day, as soon as the team is starred (not only at
     * start), so a team starred in the afternoon still counts that day. The counters sent today are remembered in prefs.
     */
    static synchronized void teams(android.content.SharedPreferences prefs, java.util.Set<String> favKeys, java.util.Set<String> hiddenLeagues) {
        final java.util.List<String> keys = extraKeys(new java.util.HashSet<>(favKeys), new java.util.HashSet<>(hiddenLeagues));
        new Thread(() -> {
            synchronized (Usage.class) {
                String today = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new java.util.Date());
                java.util.Set<String> seen = new java.util.HashSet<>();
                if (today.equals(prefs.getString("usageSeenDay", ""))) seen.addAll(prefs.getStringSet("usageSeenKeys", new java.util.HashSet<>()));
                boolean changed = false;
                for (String k : keys) if (!seen.contains(k) && hit(k)) { seen.add(k); changed = true; }
                if (changed || !today.equals(prefs.getString("usageSeenDay", "")))
                    prefs.edit().putString("usageSeenDay", today).putStringSet("usageSeenKeys", seen).apply();
            }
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
        for (String f : favKeys) { if (n++ >= 100) break; out.add("thorsport_fav_" + key(f)); }
        String[][] sports = {{"Hockey", "hockey/"}, {"Basketball", "basketball/"}, {"Football", "football/"}, {"Baseball", "baseball/"},
            {"Soccer", "soccer/"}, {"Racing & golf", "racing/", "golf/"}, {"Cricket", "cricket/"}, {"Esports", "esports/"}, {"Rugby", "rugby"}};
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
