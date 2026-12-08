package top.izuna.lyricx;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import com.getcapacitor.JSObject;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Reads active external music app media sessions for unified Lyric Display and OLED AOD sync. */
public class VisualizerNotificationListener extends NotificationListenerService {
    private static final List<String> MAJOR_PLAYERS = Arrays.asList(
            "spotify",
            "youtube.music",
            "apple.android.music",
            "tidal",
            "poweramp",
            "musicolet",
            "foobar2000"
    );

    private MediaSessionManager sessionManager;
    private boolean sessionsListenerRegistered = false;
    private final Map<String, MediaController> observedControllers = new HashMap<>();
    private final Map<String, MediaController.Callback> controllerCallbacks = new HashMap<>();

    private final MediaSessionManager.OnActiveSessionsChangedListener sessionsChangedListener =
            controllers -> {
                syncControllerCallbacks(controllers);
                publish();
            };

    @Override
    public void onListenerConnected() {
        registerSessionObserver();
        publish();
    }

    @Override
    public void onListenerDisconnected() {
        unregisterSessionObserver();
    }

    @Override
    public void onDestroy() {
        unregisterSessionObserver();
        super.onDestroy();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification notification) {
        publish();
    }

    @Override
    public void onNotificationRemoved(StatusBarNotification notification) {
        publish();
    }

    private void registerSessionObserver() {
        sessionManager = (MediaSessionManager) getSystemService(Context.MEDIA_SESSION_SERVICE);
        if (sessionManager == null || sessionsListenerRegistered) return;
        ComponentName component = new ComponentName(this, VisualizerNotificationListener.class);
        try {
            sessionManager.addOnActiveSessionsChangedListener(sessionsChangedListener, component);
            sessionsListenerRegistered = true;
            syncControllerCallbacks(sessionManager.getActiveSessions(component));
        } catch (SecurityException ignored) {
            sessionsListenerRegistered = false;
        }
    }

    private void unregisterSessionObserver() {
        clearControllerCallbacks();
        if (sessionManager != null && sessionsListenerRegistered) {
            try {
                sessionManager.removeOnActiveSessionsChangedListener(sessionsChangedListener);
            } catch (Exception ignored) {
            }
            sessionsListenerRegistered = false;
        }
    }

    private void clearControllerCallbacks() {
        for (Map.Entry<String, MediaController> entry : observedControllers.entrySet()) {
            MediaController.Callback cb = controllerCallbacks.get(entry.getKey());
            if (cb != null) {
                try {
                    entry.getValue().unregisterCallback(cb);
                } catch (Exception ignored) {
                }
            }
        }
        observedControllers.clear();
        controllerCallbacks.clear();
    }

    private void syncControllerCallbacks(List<MediaController> controllers) {
        clearControllerCallbacks();
        if (controllers == null) return;
        for (MediaController controller : controllers) {
            String pkg = controller.getPackageName();
            if (pkg == null || pkg.startsWith("top.izuna.lyricx")) continue;
            if (observedControllers.containsKey(pkg)) continue;

            MediaController.Callback cb = new MediaController.Callback() {
                @Override
                public void onPlaybackStateChanged(PlaybackState state) {
                    publish();
                }

                @Override
                public void onMetadataChanged(MediaMetadata metadata) {
                    publish();
                }

                @Override
                public void onSessionDestroyed() {
                    publish();
                }
            };
            try {
                controller.registerCallback(cb);
                observedControllers.put(pkg, controller);
                controllerCallbacks.put(pkg, cb);
            } catch (Exception ignored) {
            }
        }
    }

    private void publish() {
        MediaSessionManager manager = (MediaSessionManager) getSystemService(Context.MEDIA_SESSION_SERVICE);
        if (manager == null) return;

        SharedPreferences prefs = getSharedPreferences("lyricx_visualizer", Context.MODE_PRIVATE);
        String scope = prefs.getString("sync_filter", "all");
        boolean majorOnly = "major".equalsIgnoreCase(scope);

        List<MediaController> controllers;
        try {
            controllers = manager.getActiveSessions(
                    new ComponentName(this, VisualizerNotificationListener.class));
        } catch (SecurityException ignored) {
            return;
        }

        MediaController chosen = null;
        for (MediaController controller : controllers) {
            String pkg = controller.getPackageName();
            if (pkg == null || pkg.startsWith("top.izuna.lyricx")) continue;

            if (majorOnly && !matchesMajorPlayer(pkg)) continue;

            PlaybackState state = controller.getPlaybackState();
            boolean isPlaying = state != null && state.getState() == PlaybackState.STATE_PLAYING;
            if (isPlaying) {
                chosen = controller;
                break;
            }
            if (chosen == null && controller.getMetadata() != null) {
                chosen = controller;
            }
        }

        JSObject track = new JSObject();
        if (chosen == null) {
            track.put("title", "");
            track.put("artist", "");
            track.put("album", "");
            track.put("durationMs", 0);
            track.put("progressMs", 0);
            track.put("playing", false);
            track.put("sourcePackage", "");
        } else {
            MediaMetadata metadata = chosen.getMetadata();
            PlaybackState state = chosen.getPlaybackState();
            track.put("title", textOf(metadata, MediaMetadata.METADATA_KEY_TITLE));
            track.put("artist", textOf(metadata, MediaMetadata.METADATA_KEY_ARTIST));
            track.put("album", textOf(metadata, MediaMetadata.METADATA_KEY_ALBUM));
            track.put("durationMs", metadata == null ? 0 : metadata.getLong(MediaMetadata.METADATA_KEY_DURATION));
            track.put("progressMs", state == null ? 0 : state.getPosition());
            track.put("playing", state != null && state.getState() == PlaybackState.STATE_PLAYING);
            track.put("sourcePackage", chosen.getPackageName() == null ? "" : chosen.getPackageName());
        }
        VisualizerBridgePlugin.publishTrack(this, track);
    }

    private static boolean matchesMajorPlayer(String packageName) {
        String lower = packageName.toLowerCase();
        for (String token : MAJOR_PLAYERS) {
            if (lower.contains(token)) return true;
        }
        return false;
    }

    private static String textOf(MediaMetadata metadata, String key) {
        if (metadata == null) return "";
        String value = metadata.getString(key);
        return value == null ? "" : value;
    }
}
