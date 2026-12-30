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
