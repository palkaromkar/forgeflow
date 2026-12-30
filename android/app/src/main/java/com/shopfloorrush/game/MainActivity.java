package com.shopfloorrush.game;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // The screens are fitted to the default text size, so the phone's font setting must not stretch them.
        getBridge().getWebView().getSettings().setTextZoom(100);
    }
}
