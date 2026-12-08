package top.izuna.lyricx;

import android.Manifest;
import android.content.ComponentName;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.MediaStore;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.List;

/**
 * Local Hi-Fi library scanner (MediaStore.Audio), MediaSession lockscreen metadata sync,
 * and background foreground playback service bridge.
 */
@CapacitorPlugin(
        name = "MediaLibrary",
        permissions = {
                @Permission(
                        alias = "audio",
                        strings = { Manifest.permission.READ_MEDIA_AUDIO }
                ),
                @Permission(
                        alias = "legacyStorage",
                        strings = { Manifest.permission.READ_EXTERNAL_STORAGE }
                )
        }
)
public class MediaLibraryPlugin extends Plugin implements PlaybackService.Listener {
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final List<Runnable> pendingServiceActions = new ArrayList<>();
    private PlaybackService playbackService;
    private boolean bound = false;
    private boolean bindingInProgress = false;

    private final ServiceConnection connection = new ServiceConnection() {
        @Override
        public void onServiceConnected(ComponentName name, IBinder service) {
            mainHandler.post(() -> {
                PlaybackService.LocalBinder binder = (PlaybackService.LocalBinder) service;
                playbackService = binder.getService();
                playbackService.setListener(MediaLibraryPlugin.this);
                bound = true;
                bindingInProgress = false;
                List<Runnable> ready = new ArrayList<>(pendingServiceActions);
                pendingServiceActions.clear();
                for (Runnable action : ready) {
                    action.run();
                }
            });
        }

        @Override
        public void onServiceDisconnected(ComponentName name) {
            mainHandler.post(() -> {
                bound = false;
                bindingInProgress = false;
                playbackService = null;
            });
        }
    };

