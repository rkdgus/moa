package com.moa.ledger;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(MoaBridgePlugin.class);
        super.onCreate(savedInstanceState);
        // 앱 바탕은 늘 밝은 크림색: 폰이 다크 모드여도 상단(시간·배터리)·하단(버튼) 아이콘을 진한 색으로
        EdgeToEdge.enable(this,
                SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
                SystemBarStyle.light(Color.parseColor("#E6FAF6F0"), Color.parseColor("#E6FAF6F0")));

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
