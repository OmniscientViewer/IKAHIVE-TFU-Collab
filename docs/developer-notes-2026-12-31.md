# 개발자 노트 2026-12-31 — 동기화 확인

## 완료

- PWA 자산 토큰 자동 스탬프(`tools/stamp-assets.cjs`, `web/public/asset-versions.json`).
  바이트가 바뀐 자산만 `?v=` 토큰과 서비스 워커 캐시명이 올라간다. 두 번 돌리면 변화 없음.
- 데이터 변경이 없어도 동기화 확인 시각을 남긴다(`syncStampCurrent()`). 푸터는 `collab:sync`
  이벤트를 받아 한 줄만 다시 쓴다.
- TFU 복구 30건이 스냅샷에 반영됐다: TFU 2,094 → **2,117건**, 예) `5Mvki3OMq7E`가
  `group: USPEER`, `tab: fan`, `category: Fancam`으로 들어왔다. IKA는 19,108건 유지.
- `Sync source snapshots`는 30분 주기이고 수동 트리거도 된다. 이번 확인은 13:21 TFU 커밋 →
  13:31 트리거 → 반영까지 약 10분이었다. 자동 경로의 상한은 약 35분이다.
- 운영 `https://ikahive-timeforus.vercel.app`에서 `data.js?v=708e7a19b5`, 푸터
  `저장소 스냅샷 2026.12.31 · 자동 갱신 12:56 확인`을 확인했다.
- 병합까지 끝난 실행도 확인 시각을 남긴다. 지금까지는 버전이 그대로일 때만 `syncedAt`을
  기록해서, 실제로 새 행을 병합한 방문은 푸터에 "자동 갱신 대기"로 남았다. 운영에서
  `?sync=1`로 확인: `저장소 스냅샷 2026.12.31 · 자동 갱신 13:37 확인`.
  (자동화 브라우저는 `navigator.webdriver` 때문에 동기화를 건너뛴다. 그래서 확인용으로는
  `?sync=1`을 쓴다.)
- 테스트 97 pass / 0 fail (자산 버전 계약, 동기화 스탬프 포함).

## 남은 제약

- 화면에 보이는 신선도와 스냅샷 재빌드는 다른 경로다. 열려 있는 페이지는 `SYNC_HEARTBEAT`
  (60초)마다 원본 버전을 확인하고 바뀐 행만 병합하므로 사용자 체감 지연은 약 1분이다.
  `data.js` 재빌드는 워크플로 주기(30분)에 묶여 상한이 약 35분이다. 원본 → 콜라보 디스패치
  연결은 없어서 재빌드만으로 5분을 보장할 수는 없다.
- IVE·KiiiKiii 영역은 이번 작업 범위가 아니다.

## 마감 — 개발 동결 (2026-12-31)

### 배포 상태

- 운영 `https://ikahive-timeforus.vercel.app/` 200. 최신 커밋 `08578b8`(스냅샷 동기화)까지
  Vercel 상태 success. 미배포 커밋 없음.
- `/sync/tfu/archive-version`이 TFU와 같은 버전 `8444ebbc…`, 2,119건. 스냅샷 일치.

### 완료

- 자산 토큰 자동 스탬프, 동기화 확인 시각(`syncedAt`) 표기, 병합 후 스탬프 기록.
- `Sync source snapshots` 30분 주기 + 수동 트리거, 실패 시 마지막 정상 데이터 보존.
- 테스트 97 pass / 0 fail.

### 확인된 사실 (조치 보류)

- 이 저장소에도 Vercel 프로젝트가 둘 붙어 있다: `ikahive-timeforus`, `ikahive-timeforus-co`.
  커밋마다 둘 다 배포된다. 운영 도메인은 `ikahive-timeforus`다. 중복 여부와 정리는 소유자
  판단이 필요하므로 이번 동결에서는 손대지 않는다.

### 향후 과제

1. 중복 Vercel 프로젝트 정리 여부 결정(삭제하지 않고 Git 연결만 끊는 방식 권장).
2. 원본 → 콜라보 디스패치 연결은 없다. 화면 신선도는 60초 하트비트로 1분, `data.js` 재빌드는
   최대 35분이다. 5분 보장이 필요하면 별도 승인 후 진행.
3. IVE·KiiiKiii 영역은 이번 범위가 아니다.

## 중복 Vercel 프로젝트 조사 (마감)

- 팀 `om-7a60`에 프로젝트가 둘: `ikahive-timeforus`(배포 `7yvMw…`, 운영 도메인
  `ikahive-timeforus.vercel.app`)와 `ikahive-timeforus-collab`(배포 `8Mc1n…`).
- 두 프로젝트 모두 같은 커밋에서 빌드된다(`a976212`에서 둘 다 success). `-collab` 쪽은
  `ikahive-timeforus-collab.vercel.app`이 404라 공개 별칭이 확인되지 않는다.
- 삭제하지 않는다. 쓰지 않는 쪽은 대시보드에서 **Settings → Git → Disconnect**로 자동 배포만
  끊는다. 프로젝트·환경변수·도메인은 남는다.
- 차단 후 확인: 다음 커밋의 상태 컨텍스트에 `Vercel – ikahive-timeforus-collab`이 사라지면 적용.

## 최종 검증 (2026-12-31 14:5xZ)

| 항목 | 결과 |
| --- | --- |
| 운영 사이트 | `ikahive-timeforus.vercel.app` 200, `?site=tfu` 뷰 정상 |
| 동기화 | `/sync/tfu/archive-version` = TFU와 동일 `8444ebbc`, 2,119건 |
| 스냅샷 | TFU 원본과 바이트 동일(3,747,344) |
| 분류 | group 100% USPEER, bucket 분포 TFU와 동일 |
| 재생 | 카드 클릭 → 재생 오버레이 + iframe 생성 확인 |
| PWA | `sw.js` 200, `manifest.webmanifest` 200, `asset-versions.json` 200 |
| 테스트 | 97 pass / 0 fail |

## PWA 아이콘 개선 (v3)

브랜드(I × T, 유스 블루 × 로즈 라벤더)는 그대로 두고 형태만 키웠다.

| 지표 | v2 | v3 |
| --- | --- | --- |
| 192·512 마크 점유 | 77%w / 56%h | 88%w / 66%h |
| 마커블 마크 점유 | 63%w / 46%h | 63%w / 47%h (안전원 202/205) |
| 배경 | 단색 `#26344D` | 전면 그라데이션 `#2A3A56` → `#16202F` |
| 여백 | 상하 22% | 상하 17% (any) |
| 스트로크 | I 30px·T 28px·X 34px(512 기준) | I 88px·T 72px·X 44px |

- 이중 테두리·내부 여백 없이 배경이 캔버스를 꽉 채운다. 알파 채널 없는 RGB다.
- 파일은 `icons/collab-*-v3.png`로 새 이름을 써서 캐시 키가 바뀐다. `sw.js` CACHE도
  `v48` → `v49`로 올려 설치된 PWA가 새 아이콘을 받는다.
- 아이콘 이름은 manifest·`index.html`(favicon, apple-touch-icon)·`sw.js` CORE 세 곳만 고쳤다.
  `tests/tfu-banner.test.cjs`가 캐시 이름 접두사를 고정하므로 날짜는 두고 카운터만 올렸다.
- 검증: 97개 테스트 통과, 운영 배포 `2cc13d8` success, 세 PNG의 sha256이 로컬과 일치.
