# IKAHIVE × TIME FOR US — Android Collab QA

독립 Android 앱 프로젝트. 기존 IKAHIVE 앱 또는 IKAHIVE-Web/TIME-FOR-US-Web 저장소를 변경하지 않는다.

- 공개 통합 웹: https://ikahive-time-for-us.softbrush512.chatgpt.site/
- QA 앱 ID: `kr.ikahive.collab.qa` (기존 앱과 별도로 설치)
- 정식 앱 예정 ID: `kr.ikahive.collab` (QA 승인 전 배포하지 않음)
- 버전: 0.1.0-qa / versionCode 1
- 기반: Android WebView / minSdk 26 / targetSdk 35 / JDK 17 / AGP 8.7.3 / Gradle 8.9
- 공개 통합 웹을 기본으로 사용하므로 UI 업데이트를 앱 재설치 없이 수신한다. 연결 실패 시 동일한 UI의 내장 스냅샷으로 전환.
- 2026-12-30 기준 스냅샷 8,986개, MV 22개, 수상 191개. 원본 피드 자동 연동은 `web/public/sync.js`가 담당한다(버전 비교 후 변경 시에만 스냅샷 1회 수신, 분류 보존, 실패 시 마지막 정상 데이터 유지). 2026-12-30 운영 환경에서 실제 연동을 확인했다.
- 일반 영상·Shorts·Live·Fan Contents·Chart & Awards, 기존 분류 아이콘과 페이지 번호, TFU 사진 확대, 마지막 선택 아카이브 저장을 동일하게 지원.
- 외부 HTTPS 링크는 기기 기본 브라우저/앱으로 연결. JS 네이티브 브리지 없음. 파일 접근·평문 HTTP 제한.
- 공개 사이트와 별개로, Android 자체 빌드 및 실기기 검증을 통과하기 전에는 QA 앱을 배포하지 않는다.

## QA 빌드

1. 이 프로젝트 전용 GitHub 저장소를 만들고 아래 소스를 main에 올린다. 기존 저장소에는 올리지 않는다.
2. Actions의 **Android QA APK**에서 빌드를 실행한다(새 커밋 시 자동 시작).
3. 성공한 run의 Artifacts에서 QA APK와 SHA256SUMS.txt를 내려받는다. 디버그 서명 APK는 테스트 목적으로만 설치한다.
4. 실기기에서 웹 연결, 오프라인 fallback, 그룹·멤버·분류·연도·채널, 검색, 30/24개 페이지, 사진 확대·닫기·뒤로가기, 외부 YouTube 연결을 검사한다. 기존 앱 공존을 확인한다.
5. 실기기 승인 후 독립 릴리스 서명 및 버전 관리 정책을 별도로 확정한다. 릴리스 키를 저장소에 올리지 않는다.

로컬 SDK 사용 시:
```sh
node --test tests/*.test.cjs
gradle :app:assembleDebug :app:lintDebug
```

## 최초 QA 빌드 결과 (2026-12-30 KST)

- [Android QA APK 빌드 성공](https://github.com/OmniscientViewer/IKAHIVE-TFU-Collab/actions/runs/52723620064)
- [QA APK 아티팩트 ZIP](https://github.com/OmniscientViewer/IKAHIVE-TFU-Collab/actions/runs/52723620064/artifacts/18229192539) (보존 기한 2027-01-13, UTC)
- 회귀 테스트 14개, Android lint, APK v2 서명, QA 패키지 검증 성공.
- APK SHA-256: `dab213f177453031af5aa3f311641138740ac03bf3447251899bcab4ca91f47c`
- 실기기 설치·재생·사진 확대·오프라인 전환 검증 및 정식 서명·배포는 아직 진행하지 않았다. 자동 피드 연동은 웹에서 구현·검증되었고, 앱 내장 스냅샷 갱신은 다음 QA 빌드에서 확인한다.