    private String requiredAlias() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ? "audio" : "legacyStorage";
    }

    private boolean isAudioPermGranted() {
        return getPermissionState(requiredAlias()) == PermissionState.GRANTED;
    }

    private void runWithService(boolean startForegroundIfNeeded, Runnable action) {
        mainHandler.post(() -> {
            if (bound && playbackService != null) {
                action.run();
                return;
            }
            pendingServiceActions.add(action);
            if (!bindingInProgress) {
                bindingInProgress = true;
                Context ctx = getContext();
                Intent intent = new Intent(ctx, PlaybackService.class);
                if (startForegroundIfNeeded) {
                    try {
                        ContextCompat.startForegroundService(ctx, intent);
                    } catch (RuntimeException ignored) {
                        // Android 12+ background FGS restrictions: fall back cleanly to bindService.
                    }
                }
                boolean didBind = ctx.bindService(intent, connection, Context.BIND_AUTO_CREATE);
                if (!didBind) {
                    bindingInProgress = false;
                    List<Runnable> queued = new ArrayList<>(pendingServiceActions);
                    pendingServiceActions.clear();
                    for (Runnable r : queued) {
                        r.run();
                    }
                }
            }
        });
    }

    @PluginMethod
    public void hasAudioPermission(PluginCall call) {
        call.resolve(new JSObject().put("granted", isAudioPermGranted()));
    }

    @PluginMethod
    public void requestAudioPermission(PluginCall call) {
        if (isAudioPermGranted()) {
            call.resolve(new JSObject().put("granted", true));
            return;
        }
        requestPermissionForAlias(requiredAlias(), call, "audioPermCallback");
    }

    @PermissionCallback
    private void audioPermCallback(PluginCall call) {
        call.resolve(new JSObject().put("granted", isAudioPermGranted()));
    }

    @PluginMethod
    public void getLocalTracks(PluginCall call) {
        if (!isAudioPermGranted()) {
            call.reject("audio storage permission required");
            return;
        }

        new Thread(() -> {
            JSArray tracks = new JSArray();
            String[] projection = new String[] {
                    MediaStore.Audio.Media._ID,
                    MediaStore.Audio.Media.TITLE,
                    MediaStore.Audio.Media.ARTIST,
                    MediaStore.Audio.Media.ALBUM,
                    MediaStore.Audio.Media.DURATION
            };
            String selection = MediaStore.Audio.Media.IS_MUSIC + " != 0";
            String sortOrder = MediaStore.Audio.Media.DATE_ADDED + " DESC";

            try (Cursor cursor = getContext().getContentResolver().query(
                    MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                    projection,
                    selection,
                    null,
                    sortOrder
            )) {
                if (cursor != null) {
                    int idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID);
                    int titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE);
                    int artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST);
                    int albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM);
                    int durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION);

                    int count = 0;
                    while (cursor.moveToNext() && count < 400) {
                        long id = cursor.getLong(idCol);
                        String title = cursor.getString(titleCol);
                        if (title == null || title.trim().isEmpty()) continue;

                        Uri trackUri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
                        JSObject item = new JSObject();
                        item.put("id", "local-" + id);
                        item.put("title", title.trim());
                        item.put("artist", cursor.getString(artistCol) == null ? "Unknown Artist" : cursor.getString(artistCol));
                        item.put("album", cursor.getString(albumCol) == null ? "Device Storage" : cursor.getString(albumCol));
                        item.put("durationSec", Math.max(0, cursor.getLong(durCol) / 1000.0));
                        item.put("uri", trackUri.toString());
                        tracks.put(item);
                        count += 1;
                    }
                }
            } catch (Exception error) {
                call.reject("failed to scan audio: " + error.getMessage());
                return;
            }

            call.resolve(new JSObject().put("tracks", tracks));
        }).start();
    }

    @PluginMethod
    public void playTrack(PluginCall call) {
        final String uriStr = call.getString("uri", "");
        final String title = call.getString("title", "LYRICX");
        final String artist = call.getString("artist", "");
        final String album = call.getString("album", "Device Library");
        if (uriStr.isEmpty()) {
            call.reject("missing track uri");
            return;
        }
        final Uri uri = Uri.parse(uriStr);
        runWithService(true, () -> {
            if (playbackService != null) {
                playbackService.playUri(uri, title, artist, album);
                call.resolve();
            } else {
                call.reject("playback service unavailable");
            }
        });
    }

    @PluginMethod
    public void syncSessionMetadata(PluginCall call) {
        final String title = call.getString("title", "LYRICX");
        final String artist = call.getString("artist", "");
        final String album = call.getString("album", "LYRICX Studio");
        final long durationMs = Math.round(call.getDouble("durationSec", 0.0) * 1000.0);
        final long positionMs = Math.round(call.getDouble("positionSec", 0.0) * 1000.0);
        final boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
        if (!bound && !playing) {
            call.resolve();
            return;
        }
        runWithService(playing, () -> {
            if (playbackService != null) {
                playbackService.syncExternalSession(title, artist, album, durationMs, positionMs, playing);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void pauseTrack(PluginCall call) {
        runWithService(false, () -> {
            if (playbackService != null) playbackService.pause();
            call.resolve();
        });
    }

    @PluginMethod
    public void resumeTrack(PluginCall call) {
        runWithService(true, () -> {
            if (playbackService != null) playbackService.resume();
            call.resolve();
        });
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        int pos = call.getInt("positionMs", 0);
        runWithService(false, () -> {
            if (playbackService != null) playbackService.seekTo(pos);
            call.resolve();
        });
    }

    @PluginMethod
    public void stopTrack(PluginCall call) {
        if (!bound && !bindingInProgress) {
            call.resolve();
            return;
        }
        runWithService(false, () -> {
            if (playbackService != null) playbackService.stopPlayback();
            call.resolve();
        });
    }

    @PluginMethod
    public void getPosition(PluginCall call) {
        mainHandler.post(() -> {
            JSObject out = new JSObject();
            out.put("playing", playbackService != null && playbackService.isPlaying());
            out.put("positionMs", playbackService == null ? 0 : playbackService.getCurrentPositionMs());
            out.put("durationMs", playbackService == null ? 0 : playbackService.getDurationMs());
            call.resolve(out);
        });
    }

    @Override
    public void onTrackEnded() {
        notifyListeners("trackEnded", new JSObject(), true);
    }

    @Override
    public void onPlaybackStateChanged(boolean playing) {
        notifyListeners("playbackState", new JSObject().put("playing", playing), true);
    }

    @Override
    public void onSkipToNext() {
        notifyListeners("skipNext", new JSObject(), true);
    }

    @Override
    public void onSkipToPrevious() {
        notifyListeners("skipPrev", new JSObject(), true);
    }

    @Override
    public void onSeekRequested(long positionMs) {
        notifyListeners("seekRequested", new JSObject().put("positionMs", positionMs), true);
    }

    @Override
    public void onSpectrum(double power, double bass, double mid, double treble, double[] bins) {
        JSObject payload = new JSObject();
        payload.put("power", power);
        payload.put("bass", bass);
        payload.put("mid", mid);
        payload.put("treble", treble);
        if (bins != null && bins.length > 0) {
            JSArray arr = new JSArray();
            for (double v : bins) {
                try {
                    arr.put(Double.isFinite(v) ? v : 0.0);
                } catch (org.json.JSONException ignored) {
                }
            }
            payload.put("bins", arr);
        }
        notifyListeners("spectrum", payload, true);
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        mainHandler.removeCallbacksAndMessages(null);
        pendingServiceActions.clear();
        if (playbackService != null) {
            playbackService.setListener(null);
        }
        if (bound || bindingInProgress) {
            try {
                getContext().unbindService(connection);
            } catch (Exception ignored) {
            }
            bound = false;
            bindingInProgress = false;
        }
        playbackService = null;
    }
}
