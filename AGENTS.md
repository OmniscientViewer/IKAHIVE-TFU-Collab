# 저장소 작업 메모

통합 뷰어(IKAHIVE × TIME FOR US)를 한 화면에서 보여 주는 정적 웹 앱과 안드로이드 래퍼로 이루어져 있다.
콘텐츠 원본은 `OmniscientViewer/IKAHIVE-Web`, `OmniscientViewer/TIME-FOR-US-Web` 두 저장소이며,
이 저장소는 그 스냅샷을 읽어 표시만 한다.

## 구조

- `web/public/` — Vercel Root Directory(`web`)가 그대로 배포하는 정적 자산. 빌드 단계 없음.
  - `index.html` — 헤더·히어로·멤버·5대 메뉴·본편 dialog 마크업
  - `app.js` — 상태(`state`)와 렌더링. `state.site`(`ika`/`tfu`), `state.group`(`ALL`/`IVE`/`KiiiKiii`/`USPEER`), `state.member`
  - `player.js` — 미리보기 임베드와 본편 dialog, YouTube IFrame API 메시지 처리
  - `sync.js` — 원본 스냅샷 버전 비교 후 병합. `SYNC_MUTABLE` 필드만 갱신한다
  - `data.js` — 빌드된 아카이브(`window.ARCHIVE_PREVIEW`)
- `tools/` — `data.js` 빌드·검증 스크립트
- `tests/` — `node --test` 기반 정적 검증(마크업·CSS 계약·모듈 단위 테스트)
- `app/` — 안드로이드 래퍼. 웹 자산만 참조하므로 웹 수정이 앱 소스에 영향을 주지 않는다

## 자주 쓰는 명령

```bash
node tools/stamp-assets.cjs           # 자산 해시 확인 후 ?v= 토큰·SW 캐시 범프
node --test tests/*.test.cjs          # 전체 테스트
node tools/build-archive-data.cjs     # data.js 재생성(원본 스냅샷 기준)
python3 -m http.server 8902 -d web/public   # 로컬 확인
```

## 규칙

