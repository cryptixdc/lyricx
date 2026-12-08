package top.izuna.lyricx;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.BatteryManager;
import android.os.Build;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Hardware OLED Always-On Display controller for LYRICX Android:
 * lockscreen wake/show flags, safe brightness floor, proximity pocket blackout,
 * battery state updates, back-button AOD guard, and Android Screen Saver bridge.
 */
@CapacitorPlugin(name = "AlwaysOnDisplay")
public class AlwaysOnDisplayPlugin extends Plugin implements SensorEventListener {
    private boolean aodActive = false;
    private float savedBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
    private int savedSystemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE;
    private boolean hasSavedUiFlags = false;
    private boolean pocketShieldEnabled = true;

    private SensorManager sensorManager;
    private Sensor proximitySensor;
    private BroadcastReceiver batteryReceiver;
    private OnBackPressedCallback aodBackCallback;

    @Override
    public void load() {
        super.load();
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            proximitySensor = sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY);
        }
        registerBatteryReceiver();
        attachBackDispatcher();
    }

    private void attachBackDispatcher() {
        Activity activity = getActivity();
        if (!(activity instanceof ComponentActivity) || aodBackCallback != null) return;
        aodBackCallback = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                if (aodActive) {
                    notifyListeners("backPressed", new JSObject(), true);
                }
            }
        };
        activity.runOnUiThread(() -> ((ComponentActivity) activity)
                .getOnBackPressedDispatcher()
                .addCallback(aodBackCallback));
    }

    private void registerBatteryReceiver() {
        if (batteryReceiver != null) return;
        batteryReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                notifyListeners("batteryChange", extractBatteryState(intent), true);
            }
        };
        IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
        ContextCompat.registerReceiver(getContext(), batteryReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private JSObject extractBatteryState(Intent intent) {
        int level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
        int status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
        int pct = (level >= 0 && scale > 0) ? Math.round((level * 100f) / scale) : 85;
        boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING
                || status == BatteryManager.BATTERY_STATUS_FULL;
        JSObject obj = new JSObject();
        obj.put("levelPct", pct);
        obj.put("charging", charging);
        return obj;
    }

    @PluginMethod
    public void getBatteryState(PluginCall call) {
        Intent sticky = ContextCompat.registerReceiver(
                getContext(),
                null,
                new IntentFilter(Intent.ACTION_BATTERY_CHANGED),
                ContextCompat.RECEIVER_NOT_EXPORTED
        );
        if (sticky == null) {
            JSObject fallback = new JSObject();
            fallback.put("levelPct", 85);
            fallback.put("charging", false);
            call.resolve(fallback);
            return;
        }
        call.resolve(extractBatteryState(sticky));
    }

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        JSObject caps = new JSObject();
        caps.put("available", true);
        caps.put("canKeepScreenOn", true);
        caps.put("hasProximitySensor", proximitySensor != null);
        caps.put("supportsDreamSettings", true);
        call.resolve(caps);
    }

    @PluginMethod
    public void enterAod(PluginCall call) {
        Double rawBrightness = call.getDouble("brightness", 0.14);
        final float targetBrightness = clampFloat(
                rawBrightness != null ? rawBrightness.floatValue() : 0.14f,
                0.01f,
                0.45f
        );
        final boolean showOverLockscreen = Boolean.TRUE.equals(call.getBoolean("showOverLockscreen", true));
        pocketShieldEnabled = Boolean.TRUE.equals(call.getBoolean("pocketShield", true));

        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("activity unavailable");
            return;
        }
        attachBackDispatcher();

        activity.runOnUiThread(() -> {
            Window window = activity.getWindow();
            if (window != null) {
                WindowManager.LayoutParams lp = window.getAttributes();
                if (!aodActive) {
                    savedBrightness = lp.screenBrightness;
                }
                lp.screenBrightness = targetBrightness;
                window.setAttributes(lp);
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                    activity.setShowWhenLocked(showOverLockscreen);
                    activity.setTurnScreenOn(showOverLockscreen);
                } else if (showOverLockscreen) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
                }

                View decor = window.getDecorView();
                if (!aodActive) {
                    savedSystemUiVisibility = decor.getSystemUiVisibility();
                    hasSavedUiFlags = true;
                }
                decor.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                | View.SYSTEM_UI_FLAG_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                );
            }
            aodActive = true;
            if (aodBackCallback != null) {
                aodBackCallback.setEnabled(true);
            }
            if (pocketShieldEnabled && sensorManager != null && proximitySensor != null) {
                sensorManager.registerListener(this, proximitySensor, SensorManager.SENSOR_DELAY_NORMAL);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setBrightness(PluginCall call) {
        Double rawBrightness = call.getDouble("brightness", 0.14);
        final float targetBrightness = clampFloat(
                rawBrightness != null ? rawBrightness.floatValue() : 0.14f,
                0.01f,
                0.45f
        );
        final Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            Window window = activity.getWindow();
            if (window != null && aodActive) {
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.screenBrightness = targetBrightness;
                window.setAttributes(lp);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setLockscreenMode(PluginCall call) {
        final boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        final Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            Window window = activity.getWindow();
            if (window != null) {
                if (enabled) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else if (!aodActive) {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                    activity.setShowWhenLocked(enabled || aodActive);
                    activity.setTurnScreenOn(enabled || aodActive);
                } else {
                    if (enabled || aodActive) {
                        window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
                    } else {
                        window.clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
                    }
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void exitAod(PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null) {
            if (sensorManager != null) {
                sensorManager.unregisterListener(this);
            }
            aodActive = false;
            if (aodBackCallback != null) aodBackCallback.setEnabled(false);
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            if (sensorManager != null) {
                sensorManager.unregisterListener(this);
            }
            Window window = activity.getWindow();
            if (window != null) {
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.screenBrightness = savedBrightness;
                window.setAttributes(lp);
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                    activity.setShowWhenLocked(false);
                    activity.setTurnScreenOn(false);
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
                }

                if (hasSavedUiFlags) {
                    window.getDecorView().setSystemUiVisibility(savedSystemUiVisibility);
                    hasSavedUiFlags = false;
                }
            }
            aodActive = false;
            if (aodBackCallback != null) {
                aodBackCallback.setEnabled(false);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void openDreamSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_DREAM_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception ignored) {
            try {
                Intent fallback = new Intent(Settings.ACTION_DISPLAY_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(fallback);
                call.resolve();
            } catch (Exception err) {
                call.reject("could not open screen saver settings: " + err.getMessage());
            }
        }
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (!aodActive || event == null || event.sensor == null
                || event.sensor.getType() != Sensor.TYPE_PROXIMITY
                || event.values == null || event.values.length == 0
                || proximitySensor == null) {
            return;
        }
        float distance = event.values[0];
        boolean near = distance < proximitySensor.getMaximumRange() && distance < 5.0f;
        JSObject payload = new JSObject();
        payload.put("near", near);
        notifyListeners("proximityChange", payload, true);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Unused
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        if (sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
        if (aodBackCallback != null) {
            aodBackCallback.remove();
            aodBackCallback = null;
        }
        if (batteryReceiver != null) {
            try {
                getContext().unregisterReceiver(batteryReceiver);
            } catch (Exception ignored) {
            }
            batteryReceiver = null;
        }
    }

    private static float clampFloat(float value, float min, float max) {
        return Math.max(min, Math.min(max, value));
    }
}
