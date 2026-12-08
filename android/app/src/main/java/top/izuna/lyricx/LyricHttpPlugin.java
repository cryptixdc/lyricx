package top.izuna.lyricx;

import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Native HTTP & external launcher bridge for LYRICX Android. */
@CapacitorPlugin(name = "LyricHttp")
public class LyricHttpPlugin extends Plugin {

    private static final String MOBILE_UA =
        "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

    private void executeHttp(final String method, final PluginCall call) {
        final String url = call.getString("url");
        final String body = call.getString("body", "{}");
        if (url == null || url.isEmpty()) {
            call.reject("missing url");
            return;
        }

        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                URL parsed = new URL(url);
                String scheme = parsed.getProtocol();
                if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) {
                    call.reject("unsupported scheme");
                    return;
                }
                connection = (HttpURLConnection) parsed.openConnection();
                connection.setRequestMethod(method);
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(25000);
                connection.setInstanceFollowRedirects(true);
                connection.setRequestProperty("Accept", "application/json");
                connection.setRequestProperty("User-Agent", MOBILE_UA);

                String host = parsed.getHost();
                if (host != null && host.contains("youtube.com")) {
                    connection.setRequestProperty("Origin", "https://music.youtube.com");
                    connection.setRequestProperty("Referer", "https://music.youtube.com/");
                    connection.setRequestProperty("X-YouTube-Client-Name", "67");
                }

                if ("POST".equals(method)) {
                    connection.setDoOutput(true);
                    connection.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                    try (OutputStream out = connection.getOutputStream()) {
                        out.write(body.getBytes(StandardCharsets.UTF_8));
                    }
                }

                int status = connection.getResponseCode();
                InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream()
                    : connection.getErrorStream();
                StringBuilder text = new StringBuilder();
                if (stream != null) {
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = reader.readLine()) != null) {
                            text.append(line);
                        }
                    }
                }

                JSObject result = new JSObject();
                result.put("status", status);
                result.put("body", text.toString());
                call.resolve(result);
            } catch (Exception error) {
                call.reject("request failed: " + error.getMessage());
            } finally {
                if (connection != null) connection.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void post(final PluginCall call) {
        executeHttp("POST", call);
    }

    @PluginMethod
    public void get(final PluginCall call) {
        executeHttp("GET", call);
    }

    @PluginMethod
    public void openExternal(final PluginCall call) {
        final String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("missing url");
            return;
        }
        try {
            Uri parsedUri = Uri.parse(url);
            String scheme = parsedUri.getScheme();
            if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) {
                call.reject("unsupported external url scheme");
                return;
            }
            Intent intent = new Intent(Intent.ACTION_VIEW, parsedUri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("could not open url: " + error.getMessage());
        }
    }
}
