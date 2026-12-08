package top.izuna.lyricx;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Binder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import androidx.core.app.ServiceCompat;

import java.lang.ref.WeakReference;

/**
 * Foreground media playback service with native Android MediaSession & Notification.MediaStyle
 * providing lockscreen transport controls, Bluetooth/headset media keys, and OLED AOD sync.
 */
public class PlaybackService extends Service {
    public static final String CHANNEL_ID = "lyricx_playback_channel";
    public static final int NOTIFICATION_ID = 1104;
    public static final String ACTION_PREV = "top.izuna.lyricx.ACTION_PREV";
    public static final String ACTION_TOGGLE = "top.izuna.lyricx.ACTION_TOGGLE";
    public static final String ACTION_NEXT = "top.izuna.lyricx.ACTION_NEXT";
    public static final String ACTION_STOP = "top.izuna.lyricx.ACTION_STOP";

    public interface Listener {
        void onTrackEnded();
        void onPlaybackStateChanged(boolean playing);
        void onSkipToNext();
        void onSkipToPrevious();
        void onSeekRequested(long positionMs);
    }

    public class LocalBinder extends Binder {
        PlaybackService getService() {
            return PlaybackService.this;
        }
    }

    private final IBinder binder = new LocalBinder();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private MediaPlayer mediaPlayer;
    private MediaSession mediaSession;
    private Bitmap brandArtwork;
    private PowerManager.WakeLock wakeLock;

