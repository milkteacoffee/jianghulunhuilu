package cn.dreamgamebuild.jianghu.xuanji;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import java.net.URI;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class GameActivity extends Activity {
    // A stable, intercepted origin keeps localStorage across signed upgrades.
    private static final String PAGE = "https://appassets.androidplatform.net/assets/index.html";
    private static final String POLICY = "default-src 'none'; script-src 'unsafe-inline'; "
            + "style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; "
            + "connect-src https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private final ServiceOrigin service = new ServiceOrigin();

    // Only the bundled, top-level game can run script. No remote documents or subframes.
    private static final class ServiceOrigin {
        private volatile String origin = "";

        @JavascriptInterface public boolean configure(String value) {
            origin = "";
            if ("".equals(value)) return true;
            if (value == null || value.length() > 320) return false;
            try {
                URI uri = URI.create(value);
                String host = uri.getHost();
                if (host == null || !"https".equals(uri.getScheme()) || uri.getUserInfo() != null
                        || uri.getPort() == 0 || uri.getPort() > 65535
                        || !value.equals("https://" + uri.getRawAuthority())
                        || host.equalsIgnoreCase("appassets.androidplatform.net")
                        || host.equalsIgnoreCase("localhost") || host.startsWith("127.")
                        || host.equals("[::1]")) return false;
                origin = value;
                return true;
            } catch (IllegalArgumentException invalid) {
                return false;
            }
        }

        boolean permits(WebResourceRequest request) {
            String server = origin;
            if (server.isEmpty() || request.isForMainFrame() || request.isRedirect()) return false;
            String url = request.getUrl().toString();
            if (!url.startsWith(server + "/api/")) return false;
            String path = url.substring(server.length());
            String method = request.getMethod();
            if (path.equals("/api/world") || path.equals("/api/captcha") || path.equals("/api/me")) {
                return method.equals("GET") || method.equals("OPTIONS");
            }
            return (path.equals("/api/register") || path.equals("/api/login")
                    || path.equals("/api/logout") || path.equals("/api/event"))
                    && (method.equals("POST") || method.equals("OPTIONS"));
        }
    }
    private static final String BACK = "(function(){var t=document.activeElement||document.body;"
            + "return !!t&&!t.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',"
            + "code:'Escape',bubbles:true,cancelable:true}));})()";
    private FrameLayout screen;
    private WebView game;
    private View custom;
    private WebChromeClient.CustomViewCallback fullscreen;
    private long backUntil;

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        screen = new FrameLayout(this);
        setContentView(screen);
        game = new WebView(this);
        game.setBackgroundColor(0xff070a10);
        game.setSaveEnabled(false);
        game.setHorizontalScrollBarEnabled(false);
        game.setVerticalScrollBarEnabled(false);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        // The request interceptor denies every origin until the player opts in.
        settings.setBlockNetworkLoads(false);
        game.addJavascriptInterface(service, "JHService");
        // The game waits for the first tap. Later scene changes and resume need no new tap.
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        game.setWebViewClient(new LocalPage());
        game.setWebChromeClient(new FullscreenClient());
        screen.addView(game);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        game.loadUrl(PAGE);
    }

    private final class LocalPage extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true; // Only the native loadUrl above may initiate navigation.
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest r) {
            if (r.isForMainFrame() && "GET".equals(r.getMethod()) && PAGE.equals(r.getUrl().toString())) {
                try {
                    return new WebResourceResponse("text/html", "UTF-8", 200, "OK",
                            Collections.singletonMap("Content-Security-Policy", POLICY),
                            getAssets().open("index.html"));
                } catch (IOException missing) {
                    // Never fall through to the network.
                }
            }
            if (service.permits(r)) return null;
            return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private final class FullscreenClient extends WebChromeClient {
        @Override public void onShowCustomView(View view, CustomViewCallback callback) {
            if (custom != null) {
                callback.onCustomViewHidden();
                return;
            }
            custom = view;
            fullscreen = callback;
            screen.addView(view, new FrameLayout.LayoutParams(-1, -1));
            immerse();
        }

        @Override public void onHideCustomView() { leaveFullscreen(); }
    }

    private void leaveFullscreen() {
        if (custom == null) return;
        screen.removeView(custom);
        custom = null;
        WebChromeClient.CustomViewCallback callback = fullscreen;
        fullscreen = null;
        callback.onCustomViewHidden();
    }

    @SuppressWarnings("deprecation")
    private void immerse() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immerse();
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { back(); }

    private void back() {
        // The game cancels Escape after handling a modal or navigation action.
        game.evaluateJavascript(BACK, handled -> {
            if (isDestroyed() || isFinishing() || !hasWindowFocus()) return;
            if ("true".equals(handled)) {
                backUntil = 0;
            } else if (custom != null) {
                leaveFullscreen();
            } else if (SystemClock.elapsedRealtime() < backUntil) {
                moveTaskToBack(true);
            } else {
                backUntil = SystemClock.elapsedRealtime() + 2000;
                Toast.makeText(this, "再按一次返回键将游戏移到后台", Toast.LENGTH_SHORT).show();
            }
        });
    }

    @Override protected void onPause() {
        backUntil = 0;
        game.onPause();
        super.onPause();
    }

    @Override protected void onStop() {
        super.onStop();
        // Only one WebView. Allow visibilitychange to run before suspending timers.
        game.pauseTimers();
    }

    @Override protected void onResume() {
        super.onResume();
        game.resumeTimers();
        game.onResume();
        immerse();
    }

    @Override protected void onDestroy() {
        leaveFullscreen();
        screen.removeView(game);
        game.destroy();
        super.onDestroy();
    }
}
