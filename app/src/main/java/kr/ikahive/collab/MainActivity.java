package kr.ikahive.collab;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.OrientationEventListener;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import androidx.core.splashscreen.SplashScreen;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final String HOST = "ikahive-timeforus.vercel.app";
    // The shell hides install/download affordances when it knows it runs inside the app,
    // and holds the two archives as separate swipeable pages.
    private static final String HOME = "https://" + HOST + "/pager.html?app=1";
    private static final String LOCAL = "https://appassets.androidplatform.net/assets/archive/pager.html?app=1";
    private static final int BG = Color.rgb(17, 19, 31);
    private WebView web;
    private FrameLayout contentRoot;
    private boolean offline;
    private boolean loadingRemote;
    private OnBackInvokedCallback backCallback;

    /* ---------- playback fullscreen shell (ported from the IKAHIVE Android player) ---------- */
    private View fullscreenView;
    private FrameLayout fullscreenContainer;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int oldSystemUiVisibility;
    private int oldStatusBarColor;
    private int oldNavigationBarColor;
    private int oldSystemBarsBehavior = WindowInsetsController.BEHAVIOR_DEFAULT;
    private int oldRequestedOrientation;
    private int oldCutoutMode;
    private boolean oldFullscreenFlag;

    // Orientation the page asked for: portrait videos lock portrait, everything else
    // starts in landscape and leaves fullscreen when the device returns upright.
    private boolean portraitWatch;
    private boolean autoLandscapeWatch = true;

    private OrientationEventListener rotationListener;
    private SensorManager rotationSensors;
    private Sensor rotationSensor;
    private final Handler rotationHandler = new Handler(Looper.getMainLooper());
    private int stableOrientationBand;
    private int gravityBand = FullscreenRotationPolicy.AMBIGUOUS;
    private int angleBand = FullscreenRotationPolicy.AMBIGUOUS;
    private long gravityAt;
    private boolean landscapeSeen;
    private boolean rotationActive;

    private final SensorEventListener gravityListener = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent event) {
            if (!rotationActive || event.values.length < 3) return;
            gravityBand = FullscreenRotationPolicy.gravityBand(event.values[0], event.values[1], event.values[2]);
            gravityAt = SystemClock.elapsedRealtime();
            refreshOrientationBand();
        }
        @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };

    @Override public void onCreate(Bundle state) {
        // Install the platform splash before super.onCreate(). No keep-on-screen
        // condition is used: the cached first page or the skeleton is ready immediately.
        SplashScreen.installSplashScreen(this);
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setSystemUiVisibility(0);

        rotationSensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        if (rotationSensors != null) {
            rotationSensor = rotationSensors.getDefaultSensor(Sensor.TYPE_GRAVITY);
            if (rotationSensor == null) rotationSensor = rotationSensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        }
        rotationListener = new OrientationEventListener(this, SensorManager.SENSOR_DELAY_UI) {
            @Override public void onOrientationChanged(int orientation) { updateOrientationBand(orientation); }
        };

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        contentRoot = new FrameLayout(this);
        contentRoot.setBackgroundColor(BG);
        web = new WebView(this);
        web.setBackgroundColor(BG);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        contentRoot.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(contentRoot);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        web.setOnApplyWindowInsetsListener((v, insets) -> {
            int left, top, right, bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout());
                left = bars.left; top = bars.top; right = bars.right; bottom = bars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft(); top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight(); bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(left, top, right, bottom);
            return insets;
        });
        web.requestApplyInsets();

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // The official player is created only after the user opens a video, so the
        // iframe may start itself exactly like the verified IKAHIVE shell.
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSafeBrowsingEnabled(true);
        // Local assets bypass the HTTP cache, so QA and release can share LOAD_DEFAULT
        // without a forced clear on every launch.
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        WebView.setWebContentsDebuggingEnabled(false);

        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                WebResourceResponse local = assetLoader.shouldInterceptRequest(request.getUrl());
                if (local != null) return local;
                return proxy(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!request.isForMainFrame()) {
                    // An archive page loads inside its own frame; anything else leaves the app
                    // so the frame never turns into a random third-party page.
                    if (isHome(uri) || isLocal(uri) || isPlayerHost(uri)) return false;
                    return route(uri);
                }
                return route(uri);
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
                if (BuildConfig.QA_BUILD) {
                    // Visible only inside the QA app so the device proves which shell ran.
                    v.evaluateJavascript("document.documentElement.dataset.collabQa='1'", null);
                }
            }
        });

        attachWatchBridge();

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) { callback.onCustomViewHidden(); return; }
                fullscreenView = view;
                fullscreenCallback = callback;
                oldSystemUiVisibility = getWindow().getDecorView().getSystemUiVisibility();
                oldStatusBarColor = getWindow().getStatusBarColor();
                oldNavigationBarColor = getWindow().getNavigationBarColor();
                if (Build.VERSION.SDK_INT >= 30 && getWindow().getInsetsController() != null) {
                    oldSystemBarsBehavior = getWindow().getInsetsController().getSystemBarsBehavior();
                }
                oldRequestedOrientation = getRequestedOrientation();
                oldFullscreenFlag = (getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_FULLSCREEN) != 0;
                if (Build.VERSION.SDK_INT >= 28) {
                    oldCutoutMode = getWindow().getAttributes().layoutInDisplayCutoutMode;
                }
                applyImmersive();
                landscapeSeen = false;
                orientFullscreen(portraitWatch);
                applyCutoutMode(portraitWatch);
                startRotationWatch();
                // Reconcile with the player frame every time; a queued bridge update may
                // not have arrived before the provider requested fullscreen.
                web.evaluateJavascript(
                        "window.CollabPager&&window.CollabPager.watchMode?window.CollabPager.watchMode():'auto-landscape'",
                        value -> {
                            if (fullscreenView != view) return;
                            String mode = value == null ? "" : value.replace("\"", "");
                            setWatchMode(mode);
                        });
                fullscreenContainer = new FrameLayout(MainActivity.this);
                fullscreenContainer.setBackgroundColor(Color.BLACK);
                fullscreenContainer.addView(view, new FrameLayout.LayoutParams(-1, -1));
                // Add the opaque player layer before hiding the shell so the handoff
                // never exposes an empty black frame.
                ((FrameLayout) findViewById(android.R.id.content)).addView(fullscreenContainer,
                        new FrameLayout.LayoutParams(-1, -1));
                web.setVisibility(View.INVISIBLE);
            }
            @Override public void onHideCustomView() { hideFullscreen(); }
        });

        if (state != null && web.restoreState(state) != null) {
            offline = isLocal(Uri.parse(web.getUrl() == null ? "" : web.getUrl()));
        } else {
            loadInitial();
        }
        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = this::handleBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }
    }
    private void loadInitial() {
        // The shell ships with the APK in both lanes; content refreshes through sync.js.
        offline = true;
        loadingRemote = false;
        web.loadUrl(LOCAL);
    }

    /** The player frame reports its preferred orientation; only trusted origins may. */
    private void attachWatchBridge() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        final Set<String> origins = new LinkedHashSet<>(Arrays.asList("https://" + HOST, "https://appassets.androidplatform.net"));
        WebViewCompat.addWebMessageListener(web, "CollabWatch", origins,
                (view, message, origin, mainFrame, reply) -> {
                    if (!"https".equals(origin.getScheme())) return;
                    if (!HOST.equalsIgnoreCase(origin.getHost())
                            && !"appassets.androidplatform.net".equalsIgnoreCase(origin.getHost())) return;
                    String value = message.getData();
                    if (value == null) return;
                    // Keep the preferred mode ready before the user taps YouTube's
                    // fullscreen button, so Shorts never flash in landscape first.
                    setWatchMode(value);
                });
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
        if (isLocal(uri)) return false;
        if (!safeHttps(uri)) return true;
        // Do not navigate the privileged app WebView to third-party sites.
        return external(uri);
    }
    private boolean external(Uri uri) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
        catch (ActivityNotFoundException ex) { Toast.makeText(this, R.string.external_unavailable, Toast.LENGTH_SHORT).show(); }
        return true;
    }
    private static boolean isPlayerHost(Uri uri) {
        String host = uri.getHost();
        return "youtube.com".equalsIgnoreCase(host) || "www.youtube.com".equalsIgnoreCase(host)
                || "youtube-nocookie.com".equalsIgnoreCase(host)
                || "www.youtube-nocookie.com".equalsIgnoreCase(host);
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

    /* ---------- local shell data refresh ---------- */
    private static String syncProxyTarget(Uri uri) {
        String host = uri.getHost();
        String path = uri.getPath();
        if (host == null || path == null) return null;
        if ("appassets.androidplatform.net".equalsIgnoreCase(host) && path.startsWith("/sync/")) {
            String query = uri.getEncodedQuery();
            return "https://" + HOST + path + (query == null ? "" : "?" + query);
        }
        if ("www.ikahive.kr".equalsIgnoreCase(host)
                && ("/app-version.json".equals(path) || "/app-snapshot.json".equals(path))) {
            return uri.toString();
        }
        return null;
    }
    private WebResourceResponse proxy(Uri uri) {
        String target = syncProxyTarget(uri);
        if (target == null) return null;
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(target).openConnection();
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "IKAHIVE-TFU-Collab/1.0.2");
            int code = conn.getResponseCode();
            InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (stream == null) stream = new ByteArrayInputStream(new byte[0]);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("Access-Control-Allow-Origin", "*");
            // WebView closes the stream, which releases the connection; copying a
            // multi-megabyte snapshot here would double peak memory on the phone.
            return new WebResourceResponse("application/json", "utf-8", code,
                    conn.getResponseMessage(), headers, stream);
        } catch (Exception ex) {
            if (conn != null) conn.disconnect();
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            return new WebResourceResponse("application/json", "utf-8", 502,
                    "Bad Gateway", headers, new ByteArrayInputStream(new byte[0]));
        }
    }

    /* ---------- immersive fullscreen ---------- */
    private void applyImmersive() {
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        window.getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        }
    }

    private void orientFullscreen(boolean portrait) {
        setRequestedOrientation(portrait ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT :
                ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
    }

    private void setWatchMode(String mode) {
        if (!("portrait".equals(mode) || "landscape".equals(mode)
                || "auto-portrait".equals(mode) || "auto-landscape".equals(mode))) return;
        boolean nextAuto = "auto-landscape".equals(mode);
        boolean nextPortrait = mode.endsWith("portrait");
        if (nextAuto == autoLandscapeWatch && nextPortrait == portraitWatch) return;
        autoLandscapeWatch = nextAuto;
        portraitWatch = nextPortrait;
        if (fullscreenView != null) {
            orientFullscreen(portraitWatch);
            applyCutoutMode(portraitWatch);
            landscapeSeen = false;
            startRotationWatch();
        }
    }

    /** Portrait keeps the punch-hole out of the video; landscape may use the short edge. */
    private void applyCutoutMode(boolean portrait) {
        if (Build.VERSION.SDK_INT < 28) return;
        WindowManager.LayoutParams params = getWindow().getAttributes();
        params.layoutInDisplayCutoutMode = portrait
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setAttributes(params);
    }

    /* ---------- rotation watch ---------- */
    private void startRotationWatch() {
        stopRotationWatch();
        if (fullscreenView == null) return;
        rotationActive = true;
        if (rotationListener != null && rotationListener.canDetectOrientation()) rotationListener.enable();
        if (rotationSensors != null && rotationSensor != null)
            rotationSensors.registerListener(gravityListener, rotationSensor, SensorManager.SENSOR_DELAY_UI);
    }

    private void stopRotationWatch() {
        rotationActive = false;
        rotationHandler.removeCallbacksAndMessages(null);
        stableOrientationBand = FullscreenRotationPolicy.AMBIGUOUS;
        gravityBand = angleBand = FullscreenRotationPolicy.AMBIGUOUS;
        gravityAt = 0;
        if (rotationListener != null) rotationListener.disable();
        if (rotationSensors != null) rotationSensors.unregisterListener(gravityListener);
    }

    private void updateOrientationBand(int angle) {
        if (!rotationActive) return;
        angleBand = FullscreenRotationPolicy.band(angle);
        refreshOrientationBand();
    }

    private void refreshOrientationBand() {
        if (!rotationActive || fullscreenView == null) return;
        boolean fresh = gravityAt > 0 && SystemClock.elapsedRealtime() - gravityAt < 500;
        // Gravity gives the physical posture independent of the locked screen orientation.
        // Use the angle listener when no recent gravity sample is available.
        int band = fresh ? gravityBand : angleBand;
        if (band == FullscreenRotationPolicy.LANDSCAPE) landscapeSeen = true;
        if (band == stableOrientationBand) return;
        stableOrientationBand = band;
        rotationHandler.removeCallbacksAndMessages(null);
        if (FullscreenRotationPolicy.shouldExit(landscapeSeen, band) && autoLandscapeWatch) {
            rotationHandler.postDelayed(() -> {
                if (rotationActive && fullscreenView != null && autoLandscapeWatch && stableOrientationBand == band
                        && FullscreenRotationPolicy.shouldExit(landscapeSeen, band)) hideFullscreen();
            }, 350);
            return;
        }
        int selected = FullscreenRotationPolicy.selection(portraitWatch, autoLandscapeWatch, band);
        if (selected == FullscreenRotationPolicy.AMBIGUOUS || !systemRotationEnabled()) return;
        rotationHandler.postDelayed(() -> {
            if (!rotationActive || fullscreenView == null || stableOrientationBand != band
                    || !systemRotationEnabled()) return;
            if (FullscreenRotationPolicy.selection(portraitWatch, autoLandscapeWatch, band) != selected) return;
            applySelectedOrientation(selected);
        }, 350);
    }

    private boolean systemRotationEnabled() {
        try {
            return android.provider.Settings.System.getInt(getContentResolver(),
                    android.provider.Settings.System.ACCELEROMETER_ROTATION, 1) == 1;
        } catch (RuntimeException error) {
            return true;
        }
    }

    /** A held turn to the other band is the only signal that counts as an orientation choice. */
    private void applySelectedOrientation(int band) {
        boolean portrait = band == FullscreenRotationPolicy.PORTRAIT;
        setWatchMode(portrait ? "portrait" : "landscape");
        web.evaluateJavascript(
                "window.CollabPager&&window.CollabPager.rememberOrientation?window.CollabPager.rememberOrientation('"
                        + (portrait ? "portrait" : "landscape") + "'):false", null);
    }

    private void hideFullscreen() {
        if (fullscreenView == null) return;
        stopRotationWatch();
        capturePlaybackPosition();
        landscapeSeen = false;
        // Reveal the shell under the still-opaque player layer, then remove the layer.
        if (web != null) web.setVisibility(View.VISIBLE);
        if (fullscreenContainer != null) {
            fullscreenContainer.removeView(fullscreenView);
            ((FrameLayout) findViewById(android.R.id.content)).removeView(fullscreenContainer);
            fullscreenContainer = null;
        }
        fullscreenView = null;
        if (!oldFullscreenFlag) getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(oldSystemUiVisibility);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(oldSystemBarsBehavior);
                controller.show(WindowInsets.Type.systemBars());
            }
        }
        getWindow().setStatusBarColor(oldStatusBarColor);
        getWindow().setNavigationBarColor(oldNavigationBarColor);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = oldCutoutMode;
            getWindow().setAttributes(params);
        }
        int restoreOrientation = oldRequestedOrientation == ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT : oldRequestedOrientation;
        setRequestedOrientation(restoreOrientation);
        getWindow().getDecorView().requestApplyInsets();
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        if (callback != null) callback.onCustomViewHidden();
        if (contentRoot != null) contentRoot.requestApplyInsets();
    }

    private void capturePlaybackPosition() {
        if (web == null) return;
        web.evaluateJavascript(
                "window.CollabPlayer&&window.CollabPlayer.capturePlayback?window.CollabPlayer.capturePlayback():false",
                null);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && fullscreenView != null) applyImmersive();
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        // Rotation is handled in place: the WebView and its player instance are never recreated.
        capturePlaybackPosition();
        if (fullscreenView != null) {
            applyImmersive();
            applyCutoutMode(portraitWatch);
        }
        if (contentRoot != null) contentRoot.requestApplyInsets();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        capturePlaybackPosition();
        if (web != null) web.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override public void onBackPressed() { handleBack(); }

    private void handleBack() {
        if (fullscreenView != null) { hideFullscreen(); return; }
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.CollabPager?window.CollabPager.back():false", result -> {
            if (web == null || isFinishing() || isDestroyed() || "true".equals(result)) return;
            if (offline) { finish(); return; }
            if (web.canGoBack()) web.goBack(); else finish();
        });
    }
    @Override protected void onPause() {
        stopRotationWatch();
        if (web != null) {
            web.evaluateJavascript("window.CollabPlayer&&CollabPlayer.suspend&&CollabPlayer.suspend()", null);
            web.onPause();
            web.pauseTimers();
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (fullscreenView != null) { startRotationWatch(); applyImmersive(); }
        if (web != null) {
            web.resumeTimers();
            web.onResume();
            web.evaluateJavascript("window.CollabPlayer&&CollabPlayer.resume&&CollabPlayer.resume()", null);
        }
    }
    @Override protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
            backCallback = null;
        }
        stopRotationWatch();
        if (fullscreenView != null) hideFullscreen();
        if (web != null) { web.stopLoading(); web.destroy(); web = null; }
        super.onDestroy();
    }
}
