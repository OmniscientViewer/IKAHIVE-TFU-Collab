# Google Play 내부 테스트 준비

- 브랜치: play-internal (기존 main 및 기존 IKAHIVE 앱은 보존)
- 독립 패키지: kr.ikahive.collab (QA APK의 .qa와 구분)
- 0.1.1-internal / versionCode 2, target API 36, min API 26
- 내부 테스트용 AAB는 이 브랜치에서 검증 후 **미서명으로** 빌드한다.
- Google Play에 제출할 때는 사용자 소유의 **전용 업로드 키**로 서명해야 한다. 서명 키 및 비밀번호를 GitHub 공개 소스 또는 아티팩트에 포함하지 않는다. 기존 앱의 서명 키를 변경하거나 재사용하지 않는다.
- 공식 내부 테스트 트랙에서 사용자 계정을 테스트 대상으로 등록하고 Google Play 설치 링크로 검증한다. Play Protect 경고가 사라진다고 보장하지 않으며, 필요하면 공식 재검토를 요청한다.
- 앱 자체는 기존 통합 웹 및 오프라인 스냅샷 UI를 그대로 사용한다. 운영 원본 데이터 자동 연동 및 실제 기기 재생 검증은 아직 미완료.

공식 안내:
- https://support.google.com/googleplay/android-developer/answer/11926878
- https://support.google.com/googleplay/android-developer/answer/9845334
- https://developer.android.com/studio/publish/app-signing
