package kr.ikahive.collab;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.net.http.SslError;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;

public final class MainActivity extends Activity {
    private static final String HOST = "ikahive-time-for-us.softbrush512.chatgpt.site";
    private static final String HOME = "https://" + HOST + "/";
    private static final String LOCAL = "https://appassets.androidplatform.net/assets/archive/index.html";
    private static final int BG = Color.rgb(17, 19, 31);
    private WebView web;
    private boolean offline;
    private boolean loadingRemote;
    private android.window.OnBackInvokedCallback backCallback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web = new WebView(this);
        web.setBackgroundColor(BG);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        if (Build.VERSION.SDK_INT >= 35) {
            web.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        setContentView(web);
        if (Build.VERSION.SDK_INT >= 35) web.requestApplyInsets();
        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = this::handleBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSafeBrowsingEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        WebView.setWebContentsDebuggingEnabled(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                return route(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return route(Uri.parse(url));
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && isHome(request.getUrl())) openOffline();
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest request, WebResourceResponse error) {
                if (request.isForMainFrame() && isHome(request.getUrl())) openOffline();
            }
            @Override public void onReceivedSslError(WebView v, SslErrorHandler handler, SslError error) {
                // Always reject invalid TLS; never bypass a certificate warning.
                handler.cancel();
                if (loadingRemote && error.getUrl() != null && isHome(Uri.parse(error.getUrl()))) openOffline();
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (loadingRemote && !offline && isHome(Uri.parse(url))) {
                    offline = false;
                    loadingRemote = false;
                }
            }
        });
        if (state != null && web.restoreState(state) != null) {
            offline = isLocal(Uri.parse(web.getUrl() == null ? "" : web.getUrl()));
        } else {
            loadHome();
        }
    }

    private static boolean safeHttps(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                && uri.getUserInfo() == null;
    }
    private static boolean isHome(Uri uri) {
        return safeHttps(uri) && HOST.equalsIgnoreCase(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443);
    }
    private static boolean isLocal(Uri uri) {
        return safeHttps(uri) && "appassets.androidplatform.net".equalsIgnoreCase(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443)
                && uri.getPath() != null && uri.getPath().startsWith("/assets/archive/");
    }
    private boolean route(Uri uri) {
        if (isHome(uri)) {
            if (offline) { loadHome(); return true; }
            return false;
        }
        if (isLocal(uri)) return false;
        if (!safeHttps(uri)) return true;
        // Do not navigate the privileged app WebView to third-party sites.
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
        catch (ActivityNotFoundException ex) { Toast.makeText(this, R.string.external_unavailable, Toast.LENGTH_SHORT).show(); }
        return true;
    }
    private void loadHome() {
        loadingRemote = true;
        offline = false;
        web.loadUrl(HOME);
    }
    private void openOffline() {
        if (offline || web == null || isFinishing()) return;
        offline = true;
        loadingRemote = false;
        web.stopLoading();
        web.loadUrl(LOCAL);
        Toast.makeText(this, R.string.offline_message, Toast.LENGTH_SHORT).show();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        if (web != null) web.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override public void onBackPressed() { handleBack(); }

    private void handleBack() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(d){d.close();return true;}return false;})()", result -> {
            if ("true".equals(result) || web == null || isFinishing()) return;
            if (offline) { finish(); return; }
            if (web.canGoBack()) web.goBack(); else finish();
        });
    }
    @Override protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }
    @Override protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
            backCallback = null;
        }
        if (web != null) { web.stopLoading(); web.destroy(); web = null; }
        super.onDestroy();
    }
}
