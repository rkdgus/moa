package com.moa.ledger;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(MoaBridgePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // 뒤로가기: 열린 시트 닫기 → 페이지 뒤로 → 첫 화면이면 앱을 닫지 않고 뒤로 보냄
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge() == null ? null : getBridge().getWebView();
                if (web == null) {
                    moveTaskToBack(true);
                    return;
                }
                web.evaluateJavascript(BackNav.ASK_WEB, result -> {
                    switch (BackNav.decide(result, web.canGoBack())) {
                        case GO_BACK:
                            web.goBack();
                            break;
                        case LEAVE_APP:
                            moveTaskToBack(true);
                            break;
                        default:
                            break;
                    }
                });
            }
        });
    }
}
