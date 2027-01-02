"use strict";
// 재생 화면은 IKAHIVE Android 1.0.4의 실제 구현을 그대로 옮긴다.
// 기준 자산: 1.0.4 APK의 assets/android-compact.css, production-watch.css,
// video-session.js, index.html. 네이티브 셸과 웹 화면이 어긋나지 않는지 확인한다.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const PUBLIC = path.join(ROOT, "web", "public");
const read = file => fs.readFileSync(file, "utf8");
const activity = read(path.join(ROOT, "app", "src", "main", "java", "kr", "ikahive", "collab", "MainActivity.java"));
const policy = read(path.join(ROOT, "app", "src", "main", "java", "kr", "ikahive", "collab", "FullscreenRotationPolicy.java"));
const manifest = read(path.join(ROOT, "app", "src", "main", "AndroidManifest.xml"));
const gradle = read(path.join(ROOT, "app", "build.gradle"));
const player = read(path.join(PUBLIC, "player.js"));
const pager = read(path.join(PUBLIC, "pager.js"));
const html = read(path.join(PUBLIC, "index.html"));
const css = read(path.join(PUBLIC, "style.css"));

test("네이티브 셸은 공식 플레이어의 전체 화면을 직접 소유한다", () => {
  assert.match(activity, /onShowCustomView\(View view, CustomViewCallback callback\)/);
  assert.match(activity, /onHideCustomView\(\)\s*\{\s*hideFullscreen\(\)/);
  assert.match(activity, /fullscreenContainer\.addView\(view, new FrameLayout\.LayoutParams\(-1, -1\)\)/);
  assert.match(activity, /web\.setVisibility\(View\.INVISIBLE\)/, "전체 화면 동안 셸을 가린다");
  assert.match(activity, /web\.setVisibility\(View\.VISIBLE\)/, "닫으면 셸을 되돌린다");
  assert.match(activity, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES/, "가로 전체 화면은 짧은 변 컷아웃을 쓴다");
  assert.match(activity, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER/, "세로 전체 화면은 펀치홀을 피한다");
  assert.match(activity, /oldStatusBarColor = getWindow\(\)\.getStatusBarColor\(\)/);
  assert.match(activity, /oldNavigationBarColor = getWindow\(\)\.getNavigationBarColor\(\)/);
  assert.match(activity, /getWindow\(\)\.setStatusBarColor\(oldStatusBarColor\)/);
  assert.match(activity, /getWindow\(\)\.setNavigationBarColor\(oldNavigationBarColor\)/);
  assert.match(activity, /WindowInsetsController\.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/);
  assert.match(activity, /controller\.hide\(WindowInsets\.Type\.systemBars\(\)\)/);
  assert.match(activity, /controller\.show\(WindowInsets\.Type\.systemBars\(\)\)/);
});

test("회전은 액티비티를 다시 만들지 않고 물리 자세로 판정한다", () => {
  assert.match(manifest, /android:configChanges="keyboardHidden\|orientation\|screenSize\|screenLayout\|smallestScreenSize\|uiMode"/);
  assert.match(activity, /public void onConfigurationChanged\(Configuration config\)/);
  assert.match(activity, /Rotation is handled in place/, "회전해도 플레이어 인스턴스를 다시 만들지 않는다");
  assert.match(activity, /OrientationEventListener/);
  assert.match(activity, /Sensor\.TYPE_GRAVITY/);
  assert.match(activity, /registerListener\(gravityListener, rotationSensor, SensorManager\.SENSOR_DELAY_UI\)/);
  assert.match(activity, /FullscreenRotationPolicy\.gravityBand/);
  assert.match(activity, /FullscreenRotationPolicy\.shouldExit/);
  assert.match(activity, /FullscreenRotationPolicy\.selection/);
  assert.match(activity, /ActivityInfo\.SCREEN_ORIENTATION_SENSOR_LANDSCAPE/);
  assert.match(activity, /ActivityInfo\.SCREEN_ORIENTATION_SENSOR_PORTRAIT/);
  assert.match(activity, /setRequestedOrientation\(restoreOrientation\)/, "닫으면 세로 기본 화면으로 되돌린다");
  assert.match(activity, /oldRequestedOrientation == ActivityInfo\.SCREEN_ORIENTATION_UNSPECIFIED[\s\S]{0,120}ActivityInfo\.SCREEN_ORIENTATION_PORTRAIT/, "기본 방향은 세로다");
  assert.match(manifest, /android:screenOrientation="portrait"/, "목록과 세로 재생 화면은 세로 고정");
  assert.match(activity, /Settings\.System\.ACCELEROMETER_ROTATION/, "시스템 회전 설정을 읽는다");
  assert.match(activity, /selected == FullscreenRotationPolicy\.AMBIGUOUS \|\| !systemRotationEnabled\(\)/, "센서에 의한 방향 변경은 자동 회전이 켜진 경우만 허용");
  assert.match(activity, /stableOrientationBand != band\s*\|\| !systemRotationEnabled\(\)/, "지연된 방향 변경도 시스템 설정을 다시 확인한다");
});

test("회전 정책은 32도 밴드와 실제 가로 관측 규칙을 지킨다", () => {
  assert.match(policy, /distance\(angle, 90\) <= 32 \|\| distance\(angle, 270\) <= 32/);
  assert.match(policy, /return landscapeSeen && band == PORTRAIT;/);
  assert.match(policy, /if \(autoLandscape\) return AMBIGUOUS;/);
  assert.match(policy, /if \(portraitLock == \(band == PORTRAIT\)\) return AMBIGUOUS;/);
  assert.match(policy, /Math\.abs\(z\) > 7\.5f \|\| Math\.hypot\(ax, ay\) < 5/);
});

test("QA와 정식 빌드는 같은 동봉 셸을 열고 QA만 배지를 남긴다", () => {
  assert.match(gradle, /debug\s*\{[^}]*buildConfigField "boolean", "LOCAL_FIRST", "true"/s);
  assert.match(gradle, /release\s*\{[^}]*buildConfigField "boolean", "LOCAL_FIRST", "true"/s);
  assert.match(gradle, /debug\s*\{[^}]*buildConfigField "boolean", "QA_BUILD", "true"/s);
  assert.match(gradle, /release\s*\{[^}]*buildConfigField "boolean", "QA_BUILD", "false"/s);
  assert.match(activity, /private void loadInitial\(\) \{[\s\S]{0,200}web\.loadUrl\(LOCAL\)/, "두 빌드 모두 로컬 셸을 먼저 연다");
  assert.match(activity, /settings\.setCacheMode\(WebSettings\.LOAD_DEFAULT\)/, "캐시를 매번 강제 삭제하지 않는다");
  assert.doesNotMatch(activity, /clearCache\(true\)/);
  assert.match(activity, /BuildConfig\.QA_BUILD\)[\s\S]{0,200}dataset\.collabQa='1'/, "QA 마커만 남긴다");
  assert.match(activity, /syncProxyTarget/, "동봉 셸의 데이터 갱신을 원격으로 중계한다");
  assert.match(activity, /pauseTimers/, "백그라운드에서 타이머를 멈춘다");
});

test("플레이어 프레임의 방향 요청은 신뢰한 출처에서만 받는다", () => {
  assert.match(activity, /WebViewCompat\.addWebMessageListener\(web, "CollabWatch"/);
  assert.match(activity, /Arrays\.asList\("https:\/\/" \+ HOST, "https:\/\/appassets\.androidplatform\.net"\)/);
  assert.match(activity, /if \(!HOST\.equalsIgnoreCase\(origin\.getHost\(\)\)/);
  assert.match(activity, /"auto-portrait"\.equals\(mode\)/, "쇼츠는 세로 고정을 요청한다");
  assert.match(activity, /window\.CollabPager&&window\.CollabPager\.watchMode/, "전체 화면 진입 때 페이지에 다시 묻는다");
});

test("Android 13+ 뒤로 가기와 레거시 경로는 동일한 핸들러를 사용한다", () => {
  assert.match(manifest, /android:enableOnBackInvokedCallback="true"/);
  assert.match(activity, /if \(Build\.VERSION\.SDK_INT >= 33\) \{\s*backCallback = this::handleBack;/);
  assert.match(activity, /registerOnBackInvokedCallback\(\s*OnBackInvokedDispatcher\.PRIORITY_DEFAULT, backCallback\)/);
  assert.match(activity, /onBackPressed\(\) \{ handleBack\(\); \}/);
  assert.match(activity, /unregisterOnBackInvokedCallback\(backCallback\)/);
  assert.match(activity, /private void handleBack\(\) \{\s*if \(fullscreenView != null\) \{ hideFullscreen\(\); return; \}/);
});

test("뒤로 가기는 전체 화면을 먼저 닫고 목록 복원으로 넘긴다", () => {
  assert.match(activity, /if \(fullscreenView != null\) \{ hideFullscreen\(\); return; \}/);
  assert.match(activity, /window\.CollabPager\?window\.CollabPager\.back\(\):false/);
  assert.match(activity, /capturePlaybackPosition\(\)/);
  assert.match(pager, /if \(player && player\.close\) player\.close\(\); else dialog\.close\(\);/);
  assert.match(pager, /function watchMode\(\)/);
  assert.match(pager, /function rememberOrientation\(mode\)/);
  assert.match(pager, /watchMode, rememberOrientation, setWatchOpen \};/);
});

test("재생 화면 마크업은 1.0.4의 헤더·무대·10초·정보·설명 카드 구조를 쓴다", () => {
  for (const id of ["watch-close", "watch-stage", "watch-host", "watch-error", "watch-error-text", "watch-error-open", "watch-title", "watch-channel", "watch-date", "watch-length", "watch-tags", "watch-details", "watch-hash", "watch-desc-full", "watch-size", "watch-description-content", "watch-note", "watch-more"]) {
    assert.ok(html.includes(`id="${id}"`), `${id} 마크업`);
  }
  for (const cls of ["watch-head", "watch-back", "watch-brand", "watch-stage", "video-layout", "ytwrap", "seek-bar", "seek-step", "seek-icon", "seek-value", "watch-info", "watch-title", "watch-meta", "watch-channel", "watch-date", "watch-keywords", "watch-description-card", "description-head", "description-toggle", "description-content", "watch-size-control", "description-full", "description-note", "playback-status"]) {
    assert.ok(html.includes(`class="${cls}"`) || html.includes(`class="${cls} `) || html.includes(` ${cls}"`) || html.includes(` ${cls} `), `${cls} 클래스`);
  }
  assert.match(html, /class="watch-back"[^>]*aria-label="뒤로 가기"/);
  assert.match(player, /chip\.className="watch-keyword"/);
  assert.match(player, /chip\.className="watch-source-hashtag"/);
  assert.match(html, /class="watch-brand">IKA × TFU</);
  assert.doesNotMatch(html, /id="watch-progress"/, "1.0.4에는 별도 진행바가 없다");
  assert.doesNotMatch(html, /id="watch-mute"/, "음소거는 공식 컨트롤이 맡는다");
  assert.doesNotMatch(html, /id="watch-cc"/, "자막은 공식 컨트롤이 맡는다");
  assert.doesNotMatch(html, /id="watch-full"/, "전체 화면은 공식 컨트롤이 맡는다");
});

test("재생 화면은 로딩 스피너와 48dp 터치 영역을 유지한다", () => {
  assert.match(css, /\.watch-loading span\{[^}]*animation:watch-spin/);
  assert.match(css, /\.watch-dialog\.is-loading \.watch-loading\{display:grid\}/);
  assert.match(css, /@keyframes watch-spin\{to\{transform:rotate\(360deg\)\}\}/);
  assert.match(css, /\.description-toggle\{[^}]*min-height:48px/);
  assert.match(css, /\.playback-status button,\.watch-original\{[^}]*min-height:48px/);
});

test("재생 화면 CSS: 고정 헤더·플레이어·가변 크기·독립 정보 스크롤", () => {
  assert.match(css, /\.watch-dialog\{position:fixed;inset:0;[^}]*width:100%[^}]*height:100%/);
  assert.match(css, /\.watch-detail\{[^}]*display:flex;flex-direction:column[^}]*overflow:hidden[^}]*background:var\(--bg\)/);
  assert.match(css, /\.watch-head\{[^}]*height:48px[^}]*min-height:48px/);
  assert.match(css, /\.watch-back\{[^}]*width:48px;height:48px[^}]*min-width:48px;min-height:48px/);
  assert.match(css, /\.watch-brand\{font-size:16px;font-weight:600/);
  assert.match(css, /\.watch-stage \.ytwrap\{[^}]*width:calc\(min\(100%,calc\(var\(--watch-max-h\) \* 16 \/ 9\)\) \* var\(--watch-scale\)\)[^}]*aspect-ratio:16\/9/);
  assert.match(css, /\.seek-bar\{[^}]*justify-content:center;gap:8px/);
  assert.match(css, /\.seek-step\{[^}]*width:48px;height:48px[^}]*border-radius:8px;background:transparent/);
  assert.match(css, /\.seek-icon\{[^}]*width:26px;height:26px/);
  assert.match(css, /\.watch-info\{[^}]*flex:1 1 0;min-height:0[^}]*overflow-y:auto[^}]*padding:12px/);
  assert.match(css, /\.watch-title\{font-size:16px;font-weight:600/);
  assert.match(css, /\.watch-keyword\{[^}]*height:28px[^}]*border-radius:7px[^}]*font-size:12px/);
  assert.match(css, /\.watch-description-card\{[^}]*border-radius:12px;background:#1b1e2b/);
  assert.match(css, /\.description-content\[hidden\]\{display:none\}/);
});