- 운영 주소는 `https://ikahive-timeforus.vercel.app`, Vercel Root Directory는 `web`이다. 둘 다 바꾸지 않는다.
- 콘텐츠 데이터는 원본 스냅샷에서만 온다. 이 저장소에서 행을 손으로 만들지 않는다.
- 분류(`tab`·`bucket`·`group`·`members`)는 원본 규칙을 그대로 쓴다. 화면에서 다시 분류하지 않는다.
- `web/public`은 빌드 없이 배포되므로 자산 경로는 상대 경로(`./style.css`)를 쓴다.
- 원본 아카이브가 크게 늘면 `tools/build-archive-data.cjs`로 `data.js`를 다시 빌드한다. 런타임 동기화는 1.6배 성장 가드가 있어 큰 백필을 반영하지 못한다.
- 감사 후보 복구는 원본 저장소의 `audit-recovery.yml`(`scripts/recover_audit_candidates.py`)이 담당한다. 후보 파일은 `data/audit/audit-candidates-2026-12-30.json`.
- 동기화: 브라우저는 탭이 열려 있는 동안 `sync.js`가 2분마다 버전을 확인하고 5분 스로틀로 실제 요청한다. 원본 버전이 바뀐 경우에만 스냅샷을 받는다.
- 성장 가드: 검증된 원본이 1.6배를 넘게 성장하면(대량 복구) `validateRows(..., {allowGrowth:true})`가 6배·12만 행 상한 안에서 병합을 허용한다. 기존 기록은 지우지 않고 신규만 더한다.
- `data.js`의 `ika` 행 수는 원본 `counts.contents`와 같지 않다. `projectIka`가 contents+videos+youtube_lives를 합치고, 병합은 기존 행을 지우지 않으므로 원본 스냅샷에 없는 Notice 20행이 남는다(2026-12-31 기준 18,818+164+105+20=19,107). 같은 스냅샷·같은 규칙으로 다시 계산해 확인한 값이다.
- 오프라인 스냅샷은 `.github/workflows/sync-sources.yml`이 30분마다 두 원본의 공개 스냅샷을 받아 `tools/build-archive-data.cjs`로 `data.js`를 재빌드하고, 실제 변경이 있을 때만 커밋한다. `data.js` 내용이 바뀌면 빌드 도구가 `index.html`·`sw.js`의 `data.js?v=` 토큰을 내용 해시로 바꾸고 PWA 캐시 번호를 올려 이전 사본이 남지 않게 한다.
- `app/src/main/assets/archive/data.js`는 APK에 동봉되는 별도 스냅샷이다. 웹 스냅샷 재빌드는 이 파일을 건드리지 않는다.
- APK를 다시 낼 때는 `node tools/stamp-assets.cjs` → `node tools/sync-app-assets.cjs` → `:app:assembleRelease` → `web/public/downloads/`의 APK·`.apk.sha256`·`web/public/app-release.json`(size·sha256) 순서로 맞춘다. 배포 페이지는 `app-release.json`을 읽어 링크·용량·해시를 그리므로 HTML은 고치지 않는다.
- 앱 진입점은 `web/public/pager.html`이다. 같은 `index.html`을 `?app=1&embed=1&site=ika|tfu`로 두 iframe에 각각 띄우므로 검색·필터·메뉴·스크롤이 문서 단위로 분리된다. 브라우저 방문자는 지금처럼 `index.html`에서 헤더로 두 사이트를 오가며, 셸은 앱에서만 열린다.
- 페이지 전환 제스처는 셸이 iframe 문서(same-origin)에 직접 리스너를 달아 판정한다. 열린 dialog, 입력 요소, 가로 스크롤 컨테이너 위에서 시작한 손짓은 넘기지 않고, 판정 규칙은 `tests/pager.test.cjs`가 잡는다.
- 정식 배포는 `web/public/app-release.json`(+`downloads/*.apk`), 실기기 승인 전 빌드는 `web/public/downloads/qa/app-release-qa.json`(+`downloads/qa/*.apk`)로 나눈다. 현재 QA 기준은 `1.0.2-qa.4`(versionCode 5, build `qa-1.0.2-5`)이고 정식은 `1.0.1`을 유지한다. `.gitignore`의 `*.apk` 예외는 `downloads/`와 `downloads/qa/` 두 경로 모두 필요하다.
- Collab Android 1.0.2 정식 후보(versionCode 6)는 새 2027 릴리스 키(cert SHA-256 `02135ab2b33de909ddd407de1976b7a928a3d17b2d0b593deaae7774521541d2`)로 서명했다. 기존 1.0.1과 키가 달라 덮어쓰기 업데이트가 되지 않으므로, 대표 승인 뒤 정식 배포 시 삭제·재설치를 안내한다. 후보 코드는 `release/collab-1.0.2-signing` 브랜치에 있고 main에는 아직 병합하지 않는다.
- `tests/android-app.test.cjs`는 동봉 셸이 배포본과 같은지 보되 `data.js`는 뺀다. 동봉 카탈로그는 APK를 낼 때만 갱신되므로 웹 스냅샷보다 뒤처지는 게 정상이다.
- 원본의 상시 수집은 두 갈래다: IKAHIVE는 `scripts/fan_feed_sweep.py`(크루 피드 전체를 매 틱 무료로 읽어 검증 큐에 넣음) + 팬 정책 드레인, TIME FOR US는 `collect()` 안의 `rss_sweep`(등록 채널 전체 피드) + 큐 해소 배치. 둘 다 새 채널·새 업로드를 회전을 기다리지 않고 잡는다.
- GitHub 무료 러너의 cron은 5분 예약을 지키지 못한다. 실측 유효 주기는 IKAHIVE 약 35분, TIME FOR US 약 41분이며, 그래서 공식 공개 반영 중앙값이 9분(IKAHIVE)·22분(TIME FOR US)으로 벌어진다. 5분 목표는 WebSub 경로로만 달성된다.
- `web/public`의 스크립트·스타일을 수정하면 `node tools/stamp-assets.cjs`를 실행해 토큰을 올린다. 토큰이 그대로면 설치된 PWA가 서비스 워커 캐시의 이전 파일을 계속 쓴다. `tests/asset-versions.test.cjs`가 누락을 잡는다.
- 재생 화면은 IKAHIVE Android 1.0.4 정식 APK(`IKAHIVE-Web/public/downloads/IKAHIVE-Android-1.0.4.apk`)의 실제 자산 `assets/android-compact.css` + `assets/production-watch.css`(`channel.js`=`prod`) + `assets/video-session.js`를 기준으로 옮겼다. 구조는 48dp 헤더(뒤로 가기·브랜드), 폭 전체 16:9/9:16 무대, 10초 버튼 2개, 제목 16px·채널/날짜·키워드·설명 카드(4줄 미리보기+더보기)다. 진행바·음소거·자막·전체 화면은 1.0.4처럼 공식 YouTube 컨트롤을 쓰고, Shorts도 `fs=1`로 같은 전체 화면 버튼을 노출한다. 네이티브 셸(`MainActivity` + `FullscreenRotationPolicy`)이 `WebChromeClient.onShowCustomView`로 전체 화면을 소유하고, 몰입 모드·컷아웃·시스템 바 색·방향 잠금을 저장/복원한다. 액티비티 기본 방향은 `portrait`이고, 일반 영상 전체 화면은 `SENSOR_LANDSCAPE`, Shorts 전체 화면은 `SENSOR_PORTRAIT`로 시작한다. 세로 전체 화면은 `LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER`, 가로는 `SHORT_EDGES`를 쓴다. 회전은 `configChanges`(orientation|screenSize|screenLayout|smallestScreenSize|uiMode)로 액티비티를 다시 만들지 않고 중력 센서로 판정하며, 시스템 자동 회전 설정과 분리한다. 웹은 `player.js`가 ±10초를 공식 `seekTo`로 보내고 `CollabWatch` 메시지로 방향(`auto-portrait`/`auto-landscape`)을 알린다. 로딩 중에는 썸네일 위에 작은 원형 배지와 스피너만 보이고, 실제 플레이어가 준비되면 160ms 페이드로 공식 컨트롤을 드러낸다. 앱 조작 버튼은 48dp 터치 영역을 지킨다. 계약은 `tests/watch-playback.test.cjs`가 잡는다.
- QA와 release 모두 `BuildConfig.LOCAL_FIRST=true`로 `appassets.androidplatform.net/assets/archive/pager.html`을 먼저 연다. 두 빌드의 재생 UI가 같고, 차이는 `BuildConfig.QA_BUILD`(QA 배지)와 패키지·버전 접미사뿐이다. WebView 캐시는 `LOAD_DEFAULT`이며 `clearCache(true)`를 쓰지 않는다.
- 동봉 셸의 `/sync/tfu/*`와 `www.ikahive.kr/app-*.json` 요청은 `MainActivity.shouldInterceptRequest`가 원격에서 읽어 중계한다. 셸은 APK에 고정하고 콘텐츠만 갱신하는 구조다.
- `data.js`는 `async`로 내려 첫 페인트를 막지 않는다. `first-paint.js`가 `localStorage`의 `collab.firstpage.v2`(마지막 성공 첫 페이지 HTML·행)를 먼저 복원하고, 데이터가 준비되면 `app.js`가 전체 화면으로 교체한다. 캐시가 없으면 같은 카드 크기의 스켈레톤을 먼저 그려 빈 화면을 막는다. 캐시가 있으면 스켈레톤 없이 즉시 복원한다.
- `pager.html`의 두 번째 iframe은 `data-src`로 두고 첫 페이지 로드 3.5초 뒤 예열한다. 첫 스와이프가 먼저 오면 그때 즉시 로드한다. 시작 시 13MB 카탈로그를 두 번 파싱하지 않는다.
- 모바일에서는 카드에 `content-visibility`·`contain`을 적용하고 `@media (hover:none)`에서 hover 모션을 끈다. 검색 입력은 120ms 디바운스, 같은 영상 재생 중 재탭은 `player.open`이 무시하며, 앱이 백그라운드로 가면 `CollabPlayer.suspend()`가 재생을 멈춘다.
- 앱 시작은 `androidx.core:core-splashscreen`의 `Theme.SplashScreen`을 쓴다. 배경 `#11131F`, 아이콘 `@mipmap/ic_launcher_foreground`, post theme `AppTheme`이며 `setKeepOnScreenCondition`으로 붙잡지 않는다. 캐시 또는 스켈레톤이 준비되면 시스템 스플래시가 바로 사라지고, 앱 테마에는 로고를 다시 그리지 않아 이중 스플래시가 없다.
- `tools/sync-app-assets.cjs`는 `web/public/data.js`를 동봉 `data.js`로 덮어쓴다. 동봉 스냅샷을 유지하려면 sync 후 `git checkout -- app/src/main/assets/archive/data.js`를 실행한다.
- IKAHIVE 원본 앱과 운영 웹사이트는 이 저장소에서 건드리지 않는다. 실기기 검수 전에는 정식 APK·`app-release.json`·main 병합·배포를 바꾸지 않고, QA 산출물은 `web/public/downloads/qa/`(+`app-release-qa.json`)에만 둔다.