    private String currentTitle = "LYRICX";
    private String currentArtist = "";
    private String currentAlbum = "LYRICX Studio";
    private long externalDurationMs = 0L;
    private long externalPositionMs = 0L;
    private boolean externalPlaying = false;
    private boolean foregroundActive = false;
    private WeakReference<Listener> listenerRef = new WeakReference<>(null);

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        brandArtwork = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
        initMediaSession();
    }

    private void initMediaSession() {
        mediaSession = new MediaSession(this, "LYRICXMediaSession");
        mediaSession.setFlags(
                MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
        );
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                if (mediaPlayer != null) {
                    resume();
                } else {
                    externalPlaying = true;
                    syncSessionState();
                    updateOrStartNotification(true);
                    notifyPlaybackState(true);
                }
            }

            @Override
            public void onPause() {
                if (mediaPlayer != null) {
                    pause();
                } else {
                    externalPlaying = false;
                    syncSessionState();
                    updateOrStartNotification(false);
                    notifyPlaybackState(false);
                }
            }

            @Override
            public void onSkipToNext() {
                Listener listener = listenerRef.get();
                if (listener != null) listener.onSkipToNext();
            }

            @Override
            public void onSkipToPrevious() {
                Listener listener = listenerRef.get();
                if (listener != null) listener.onSkipToPrevious();
            }

            @Override
            public void onSeekTo(long pos) {
                if (mediaPlayer != null) {
                    seekTo((int) Math.max(0L, pos));
                } else {
                    externalPositionMs = Math.max(0L, pos);
                    syncSessionState();
                    Listener listener = listenerRef.get();
                    if (listener != null) listener.onSeekRequested(externalPositionMs);
                }
            }

            @Override
            public void onStop() {
                stopPlayback();
                stopSelf();
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stopPlayback();
            stopSelf();
            return START_NOT_STICKY;
        }

        // Enter foreground immediately so Android 12+ never triggers ForegroundServiceDidNotStartInTimeException.
        boolean currentlyPlaying = isEffectivePlaying();
        startForeground(NOTIFICATION_ID, buildNotification(currentlyPlaying));
        foregroundActive = true;

        if (ACTION_TOGGLE.equals(action)) {
            if (mediaPlayer != null) {
                if (isPlaying()) pause();
                else resume();
            } else {
                boolean next = !externalPlaying;
                externalPlaying = next;
                syncSessionState();
                updateOrStartNotification(next);
                notifyPlaybackState(next);
            }
        } else if (ACTION_NEXT.equals(action)) {
            Listener listener = listenerRef.get();
            if (listener != null) listener.onSkipToNext();
        } else if (ACTION_PREV.equals(action)) {
            Listener listener = listenerRef.get();
            if (listener != null) listener.onSkipToPrevious();
        }
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return binder;
    }

    public void setListener(Listener listener) {
        listenerRef = new WeakReference<>(listener);
    }

    public void syncExternalSession(String title, String artist, String album, long durationMs, long positionMs, boolean playing) {
        mainHandler.post(() -> {
            if (mediaPlayer != null) {
                releasePlayer();
                releaseWakeLock();
            }
            currentTitle = title == null || title.isEmpty() ? "LYRICX" : title;
            currentArtist = artist == null ? "" : artist;
            currentAlbum = album == null || album.isEmpty() ? "LYRICX Studio" : album;
            externalDurationMs = Math.max(0L, durationMs);
            externalPositionMs = Math.max(0L, positionMs);
            externalPlaying = playing;

            if (mediaSession != null) {
                mediaSession.setActive(true);
            }
            syncSessionMetadata(externalDurationMs);
            syncSessionState();
            updateOrStartNotification(playing);
        });
    }

    public void playUri(Uri uri, String title, String artist, String album) {
        mainHandler.post(() -> {
            currentTitle = title == null || title.isEmpty() ? "LYRICX" : title;
            currentArtist = artist == null ? "" : artist;
            currentAlbum = album == null || album.isEmpty() ? "Device Library" : album;
            externalDurationMs = 0L;
            externalPositionMs = 0L;
            externalPlaying = false;

            releasePlayer();
            ensureWakeLock();

            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build()
            );
            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                releasePlayer();
                releaseWakeLock();
                syncSessionState();
                notifyPlaybackState(false);
                updateOrStartNotification(false);
                return true;
            });
            try {
                mediaPlayer.setDataSource(getApplicationContext(), uri);
                mediaPlayer.setOnPreparedListener(mp -> {
                    mp.start();
                    if (mediaSession != null) mediaSession.setActive(true);
                    syncSessionMetadata(Math.max(0L, mp.getDuration()));
                    syncSessionState();
                    startForeground(NOTIFICATION_ID, buildNotification(true));
                    foregroundActive = true;
                    notifyPlaybackState(true);
                });
                mediaPlayer.setOnCompletionListener(mp -> {
                    releaseWakeLock();
                    syncSessionState();
                    updateOrStartNotification(false);
                    notifyPlaybackState(false);
                    Listener listener = listenerRef.get();
                    if (listener != null) listener.onTrackEnded();
                });
                mediaPlayer.prepareAsync();
            } catch (Exception ignored) {
                releasePlayer();
                releaseWakeLock();
                syncSessionState();
                notifyPlaybackState(false);
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
                foregroundActive = false;
            }
        });
    }

    public void pause() {
        mainHandler.post(() -> {
            if (mediaPlayer != null && mediaPlayer.isPlaying()) {
                mediaPlayer.pause();
                releaseWakeLock();
                syncSessionState();
                updateOrStartNotification(false);
                notifyPlaybackState(false);
            } else if (mediaPlayer == null) {
                externalPlaying = false;
                syncSessionState();
                updateOrStartNotification(false);
            }
        });
    }

    public void resume() {
        mainHandler.post(() -> {
            if (mediaPlayer != null && !mediaPlayer.isPlaying()) {
                ensureWakeLock();
                mediaPlayer.start();
                syncSessionState();
                updateOrStartNotification(true);
                notifyPlaybackState(true);
            } else if (mediaPlayer == null) {
                externalPlaying = true;
                syncSessionState();
                updateOrStartNotification(true);
            }
        });
    }

    public void seekTo(int positionMs) {
        mainHandler.post(() -> {
            if (mediaPlayer != null) {
                try {
                    mediaPlayer.seekTo(Math.max(0, positionMs));
                    syncSessionState();
                } catch (Exception ignored) {
                }
            } else {
                externalPositionMs = Math.max(0, positionMs);
                syncSessionState();
            }
        });
    }

    public void stopPlayback() {
        mainHandler.post(() -> {
            releasePlayer();
            releaseWakeLock();
            externalPlaying = false;
            syncSessionState();
            notifyPlaybackState(false);
            if (foregroundActive) {
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
                foregroundActive = false;
            }
        });
    }

    public boolean isPlaying() {
        try {
            return mediaPlayer != null && mediaPlayer.isPlaying();
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isEffectivePlaying() {
        return mediaPlayer != null ? isPlaying() : externalPlaying;
    }

    public int getCurrentPositionMs() {
        if (mediaPlayer == null) return (int) externalPositionMs;
        try {
            return mediaPlayer.getCurrentPosition();
        } catch (Exception ignored) {
            return 0;
        }
    }

    public int getDurationMs() {
        if (mediaPlayer == null) return (int) externalDurationMs;
        try {
            return mediaPlayer.getDuration();
        } catch (Exception ignored) {
            return 0;
        }
    }

    private void syncSessionMetadata(long durationMs) {
        if (mediaSession == null) return;
        MediaMetadata.Builder builder = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist.isEmpty() ? "LYRICX" : currentArtist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, currentAlbum)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, Math.max(0L, durationMs));
        if (brandArtwork != null) {
            builder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, brandArtwork);
            builder.putBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON, brandArtwork);
        }
        mediaSession.setMetadata(builder.build());
    }

    private void syncSessionState() {
        if (mediaSession == null) return;
        boolean playing = isEffectivePlaying();
        long pos = Math.max(0L, getCurrentPositionMs());
        int stateCode = (mediaPlayer == null && externalDurationMs == 0L && !playing)
                ? PlaybackState.STATE_PAUSED
                : (playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED);
        long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SEEK_TO
                | PlaybackState.ACTION_STOP;
        PlaybackState state = new PlaybackState.Builder()
                .setActions(actions)
                .setState(stateCode, pos, playing ? 1.0f : 0.0f)
                .build();
        mediaSession.setPlaybackState(state);
    }

    private void notifyPlaybackState(boolean playing) {
        Listener listener = listenerRef.get();
        if (listener != null) {
            listener.onPlaybackStateChanged(playing);
        }
    }

    private void ensureWakeLock() {
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LYRICX:PlaybackWakeLock");
            }
        }
        if (wakeLock != null && !wakeLock.isHeld()) {
            wakeLock.acquire(60 * 60 * 1000L);
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
    }

    private void releasePlayer() {
        if (mediaPlayer != null) {
            try {
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "LYRICX Lockscreen & Playback",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Lockscreen media card, audio transport, and synced lyrics");
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void updateOrStartNotification(boolean playing) {
        Notification notification = buildNotification(playing);
        if (!foregroundActive) {
            startForeground(NOTIFICATION_ID, notification);
            foregroundActive = true;
            return;
        }
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(NOTIFICATION_ID, notification);
        }
    }

    private Notification buildNotification(boolean playing) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentIntent = PendingIntent.getActivity(this, 0, openIntent, flags);

        PendingIntent prevPending = PendingIntent.getService(
                this, 1, new Intent(this, PlaybackService.class).setAction(ACTION_PREV), flags
        );
        PendingIntent togglePending = PendingIntent.getService(
                this, 2, new Intent(this, PlaybackService.class).setAction(ACTION_TOGGLE), flags
        );
        PendingIntent nextPending = PendingIntent.getService(
                this, 3, new Intent(this, PlaybackService.class).setAction(ACTION_NEXT), flags
        );
        PendingIntent stopPending = PendingIntent.getService(
                this, 4, new Intent(this, PlaybackService.class).setAction(ACTION_STOP), flags
        );

        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder = new Notification.Builder(this, CHANNEL_ID);
        } else {
            @SuppressWarnings("deprecation")
            Notification.Builder legacy = new Notification.Builder(this);
            builder = legacy;
        }

        Notification.Action prevAction = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_media_previous),
                "Previous",
                prevPending
        ).build();
        Notification.Action toggleAction = new Notification.Action.Builder(
                Icon.createWithResource(
                        this,
                        playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play
                ),
                playing ? "Pause" : "Play",
                togglePending
        ).build();
        Notification.Action nextAction = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_media_next),
                "Next",
                nextPending
        ).build();
        Notification.Action stopAction = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel),
                "Stop",
                stopPending
        ).build();

        builder
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist.isEmpty() ? currentAlbum : currentArtist + " · " + currentAlbum)
                .setContentIntent(contentIntent)
                .setOngoing(playing)
                .setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .addAction(prevAction)
                .addAction(toggleAction)
                .addAction(nextAction)
                .addAction(stopAction);

        if (brandArtwork != null) {
            builder.setLargeIcon(brandArtwork);
        }
        if (mediaSession != null) {
            builder.setStyle(
                    new Notification.MediaStyle()
                            .setMediaSession(mediaSession.getSessionToken())
                            .setShowActionsInCompactView(0, 1, 2)
            );
        }
        return builder.build();
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        mainHandler.removeCallbacksAndMessages(null);
        releasePlayer();
        releaseWakeLock();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
    }
}