test("일반 영상은 16:9, Shorts는 9:16이며 Shorts에는 10초 바가 없다", () => {
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-stage \.ytwrap\{[^}]*aspect-ratio:9\/16/);
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-stage \.ytwrap\{[^}]*var\(--shorts-height\)/);
  assert.match(css, /\.watch-dialog\.is-shorts \.seek-bar\{display:none\}/);
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-title\{font-size:16px\}/);
});

test("공식 임베드는 자동 재생·공식 컨트롤·Shorts 루프를 쓴다", () => {
  assert.match(activity, /settings\.setMediaPlaybackRequiresUserGesture\(false\)/);
  assert.match(player, /controls:"1"/);
  assert.match(player, /fs:"1"/, "일반 영상과 Shorts 모두 공식 전체 화면 버튼을 쓴다");
  assert.doesNotMatch(player, /fs:shorts\?"0"/, "Shorts에서 전체 화면을 숨기지 않는다");
  assert.match(player, /if\(shorts\)\{params\.set\("loop","1"\);params\.set\("playlist",video\.id\)\}/);
  assert.match(player, /enablejsapi:"1"/);
});

test("10초 탐색은 공식 seekTo로 보내고 반복 입력을 합친다", () => {
  assert.match(html, /data-watch-seek="-10"/);
  assert.match(html, /data-watch-seek="10"/);
  assert.match(player, /const SEEK_COALESCE_MS=150,SEEK_SETTLE_MS=1200,SEEK_MARGIN=0\.4;/);
  assert.match(player, /if\(now-watchLastDispatch>SEEK_COALESCE_MS\)dispatch\(\)/);
  assert.match(player, /post\(watchFrame,"seekTo",\[value,true\]\)/);
  assert.match(player, /for\(const btn of dialog\.querySelectorAll\("\[data-watch-seek\]"\)\)/);
});

