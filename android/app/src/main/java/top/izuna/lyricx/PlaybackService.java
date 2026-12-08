package top.izuna.lyricx;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Binder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.annotation.OptIn;
import androidx.core.app.ServiceCompat;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.audio.AudioSink;
import androidx.media3.exoplayer.audio.DefaultAudioSink;
import androidx.media3.exoplayer.audio.TeeAudioProcessor;

import java.lang.ref.WeakReference;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Foreground Media3 ExoPlayer playback service with native Android MediaSession,
 * Notification.MediaStyle lockscreen controls, offline asset playback, and PCM spectrum capture.
 */
@OptIn(markerClass = UnstableApi.class)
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
        void onSpectrum(double power, double bass, double mid, double treble, double[] bins);
    }

    public class LocalBinder extends Binder {
        PlaybackService getService() {
            return PlaybackService.this;
        }
    }

    private final IBinder binder = new LocalBinder();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicLong lastSpectrumAtMs = new AtomicLong(0L);
    private ExoPlayer exoPlayer;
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
    private boolean metadataSyncedForTrack = false;
    private WeakReference<Listener> listenerRef = new WeakReference<>(null);

    private volatile int pcmEncoding = C.ENCODING_PCM_16BIT;
    private volatile int pcmChannels = 2;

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
                if (exoPlayer != null) {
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
                if (exoPlayer != null) {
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
                if (exoPlayer != null) {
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

    private ExoPlayer createExoPlayer() {
        TeeAudioProcessor.AudioBufferSink pcmSink = new TeeAudioProcessor.AudioBufferSink() {
            @Override
            public void flush(int sampleRateHz, int channelCount, @C.PcmEncoding int encoding) {
                pcmChannels = Math.max(1, channelCount);
                pcmEncoding = encoding;
            }

            @Override
            public void handleBuffer(@NonNull ByteBuffer buffer) {
                long now = System.currentTimeMillis();
                long prev = lastSpectrumAtMs.get();
                if (now - prev < 33L || !lastSpectrumAtMs.compareAndSet(prev, now)) {
                    return;
                }
                if (pcmEncoding != C.ENCODING_PCM_16BIT
                        && pcmEncoding != C.ENCODING_PCM_24BIT
                        && pcmEncoding != C.ENCODING_PCM_32BIT
                        && pcmEncoding != C.ENCODING_PCM_FLOAT) {
                    return;
                }
                ByteBuffer view = buffer.asReadOnlyBuffer().order(ByteOrder.LITTLE_ENDIAN);
                int bytes = view.remaining();
                int bytesPerSample = pcmEncoding == C.ENCODING_PCM_16BIT ? 2
                        : pcmEncoding == C.ENCODING_PCM_24BIT ? 3 : 4;
                int frameBytes = bytesPerSample * Math.max(1, pcmChannels);
                int frameCount = bytes / frameBytes;
                if (frameCount < 16) return;

                int samplePoints = 64;
                int step = Math.max(1, frameCount / samplePoints);
                double[] mono = new double[samplePoints];
                double sumSq = 0.0;
                double lowAccum = 0.0;
                double midAccum = 0.0;
                double highAccum = 0.0;
                double lpPrev = 0.0;
                double prevSample = 0.0;

                int basePos = view.position();
                for (int i = 0; i < samplePoints; i++) {
                    int byteIdx = basePos + Math.min(frameCount - 1, i * step) * frameBytes;
                    double sample = readPcmSample(view, byteIdx, pcmEncoding);
                    mono[i] = sample;
                    sumSq += sample * sample;

                    lpPrev = lpPrev * 0.86 + sample * 0.14;
                    double high = sample - prevSample;
                    double mid = sample - lpPrev - high * 0.45;
                    prevSample = sample;

                    lowAccum += Math.abs(lpPrev);
                    midAccum += Math.abs(mid);
                    highAccum += Math.abs(high);
                }

                double rms = Math.sqrt(sumSq / samplePoints);
                double bass = Math.min(1.0, (lowAccum / samplePoints) * 3.8);
                double midBand = Math.min(1.0, (midAccum / samplePoints) * 3.2);
                double treble = Math.min(1.0, (highAccum / samplePoints) * 3.0);
                double power = Math.min(1.0, rms * 2.6);

                double[] bins = new double[32];
                for (int b = 0; b < 32; b++) {
                    double bandBase = b < 8 ? bass : (b < 20 ? midBand : treble);
                    double s0 = Math.abs(mono[b * 2]);
                    double s1 = Math.abs(mono[b * 2 + 1]);
                    bins[b] = Math.min(1.0, Math.max(bandBase * 0.72, (s0 + s1) * 1.1));
                }

                mainHandler.post(() -> {
                    Listener listener = listenerRef.get();
                    if (listener != null) {
                        listener.onSpectrum(power, bass, midBand, treble, bins);
                    }
                });
            }
        };

        DefaultRenderersFactory renderersFactory = new DefaultRenderersFactory(this) {
            @Nullable
            @Override
            protected AudioSink buildAudioSink(
                    @NonNull Context context,
                    boolean enableFloatOutput,
                    boolean enableAudioTrackPlaybackParams
            ) {
                return new DefaultAudioSink.Builder(context)
                        .setAudioProcessors(new AudioProcessor[]{ new TeeAudioProcessor(pcmSink) })
                        .build();
            }
        };

        ExoPlayer player = new ExoPlayer.Builder(this, renderersFactory).build();
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                .build();
        player.setAudioAttributes(attrs, true);
        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_READY && !metadataSyncedForTrack) {
                    metadataSyncedForTrack = true;
                    long durationMs = Math.max(0L, player.getDuration() == C.TIME_UNSET ? 0L : player.getDuration());
                    if (mediaSession != null) mediaSession.setActive(true);
                    syncSessionMetadata(durationMs);
                    syncSessionState();
                    startForeground(NOTIFICATION_ID, buildNotification(player.isPlaying()));
                    foregroundActive = true;
                } else if (state == Player.STATE_ENDED) {
                    releaseWakeLock();
                    syncSessionState();
                    updateOrStartNotification(false);
                    notifyPlaybackState(false);
                    Listener listener = listenerRef.get();
                    if (listener != null) listener.onTrackEnded();
                }
            }

            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                if (isPlaying) {
                    ensureWakeLock();
                } else {
                    releaseWakeLock();
                }
                syncSessionState();
                updateOrStartNotification(isPlaying);
                notifyPlaybackState(isPlaying);
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                releasePlayer();
                releaseWakeLock();
                syncSessionState();
                notifyPlaybackState(false);
                updateOrStartNotification(false);
            }
        });
        return player;
    }

    private static double readPcmSample(ByteBuffer view, int byteIdx, int encoding) {
        if (encoding == C.ENCODING_PCM_16BIT) {
            return view.getShort(byteIdx) / 32768.0;
        }
        if (encoding == C.ENCODING_PCM_24BIT) {
            int raw = (view.get(byteIdx) & 0xFF)
                    | ((view.get(byteIdx + 1) & 0xFF) << 8)
                    | (view.get(byteIdx + 2) << 16);
            return raw / 8388608.0;
        }
        if (encoding == C.ENCODING_PCM_FLOAT) {
            return Math.max(-1.0, Math.min(1.0, view.getFloat(byteIdx)));
        }
        if (encoding == C.ENCODING_PCM_32BIT) {
            return view.getInt(byteIdx) / 2147483648.0;
        }
        return 0.0;
    }

    private static Uri normalizePlayableUri(Uri input) {
        String raw = input != null ? input.toString() : "";
        if (raw.startsWith("./offline-pack/")) {
            return Uri.parse("asset:///public/" + raw.substring(2));
        }
        if (raw.startsWith("/offline-pack/")) {
            return Uri.parse("asset:///public" + raw);
        }
        if (raw.startsWith("offline-pack/")) {
            return Uri.parse("asset:///public/" + raw);
        }
        return input;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        // Enter foreground immediately so startForegroundService callers never hit Android 12+ FGS timeout.
        boolean currentlyPlaying = !ACTION_STOP.equals(action) && isEffectivePlaying();
        startForeground(NOTIFICATION_ID, buildNotification(currentlyPlaying));
        foregroundActive = true;

        if (ACTION_STOP.equals(action)) {
            stopPlaybackInternal();
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_TOGGLE.equals(action)) {
            if (exoPlayer != null) {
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
            if (exoPlayer != null) {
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
            metadataSyncedForTrack = false;

            if (exoPlayer == null) {
                exoPlayer = createExoPlayer();
            }
            ensureWakeLock();
            Uri normalized = normalizePlayableUri(uri);
            exoPlayer.setMediaItem(MediaItem.fromUri(normalized));
            exoPlayer.prepare();
            exoPlayer.play();
            syncSessionMetadata(0L);
            syncSessionState();
            startForeground(NOTIFICATION_ID, buildNotification(true));
            foregroundActive = true;
        });
    }

    public void pause() {
        mainHandler.post(() -> {
            if (exoPlayer != null) {
                exoPlayer.pause();
            } else {
                externalPlaying = false;
                syncSessionState();
                updateOrStartNotification(false);
                notifyPlaybackState(false);
            }
        });
    }

    public void resume() {
        mainHandler.post(() -> {
            if (exoPlayer != null) {
                ensureWakeLock();
                exoPlayer.play();
            } else {
                externalPlaying = true;
                syncSessionState();
                updateOrStartNotification(true);
                notifyPlaybackState(true);
            }
        });
    }

    public void seekTo(int positionMs) {
        mainHandler.post(() -> {
            if (exoPlayer != null) {
                exoPlayer.seekTo(Math.max(0L, positionMs));
                syncSessionState();
            } else {
                externalPositionMs = Math.max(0, positionMs);
                syncSessionState();
            }
        });
    }

    private void stopPlaybackInternal() {
        releasePlayer();
        releaseWakeLock();
        externalPlaying = false;
        syncSessionState();
        notifyPlaybackState(false);
        if (foregroundActive) {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            foregroundActive = false;
        }
    }

    public void stopPlayback() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            stopPlaybackInternal();
        } else {
            mainHandler.post(this::stopPlaybackInternal);
        }
    }

    public boolean isPlaying() {
        try {
            return exoPlayer != null && exoPlayer.isPlaying();
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isEffectivePlaying() {
        return exoPlayer != null ? isPlaying() : externalPlaying;
    }

    public int getCurrentPositionMs() {
        if (exoPlayer == null) return (int) externalPositionMs;
        try {
            return (int) Math.max(0L, exoPlayer.getCurrentPosition());
        } catch (Exception ignored) {
            return 0;
        }
    }

    public int getDurationMs() {
        if (exoPlayer == null) return (int) externalDurationMs;
        try {
            long dur = exoPlayer.getDuration();
            return dur == C.TIME_UNSET ? 0 : (int) Math.max(0L, dur);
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
        int stateCode = (exoPlayer == null && externalDurationMs == 0L && !playing)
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
        if (exoPlayer != null) {
            try {
                exoPlayer.stop();
                exoPlayer.release();
            } catch (Exception ignored) {
            }
            exoPlayer = null;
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
        stopPlaybackInternal();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
    }
}
