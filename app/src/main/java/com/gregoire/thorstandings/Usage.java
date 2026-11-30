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
        new Thread(() -> {
            String today = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new java.util.Date());
            if (today.equals(lastDay)) return;   // already counted today
            boolean ok = hit("thorsport_opens_" + today) & hit("thorsport_v_" + version.replace('.', '_'));
            if (ok) onDone.accept(today);
        }).start();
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