test("설명과 태그는 항상 기본 접힘이며 열면 저장 원문을 표시한다", () => {
  assert.match(html, /id="watch-description-content" class="description-content" hidden/);
  assert.match(player, /querySelector\("#watch-description-content"\)\.hidden=true/);
  assert.match(player, /content\.hidden=!open/);
  assert.match(player, /more\.setAttribute\("aria-expanded",String\(open\)\)/);
  assert.match(player, /className="watch-source-hashtag"/);
  assert.match(player, /key===channel\.trim\(\)\.toLowerCase\(\)/);
  assert.match(player, /chNode\.onclick=\(\)=>navigate/);
});
test("상단 크기 셀렉트는 3단계·동영상 종류별 저장·프레임 유지", () => {
  assert.doesNotMatch(html, /id="watch-resize"/);
  assert.match(html, /<select id="watch-size"[^>]*>[\s\S]*?<option value="small">작게<\/option>[\s\S]*?<option value="default" selected>기본<\/option>[\s\S]*?<option value="large">크게<\/option>/);
  assert.match(player, /const SIZE_KEY="collab_watch_size_v2"/);
  assert.match(player, /all\[sizeMode\(\)\]=size/);
  assert.match(player, /localStorage\.setItem\(SIZE_KEY/);
  assert.match(css, /--shorts-height:58cqh/);
  assert.match(css, /--shorts-height:42cqh/);
  assert.match(css, /--shorts-height:78cqh/);
  const setter=player.slice(player.indexOf("function setWatchSize("),player.indexOf("function applySavedWatchSize("));
  assert.match(setter, /dialog\.dataset\.watchSize=size/);
  assert.doesNotMatch(setter, /mountWatchFrame|destroyWatchFrame|\.src\s*=/);
});

test("재생 중 페이저 탭·부모 스크롤이 플레이어 조작을 방해하지 않는다", () => {
  assert.match(pager, /function setWatchOpen\(source, open\)/);
  assert.match(pager, /indicator\.hidden = watchOpen/);
  assert.match(pager, /if \(watchOpen && next !== index\) return;/);
  assert.match(player, /notifyPagerWatch\(true\)/);
  assert.match(player, /notifyPagerWatch\(false\)/);
  assert.match(player, /dialog\.addEventListener\("close",\(\)=>\{[^}]*if\(dialog\.open\)return;/);
  assert.match(css, /\.watch-detail\{[^}]*overflow:clip/);
  assert.match(css, /html:has\(body\.watch-open\),body\.watch-open\{overflow:hidden;overflow:clip/);
});
test("실패 상태는 원인별로 다시 시도와 YouTube 원문 링크를 제공한다", () => {
  assert.match(player, /if\(code===100\)setWatchError/);
  assert.match(player, /code===101\|\|code===150/);
  assert.match(player, /,12000\);/, "무한 로딩 방지 타이머");
  assert.match(player, /open\.hidden=opts\.open===false/);
  assert.match(player, /retry\.hidden=opts\.retry===false/);
  assert.match(player, /if\(current\)mountWatchFrame\(current,0\)/);
});

test("재생을 닫으면 목록의 스크롤 위치로 돌아가고 세션을 남긴다", () => {
  assert.match(player, /if\(!dialog\.open\)savedScroll=window\.scrollY\|\|0;/);
  assert.match(player, /requestAnimationFrame\(\(\)=>\{if\(!dialog\.open\)window\.scrollTo\(0,y\)\}\)/);
  assert.match(player, /function capturePlayback\(\)/);
  assert.match(player, /localStorage\.setItem\("collab_watch_position_v1"/);
  assert.match(player, /capturePlayback:capturePlayback/);
});

test("쇼츠는 세로, 일반 영상은 가로 방향을 셸에 알린다", () => {
  assert.match(player, /if\(current&&current\.shorts\)return "auto-portrait";/);
  assert.match(player, /return "auto-landscape";/);
  assert.match(player, /function notifyWatchMode\(\)\{try\{if\(window\.CollabWatch\)window\.CollabWatch\.postMessage\(watchMode\(\)\)\}/);
  assert.match(player, /localStorage\.setItem\(ORIENT_KEY/);
  assert.match(player, /if\(pref==="portrait"\|\|pref==="landscape"\)return pref;/);
});
