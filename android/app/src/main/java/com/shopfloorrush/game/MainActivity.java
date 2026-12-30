package com.shopfloorrush.game;

import android.os.Bundle;
import android.os.SystemClock;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        // The logo stays up until the game has loaded, instead of a blank screen, but never longer than four seconds.
        long start = SystemClock.uptimeMillis();
        splash.setKeepOnScreenCondition(() -> getBridge().getWebView().getProgress() < 100 && SystemClock.uptimeMillis() - start < 4000);
        EdgeToEdge.enable(this);
        // The screens are fitted to the default text size, so the phone's font setting must not stretch them.
        getBridge().getWebView().getSettings().setTextZoom(100);
    }
}
