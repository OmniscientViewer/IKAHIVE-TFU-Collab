"use strict";
/* Developer notes: the release and deployment history of the collab viewer.
   The data lives here; index.html only carries an empty dialog shell. */
(() => {
  const STATUS_LABELS = {
    done: "완료",
    in_progress: "진행 중",
    verifying: "검증 중",
    planned: "예정",
    needs_user: "사용자 설정 필요"
  };

  const NOTES = {
    version: "1.8.1",
    updated: "2027-01-01",
    summary: "IKAHIVE와 TIME FOR US의 검증된 스냅샷만 읽어 표시하며, 별도 수집기를 두지 않습니다.",
    releases: [
{
      "version": "1.8.1",
      "date": "2027.01.01",
      "title": "Collab Android 1.0.2 QA 준비",
      "items": [
            {
                  "label": "QA 빌드",
                  "text": "최신 IKAHIVE·TIME FOR US 스냅샷과 모바일 스와이프·회전 보정을 담은 1.0.2-qa.4 APK를 준비했습니다. 정식 1.0.1은 그대로 유지합니다."
            },
            {
                  "label": "신규 서명",
                  "text": "정식 후보는 기존 키를 재사용하지 않고 새 2027 릴리스 키로 서명했습니다. 기존 설치자는 정식 전환 시 앱을 삭제한 뒤 새 APK를 설치해야 합니다."
            },
            {
                  "label": "검증",
                  "text": "정적 테스트 147개와 APK 패키지·서명·해시 검증을 통과했습니다. 실제 기기에서 IVE·KiiiKiii·USPEER의 Contents·Shorts·Live·Fan Contents 재생을 확인해야 합니다."
            },
            {
                  "label": "보류",
                  "text": "대표의 실기기 검수와 승인 전까지 정식 APK 교체·main 병합·운영 배포를 하지 않습니다."
            },
            {
                  "label": "플랫폼 상태",
                  "text": "IKAHIVE Web 1.1.1 유지, TIME FOR US Web Chart & Awards 운영 반영, Collab Web 스와이프 보정 배포, IKAHIVE Android 1.0.4 유지, Collab Android 1.0.1 정식 유지입니다."
            }
      ]
},
{
      "version": "1.8.0",
      "date": "2027.01.02",
      "title": "운영 동기화와 Android QA 노트 갱신",
      "items": [
            {
                  "label": "통합 아카이브",
                  "text": "IKAHIVE와 TIME FOR US의 검증된 스냅샷을 한 화면에서 제공하는 구조를 유지했습니다."
            },
            {
                  "label": "원본 동기화",
                  "text": "열어 둔 화면은 60초마다 버전을 확인하고, 서버는 기존 10분 주기를 유지합니다."
            },
            {
                  "label": "중복·분리",
                  "text": "공식·팬 콘텐츠 분리와 중복 ID 검증 결과를 그대로 유지했습니다."
            },
            {
                  "label": "이벤트 동기화",
                  "text": "원본 게시 이벤트로 서버 동기화를 앞당기는 구조는 테스트를 마치고 적용을 기다립니다."
            },
            {
                  "label": "정식 앱",
                  "text": "현재 정식 앱은 1.0.1이며 최신 데이터 자동 갱신에는 제한이 있습니다."
            },
            {
                  "label": "QA 빌드",
                  "text": "최신 스냅샷 갱신·60초 확인·last-good 복구를 담은 QA 빌드를 준비했습니다."
            },
            {
                  "label": "다음 단계",
                  "text": "설치 파일 서명과 실기기 검수를 마친 뒤 정식 업데이트를 진행합니다."
            }
      ]
},
      {
        version: "1.7.1",
        date: "2026.12.31",
        title: "Android 앱 1.0.1 정식 배포",
        items: [
          { label: "정식 배포", text: "두 아카이브를 좌우로 넘기는 1.0.1 빌드를 /download와 상단 다운로드 아이콘의 정식 배포본으로 올렸습니다." },
          { label: "덮어쓰기 설치", text: "패키지명 kr.ikahive.collab과 서명 키가 1.0.0과 같아 앱을 지우지 않고 업데이트로 설치됩니다." },
          { label: "검증", text: "게시 파일의 SHA-256과 서명 인증서를 CI가 매 빌드마다 대조하고, 내려받은 파일의 해시도 운영에서 확인했습니다." }
        ]
      },
      {
        version: "1.7.0",
        date: "2026.12.31",
        title: "앱을 두 개의 독립 아카이브로 분리",
        items: [
          { label: "두 페이지", text: "앱은 IKAHIVE(IVE·KiiiKiii)와 TIME FOR US(USPEER)를 서로 다른 페이지로 엽니다. 한 화면에 세 그룹을 섞지 않습니다." },
          { label: "전환", text: "좌우 스와이프 또는 하단 인디케이터로 넘깁니다. 검색·필터·메뉴·스크롤 위치는 페이지마다 따로 남습니다." },
          { label: "제스처 충돌", text: "가로 스크롤, 재생 화면, 입력칸 위에서 시작한 손짓은 페이지 전환으로 쓰지 않습니다." },
          { label: "웹은 그대로", text: "브라우저 방문자는 지금처럼 헤더에서 두 사이트를 오갑니다. 두 페이지 셸은 앱에서만 엽니다." }
        ]
      },
      {
        version: "1.6.0",
        date: "2026.12.31",
        title: "Android 앱 배포",
        items: [
          { label: "설치 파일", text: "웹 앱과 같은 아카이브를 담은 APK를 서명해 /download에서 내려받습니다. 웹 바로가기가 아니라 실제 설치되는 앱입니다." },
          { label: "아이콘", text: "3차 브랜드 아이콘을 적응형 런처 아이콘으로 넣어 홈 화면과 서랍에서 같은 모양으로 보입니다." },
          { label: "오프라인 스냅샷", text: "사이트에 접속할 수 없을 때 앱에 든 스냅샷으로 열리고, 온라인이 되면 원본 동기화를 그대로 씁니다." },
          { label: "중복 방지", text: "앱 안에서는 설치·다운로드 버튼을 숨겨 다시 설치하는 일이 없습니다." }
        ]
      },
      {
        version: "1.5.0",
        date: "2026.12.31",
        title: "개발자 노트와 팬 콘텐츠 분리",
        items: [
          { label: "개발자 노트", text: "앱 설치 버튼 왼쪽 아이콘으로 열고, 완료·진행 중·검증 중·예정 상태의 향후 과제를 함께 봅니다." },
          { label: "팬 콘텐츠 분리", text: "PR #16으로 공식 탭에서 팬 영상을 걷어내고 팬 콘텐츠 탭에만 남겼습니다." },
          { label: "USPEER 표시", text: "PR #15로 USPEER 전체 보기 아이콘과 멤버 선택 표시를 정리했습니다." }
        ]
      },
      {
        version: "1.4.0",
        date: "2026.12.30",
        title: "60초 스냅샷 동기화",
        items: [
          { label: "주기 확인", text: "PR #15로 열어 둔 화면도 60초마다 버전을 확인해 새 스냅샷을 반영합니다." },
          { label: "원본 반영", text: "PR #14로 IKAHIVE와 TIME FOR US 갱신을 CI가 받아 스냅샷을 다시 빌드합니다." }
        ]
      },
      {
        version: "1.3.0",
        date: "2026.12.30",
        title: "그룹 선택 통합",
        items: [
          { label: "그룹 선택", text: "PR #12로 ALL·IVE·KiiiKiii를 한 컨트롤로 묶고 멤버를 50:50으로 나눴습니다." }
        ]
      },
      {
        version: "1.2.0",
        date: "2026.12.30",
        title: "통합 브랜드 헤더와 멤버 배치",
        items: [
          { label: "브랜드 헤더", text: "PR #10으로 두 사이트를 한 헤더에서 전환하고 모바일 멤버 배치를 다듬었습니다." },
          { label: "누락 전수조사", text: "PR #11로 ALL 프로필을 걷어내고 콘텐츠 누락을 전수조사했습니다." }
        ]
      },
      {
        version: "1.1.0",
        date: "2026.12.30",
        title: "미리보기와 본편 재생",
        items: [
          { label: "재생", text: "PR #9로 유튜브 미리보기와 본편 재생을 이식하고 NEW 배지를 더했습니다." }
        ]
      },
      {
        version: "1.0.0",
        date: "2026.12.30",
        title: "통합 아카이브 공개",
        items: [
          { label: "통합 화면", text: "PR #1~#8로 통합 브랜드 헤더와 콘텐츠 자동 연동 첫 화면을 공개했습니다." },
          { label: "무료 운영", text: "외부 데이터베이스 없이 정적 자산만으로 운영하도록 구성했습니다." }
        ]
      }
    ],
    roadmap: [
      {
        title: "Android 앱 설치 파일",
        status: "done",
        items: [
          "서명한 APK를 저장소에 두고 사이트 다운로드 버튼과 연결했습니다.",
          "CI가 배포된 APK의 sha256과 서명 인증서를 app-release.json과 대조합니다."
        ]
      },
      {
        title: "원본 스냅샷 동기화",
        status: "done",
        items: [
          "PR #14·#15로 60초마다 버전을 확인하고 바뀐 스냅샷만 받아 옵니다.",
          "탭을 오래 열어 두어도 최신 버전을 다시 확인합니다."
        ]
      },
      {
        title: "공식·팬 콘텐츠 분리",
        status: "done",
        items: [
          "PR #16으로 팬 영상을 공식 탭에서 걷어내고 팬 콘텐츠 탭에만 남겼습니다.",
          "분류는 원본 사이트의 tab·bucket·group 값을 그대로 씁니다."
        ]
      },
      {
        title: "모바일 헤더와 멤버 배치",
        status: "done",
        items: [
          "PR #10·#11로 상단 다섯 메뉴를 한 줄로 유지하고 360px에서도 넘치지 않습니다.",
          "PR #15로 USPEER 멤버 표시를 원본 규칙에 맞춰 정리했습니다."
        ]
      },
      {
        title: "스냅샷 반영 지연 실측",
        status: "verifying",
        items: [
          "원본 갱신에서 콜라보 반영까지 걸린 시간을 기록하고 있습니다.",
          "측정값이 확인되면 5분 목표 달성 여부를 이 자리에 적습니다."
        ]
      },
      {
        title: "대량 복구 시 스냅샷 재빌드",
        status: "planned",
        items: [
          "1.6배 성장 가드에 걸리는 큰 복구는 검증된 스냅샷을 다시 빌드합니다.",
          "재빌드 뒤에도 마지막 정상 데이터를 보존합니다."
        ]
      },
      {
        title: "캐시 불일치 점검 자동화",
        status: "planned",
        items: [
          "이전 버전 자산이 남아 있지 않은지 배포마다 확인합니다.",
          "서비스 워커 캐시 버전과 페이지 자산 버전을 함께 검사합니다."
        ]
      },
      {
        title: "원본 수집 주기 개선 반영",
        status: "needs_user",
        items: [
          "콜라보는 원본 사이트의 수집 결과만 읽으므로 반영 지연은 원본 주기를 따릅니다.",
          "5분 크론 복원과 WebSub 릴레이 도입 여부는 원본 저장소와 함께 결정해야 합니다."
        ]
      },
      {
        title: "이벤트 기반 서버 동기화",
        status: "verifying",
        items: [
          "원본 publisher가 끝난 뒤 Collab에 알리는 구조를 테스트했습니다.",
          "적용 전까지는 기존 10분 정기 동기화를 사용합니다."
        ]
      },
      {
        title: "Collab Android 정식 업데이트",
        status: "needs_user",
        items: [
          "기존 설치 파일 서명을 유지하는 방안을 먼저 확정해야 합니다.",
          "실기기 검수를 마친 뒤 정식 반영합니다."
        ]
      },
      {
        title: "최신 QA 빌드 검수",
        status: "verifying",
        items: [
          "최신 스냅샷 갱신과 오프라인 복구를 실제 기기에서 확인합니다.",
          "검수 결과를 정식 업데이트 판단에 사용합니다."
        ]
      },
      {
        title: "모바일 가로 스와이프 전환 검증",
        status: "verifying",
        items: [
          "USPEER 화면에서 손가락을 따라 움직이고, 전환 기준에 못 미치면 원래 화면으로 돌아오는지 확인합니다.",
          "IVE·KiiiKiii와 USPEER 사이를 양방향으로 오가며 페이지 폭과 빈 공간이 남지 않는지 확인합니다.",
          "웹 미리보기 검수가 끝난 뒤에만 정식 업데이트 이력에 적습니다."
        ]
      },
      {
        title: "Android 1.0.1 재생 화면 QA",
        status: "verifying",
        items: [
          "동결한 1.0.1-qa.4 APK는 다시 빌드하지 않고, 검수 결과만 기록합니다.",
          "IVE·KiiiKiii·USPEER의 Contents·Shorts·Live·Fan Contents 재생과 회전·전체 화면·뒤로 가기를 확인합니다.",
          "승인 전에는 정식 APK 교체·main 병합·운영 배포를 하지 않습니다."
        ]
      },
      {
        title: "TIME FOR US Chart & Awards 미리보기",
        status: "verifying",
        items: [
          "원본 사이트의 수상 요약·연도별 기록·누적 그래프·뮤직비디오 순서 변경을 미리보기에서 확인합니다.",
          "이 저장소는 원본 스냅샷만 읽으므로 Chart & Awards 데이터나 수집 주기를 바꾸지 않습니다.",
          "운영 반영은 원본 저장소의 대표 승인 뒤에 합니다."
        ]
      },
    ],
    disclaimer: "IKAHIVE × TIME FOR US는 비영리 팬 아카이브입니다. 모든 영상과 미디어의 저작권은 각 기획사, 방송사, 원저작자에게 있습니다."
  };

  window.COLLAB_DEV_NOTES = NOTES;

  const snapshotCounts = () => {
    const preview = window.ARCHIVE_PREVIEW || {};
    const count = rows => (Array.isArray(rows) ? rows.length : 0);
    return { ika: count(preview.ika), tfu: count(preview.tfu) };
  };

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const render = body => {
    body.textContent = "";
    const counts = snapshotCounts();
    const meta = element("p", "dev-notes-meta");
    meta.textContent = `현재 버전 ${NOTES.version} · ${NOTES.updated} · IKAHIVE ${counts.ika.toLocaleString("ko-KR")}편 · TIME FOR US ${counts.tfu.toLocaleString("ko-KR")}편`;
    body.append(meta);
    body.append(element("p", "dev-notes-summary", NOTES.summary));

    const releases = element("section", "dev-notes-section");
    releases.append(element("h3", "dev-notes-heading", "업데이트 이력"));
    for (const release of NOTES.releases) {
      const article = element("article", "dev-notes-release");
      article.append(element("h4", "dev-notes-release-title", `${release.date} · ${release.version} — ${release.title}`));
      const list = element("ul", "dev-notes-list");
      for (const item of release.items) {
        const row = element("li");
        row.append(element("b", "", item.label));
        row.append(document.createTextNode(` — ${item.text}`));
        list.append(row);
      }
      article.append(list);
      releases.append(article);
    }
    body.append(releases);

    const roadmap = element("section", "dev-notes-section");
    roadmap.append(element("h3", "dev-notes-heading", "향후 해결 과제"));
    for (const task of NOTES.roadmap) {
      const block = element("div", "dev-notes-task");
      const head = element("p", "dev-notes-task-head");
      head.append(element("span", "dev-notes-task-title", task.title));
      const chip = element("span", `dev-notes-chip dev-notes-chip-${task.status}`, STATUS_LABELS[task.status] || task.status);
      head.append(chip);
      block.append(head);
      const list = element("ul", "dev-notes-list");
      for (const item of task.items) list.append(element("li", "", item));
      block.append(list);
      roadmap.append(block);
    }
    body.append(roadmap);

    body.append(element("p", "dev-notes-disclaimer", NOTES.disclaimer));
  };

  const init = () => {
    const button = document.getElementById("dev-notes-open");
    const dialog = document.getElementById("dev-notes");
    const body = dialog && dialog.querySelector(".dev-notes-body");
    if (!button || !dialog || !body) return;
    const open = () => {
      render(body);
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    };
    button.addEventListener("click", open);
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
