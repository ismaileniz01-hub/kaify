package org.kaifyai.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import org.kaifyai.app.health.HealthSyncPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SpeakPlugin.class);
        registerPlugin(HealthSyncPlugin.class);
        registerPlugin(AppIconPlugin.class);
        super.onCreate(savedInstanceState);
        createNotificationChannel();
        tuneWebView();
    }

    @Override
    public void onResume() {
        super.onResume();
        tuneWebView();
    }

    private void tuneWebView() {
        if (getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.setBackgroundColor(Color.parseColor("#0a0a0a"));
        webView.getSettings().setOffscreenPreRaster(true);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                "kaify_default",
                "Kaify Ai",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Streak reminders and coach updates");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}
