package top.izuna.lyricx;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Handler;
import android.os.Looper;
import android.service.dreams.DreamService;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Android System Screen Saver (DreamService) rendering a burn-in-safe pure black OLED AOD clock
 * alongside active playing track metadata when the phone is docked or charging.
 */
public class LyricDreamService extends DreamService {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private LinearLayout container;
    private TextView clockView;
    private TextView trackView;
    private TextView artistView;
    private int orbitStep = 0;

    private final Runnable tickRunnable = new Runnable() {
        @Override
        public void run() {
            updateClockAndTrack();
            shiftOrbit();
            handler.postDelayed(this, 30_000L);
        }
    };

    @Override
    public void onAttachedToWindow() {
        super.onAttachedToWindow();
        setInteractive(false);
        setFullscreen(true);
        setScreenBright(false);

        LinearLayout root = new LinearLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.setGravity(Gravity.CENTER);
        root.setOrientation(LinearLayout.VERTICAL);

        container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setGravity(Gravity.CENTER_HORIZONTAL);
        container.setPadding(48, 48, 48, 48);

        clockView = new TextView(this);
        clockView.setTextColor(Color.parseColor("#4DFF91"));
        clockView.setTextSize(54f);
        clockView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);

        trackView = new TextView(this);
        trackView.setTextColor(Color.parseColor("#ECFEFF"));
        trackView.setTextSize(17f);
        trackView.setGravity(Gravity.CENTER);
        trackView.setPadding(0, 28, 0, 8);

        artistView = new TextView(this);
        artistView.setTextColor(Color.parseColor("#7A92A8"));
        artistView.setTextSize(12f);
        artistView.setGravity(Gravity.CENTER);

        container.addView(clockView);
        container.addView(trackView);
        container.addView(artistView);
        root.addView(container);

        setContentView(root);
    }

    @Override
    public void onDreamingStarted() {
        super.onDreamingStarted();
        handler.post(tickRunnable);
    }

    @Override
    public void onDreamingStopped() {
        super.onDreamingStopped();
        handler.removeCallbacks(tickRunnable);
    }

    private void updateClockAndTrack() {
        if (clockView == null) return;
        String now = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
        clockView.setText(now);

        SharedPreferences prefs = getSharedPreferences("lyricx_visualizer", Context.MODE_PRIVATE);
        String raw = prefs.getString("last_track", "");
        String title = "LYRICX AMBIENT";
        String artist = "OLED STANDBY · TOUCH TO WAKE";
        if (!raw.isEmpty()) {
            try {
                JSONObject json = new JSONObject(raw);
                String t = json.optString("title", "").trim();
                String a = json.optString("artist", "").trim();
                if (!t.isEmpty()) {
                    title = t;
                    artist = a.isEmpty() ? "Playing in background" : a;
                }
            } catch (Exception ignored) {
            }
        }
        trackView.setText(title);
        artistView.setText(artist);
    }

    private void shiftOrbit() {
        if (container == null) return;
        orbitStep = (orbitStep + 1) % 32;
        double angle = (orbitStep / 16.0) * Math.PI * 2.0;
        float dx = Math.round(Math.sin(angle) * 14.0);
        float dy = Math.round(Math.sin(angle * 2.0) * 12.0);
        container.setTranslationX(dx);
        container.setTranslationY(dy);
    }
}
