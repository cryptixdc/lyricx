package top.izuna.lyricx;

import android.os.Bundle;
import android.webkit.WebSettings;

import com.getcapacitor.BridgeActivity;

/** Unified Android entry point registering HTTP, local MediaStore, companion sync, and OLED AOD plugins. */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LyricHttpPlugin.class);
        registerPlugin(MediaLibraryPlugin.class);
        registerPlugin(AlwaysOnDisplayPlugin.class);
        registerPlugin(VisualizerBridgePlugin.class);
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings settings = this.bridge.getWebView().getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
        }
    }
}
