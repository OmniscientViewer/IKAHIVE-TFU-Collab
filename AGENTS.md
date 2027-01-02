# 저장소 작업 메모

통합 뷰어(IKAHIVE × TIME FOR US)를 한 화면에서 보여 주는 정적 웹사이트이다.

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

## 자주 쓰는 명령

```bash
node tools/stamp-assets.cjs           # 자산 해시 확인 후 ?v= 토큰·SW 캐시 범프
node --test tests/*.test.cjs          # 전체 테스트
node tools/build-archive-data.cjs     # data.js 재생성(원본 스냅샷 기준)
python3 -m http.server 8902 -d web/public   # 로컬 확인
```

## 규칙

- Android 개발은 2027-01-02에 종료했다. 앱 전용 저장소 4개는 삭제되어 `OmniscientViewer`에는 웹 3개(`IKAHIVE-Web`, `TIME-FOR-US-Web`, `USPEER-Web`)와 이 저장소, 사진 프리뷰(`IKAHIVE-Moments`)만 남았다. 이 저장소의 Android 전용 Actions 실행 33건과 APK·QA Artifact 26개도 같은 날 삭제했다. 웹 콘텐츠·수집 데이터·웹 워크플로 실행 기록은 삭제하지 않는다.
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
- 페이지 전환 제스처는 셸이 iframe 문서(same-origin)에 직접 리스너를 달아 판정한다. 열린 dialog, 입력 요소, 가로 스크롤 컨테이너 위에서 시작한 손짓은 넘기지 않고, 판정 규칙은 `tests/pager.test.cjs`가 잡는다.
- 원본의 상시 수집은 두 갈래다: IKAHIVE는 `scripts/fan_feed_sweep.py`(크루 피드 전체를 매 틱 무료로 읽어 검증 큐에 넣음) + 팬 정책 드레인, TIME FOR US는 `collect()` 안의 `rss_sweep`(등록 채널 전체 피드) + 큐 해소 배치. 둘 다 새 채널·새 업로드를 회전을 기다리지 않고 잡는다.
- GitHub 무료 러너의 cron은 5분 예약을 지키지 못한다. 실측 유효 주기는 IKAHIVE 약 35분, TIME FOR US 약 41분이며, 그래서 공식 공개 반영 중앙값이 9분(IKAHIVE)·22분(TIME FOR US)으로 벌어진다. 5분 목표는 WebSub 경로로만 달성된다.
- `data.js`(13.4 MB, 전송 2.5 MB)는 `web/vercel.json`에서 `public, max-age=31536000, immutable`로 내려간다. 토큰이 파일 내용 sha1이라 내용이 바뀌면 URL도 바뀐다. 손으로 올리는 `pwa*` 토큰 자산에는 이 규칙을 적용하지 않는다(`tests/archive-cache.test.cjs`).
- `web/public`의 스크립트·스타일을 수정하면 `node tools/stamp-assets.cjs`를 실행해 토큰을 올린다. 토큰이 그대로면 설치된 PWA가 서비스 워커 캐시의 이전 파일을 계속 쓴다. `tests/asset-versions.test.cjs`가 누락을 잡는다.
- `data.js`는 `async`로 내려 첫 페인트를 막지 않는다. `first-paint.js`가 `localStorage`의 `collab.firstpage.v2`(마지막 성공 첫 페이지 HTML·행)를 먼저 복원하고, 데이터가 준비되면 `app.js`가 전체 화면으로 교체한다. 캐시가 없으면 같은 카드 크기의 스켈레톤을 먼저 그려 빈 화면을 막는다. 캐시가 있으면 스켈레톤 없이 즉시 복원한다.
- 모바일에서는 카드에 `content-visibility`·`contain`을 적용하고 `@media (hover:none)`에서 hover 모션을 끈다. 검색 입력은 120ms 디바운스, 같은 영상 재생 중 재탭은 `player.open`이 무시하며, 앱이 백그라운드로 가면 `CollabPlayer.suspend()`가 재생을 멈춘다.
- 운영 배포는 Vercel Git 연동으로 `main` 푸시에 자동 반영된다. IKAHIVE는 프로젝트 `ikahiveweb`(`ikahive.kr`·`www.ikahive.kr`·`archive-site-seven.vercel.app` alias), TIME FOR US는 `https://uspeer-timeforus.vercel.app`(Vercel scope `om-7a60`)이다. `archive-site-seven.vercel.app`은 `ikahiveweb` alias이므로 TIME FOR US 주소로 쓰지 않는다.
- `web/public/data.js`의 `meta.ika.sourceCommit`·`meta.tfu.sourceCommit`은 각 원본의 공개 스냅샷 버전과 같아야 한다(2027-01-02 기준 IKAHIVE `bb6c0e4e` 19,577행, TIME FOR US `f2ddfc1d` 2,169행). 값이 다르면 `sync-sources`가 아직 따라잡지 못한 상태다.
- IKAHIVE 집계 기준을 섞지 않는다. `catalog.json`(19,577) = contents 15,153 + shorts 4,134 + youtube_live 105 + berriz_live 165 + notice 20이고, 공개 피드 `counts.contents`(19,287)는 contents + shorts만 센 값이다. 두 수치를 그대로 비교하면 290행이 어긋난다.
