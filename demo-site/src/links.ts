export const REPO = "https://github.com/kokotu0/kokotable";
export const NPM = "https://www.npmjs.com/package/kokotable";
/** Vite `base` — Pages 에서는 `/kokotable/` */
export const BASE = import.meta.env.BASE_URL;
export const STORYBOOK = `${BASE}storybook/`;
/** slug 는 `demo-site/docs/` 아래 경로에서 `.md` 를 뗀 것 — `concepts`, `guides/filters` */
export const docHref = (slug: string, anchor?: string) =>
  `#/docs/${slug}${anchor ? `#${encodeURIComponent(anchor)}` : ""}`;

// 다른 글로 옮긴 절을 가리키는 공유 주소도 같은 방문 기록에서 새 글로 보낸다. 키는 `글#앵커`.
const movedSections = new Map<string, string>([
  ["extension-design#4-셀-렌더러--집계--export-포맷터", docHref("extension-design", "4-칸-표시-함수집계-함수내보내기-서식-등록하기")],
  ["guides/sorting#머리-없이--sortcontrol", docHref("guides/sorting", "머리글-없이--sortcontrol")],
  ["guides/sorting#머리-누르기", docHref("guides/sorting", "머리글-누르기")],
  // Records 를 제 글로 옮긴 절
  ["guides/backend-python-api#한-건-읽기와-저장", docHref("guides/records")],
  ["guides/backend-python-api#모델", docHref("guides/records", "모델")],
  ["guides/backend-python-api#입력-모델", docHref("guides/records", "입력-모델")],
  ["guides/backend-python-api#응답-모델과-데이터베이스", docHref("guides/records", "응답-모델과-데이터베이스")],
  ["guides/backend-python-api#주소", docHref("guides/records", "주소")],
  ["guides/backend-python-api#목록과-함께-쓰기", docHref("guides/records", "목록과-함께-쓰기")],
  ["guides/backend-python-api#업무-규칙-더하기", docHref("guides/records", "업무-규칙-더하기")],
  ["guides/backend-python-api#메서드", docHref("guides/records", "메서드")],
  ["guides/backend-python-api#줄을-저장하는-규칙", docHref("guides/records", "줄을-저장하는-규칙")],
  ["guides/backend-python-api#저장이-거절될-때", docHref("guides/records", "저장이-거절될-때")],
  // 피벗 글을 넷으로 나누며 옮긴 절
  ["guides/pivot#자동으로-적용하거나-실행-버튼으로-모으기", docHref("guides/pivot-panel", "실행-시점-정하기")],
  ["guides/pivot#선택할-열-지정하기", docHref("guides/pivot-panel", "선택할-열-지정하기")],
  ["guides/pivot#패널에서-사용할-열-정의하기", docHref("guides/pivot-panel", "선택할-열-지정하기")],
  ["guides/pivot#실행-시점-정하기", docHref("guides/pivot-panel", "실행-시점-정하기")],
  ["guides/pivot#축과-값의-제한", docHref("guides/pivot-panel", "축과-값의-제한")],
  ["guides/pivot#차트-종류와-축-바꾸기", docHref("guides/pivot-panel", "차트-종류와-축-바꾸기")],
  ["guides/pivot#표와-차트-사이-전환하기", docHref("guides/pivot-panel", "표와-차트-사이-전환하기")],
  ["guides/pivot#보기를-프리셋으로--pivot--setpivot", docHref("guides/pivot-panel", "보기를-프리셋으로--pivot--setpivot")],
  ["guides/pivot#example-pivot-config-panel", docHref("guides/pivot-panel", "example-pivot-config-panel")],
  ["guides/pivot#설정-패널과-표--차트--pivotconfigpanel--pivotview", docHref("guides/pivot-panel")],
  ["guides/pivot#설정-패널-연결하기", docHref("guides/pivot-panel")],
  ["guides/pivot#패널과-결과-화면-연결하기", docHref("guides/pivot-panel")],
  ["guides/pivot#결과를-표와-차트로-표시하기", docHref("guides/pivot-panel")],
  ["guides/pivot#패널-구성하기", docHref("guides/pivot-panel")],
  ["guides/pivot#설정-패널의-동작", docHref("guides/pivot-panel")],
  ["guides/pivot#집계-조건-바꾸기", docHref("guides/pivot-panel")],
  ["guides/pivot#데이터-필터-적용하기", docHref("guides/pivot-panel")],
  ["guides/pivot#패널-접기", docHref("guides/pivot-panel")],
  ["guides/pivot#설정-패널-직접-만들기", docHref("guides/pivot-panel", "패널을-직접-만들기")],
  ["guides/pivot#차트-표시-설정하기", docHref("guides/pivot-visuals", "pivotchart-옵션-고르기")],
  ["guides/pivot#기본-차트와-방향-정하기", docHref("guides/pivot-panel", "차트로-시작하기")],
  ["guides/pivot#매출-비중과-건당-매출-구하기", docHref("guides/pivot-analysis", "비율과-순위로-보기--showas")],
  ["guides/pivot#결과-열-이동과-여러-집계-조건", docHref("guides/pivot-analysis", "결과-열-이동과-여러-집계-조건")],
  ["guides/pivot#앱이-그룹-페이지를-제공할-때", docHref("guides/pivot-pages", "앱이-그룹-페이지를-제공할-때")],
  ["guides/pivot#example-pivot-group-pages", docHref("guides/pivot-pages", "example-pivot-group-pages")],
  ["guides/column-layout#남기기", docHref("guides/column-layout", "열-배치-저장하기")],
  ["column-definition#열-타입-확인하기", docHref("column-definition", "공통-열-내보내기")],
  ["graphql#이렇게-하지-않는-것", docHref("graphql", "검색-조건을-변환할-때")],
  ["guides/column-layout#묶음-머리", docHref("guides/column-layout", "묶음-머리글")],
  ["guides/presets-url#처음-열-때-무엇이-이기나", docHref("guides/presets-url", "처음-표를-열-때-어떤-설정을-먼저-적용하나요")],
  ["guides/search#입력이-걸리는-때", docHref("guides/search", "검색어는-언제-적용되나요")],
  ["guides/client-mode#서버-모드에서는", docHref("guides/client-mode", "계산-순서")],
  ["guides/column-layout#폭-조절", docHref("guides/column-layout", "너비-조절")],
  ["guides/filters-boolean#여러-상태의-or--조건-지우기", docHref("guides/filters-boolean", "여러-상태-중-하나라도-맞는-주문-찾기")],
  ["guides/filters-text#포함한-행과-제외한-행-비교하기", docHref("guides/filters-text", "검색어를-포함한-행-찾기")],
  ["client-server-parity#의도적으로-없는-것", docHref("client-server-parity", "다른-점")],
  ["features#프리셋--url--기억", docHref("features", "조건을-저장하고-다시-적용하기")],
  ["README#어디로-갈까", docHref("README", "다음-문서-고르기")],
  ["README#데모", docHref("README", "품목-조건을-두-모드에서-비교하기")],
  ["customization#example-aggregation-sum-avg", docHref("guides/aggregation", "example-aggregation-sum-avg")],
  ["customization#서버-집계-값-확인하기", docHref("guides/aggregation", "example-aggregation-sum-avg")],
  ["guides/filters-text#공백과-대소문자-처리하기", docHref("guides/filters-text", "대소문자와-공백-비교하기")],
  ["guides/filters-text#처음이나-끝이-같은-값-찾기", docHref("guides/filters-text", "첫-글자가-같은-값-찾기")],
  ["guides/filters-number#미만과-이하-비교하기", docHref("guides/filters-number", "미만-찾기")],
  ["guides/filters-number#초과와-이상-비교하기", docHref("guides/filters-number", "초과-찾기")],
  ["guides/filters-date#특정일과-일치하거나-다른-날짜-찾기", docHref("guides/filters-date", "특정일-찾기")],
  ["guides/filters-date#기준일-이후-찾기", docHref("guides/filters-date", "기준일을-제외하고-뒤의-날짜-찾기")],
  ["guides/filters-date#기준일-이전-찾기", docHref("guides/filters-date", "기준일을-제외하고-앞선-날짜-찾기")],
  ["guides/pivot-server#날짜와-빈-축-전달하기", docHref("guides/pivot-server", "날짜-단계-전달하기")],
  ["features#쪽--가상화", docHref("features", "쪽-크기-바꾸기")],
  ["graphql#확인한-것", docHref("graphql", "주문-필터로-요청과-응답-확인하기")],
  ["guides/table-screen#직렬화-꼴--options", docHref("guides/table-screen", "nextjs에서-json으로-설정하기--options")],
  ["guides/shadcn#들여오기", docHref("guides/shadcn", "레지스트리에서-복사하기")],
  ["guides/search#뒤질-열--searchin", docHref("guides/search", "검색-대상-열-고르기--searchin")],
  ["README#필터-종류별-기본-연산자", docHref("features", "필터-종류별-기본-연산자")],
  ["README#표를-구성하는-부분", docHref("concepts", "표를-구성하는-부분")],
  ["README#첫-표부터-따라가기", docHref("getting-started", "첫-표-만들기")],
  ["README#첫-표-만들기", docHref("getting-started", "첫-표-만들기")],
  ["README#말-맞춤", docHref("concepts", "말-맞춤")],
  ["README#데모-설정", docHref("features", "예제-쓰는-법")],
  ["README#시작", docHref("getting-started")],
  ["README#예제", docHref("examples/basic")],
  ["README#데이터-모드", docHref("guides/data-modes")],
  ["README#찾기--필터--검색--정렬", docHref("guides/filters")],
  ["README#열", docHref("column-definition")],
  ["README#행", docHref("guides/rows")],
  ["README#묶고-요약하기", docHref("guides/grouping-pivot")],
  ["README#그룹핑", docHref("guides/grouping")],
  ["README#집계", docHref("guides/aggregation")],
  ["README#피벗", docHref("guides/pivot")],
  ["README#남기고-내보내기", docHref("guides/export")],
  ["README#화면--꾸미기--확장", docHref("guides/headless")],
  ["README#백엔드", docHref("backend-contract")],
  ["getting-started#3-서버-모드--백엔드가-거르고-나눌-때", docHref("guides/server-quickstart", "2-프론트--queryfn-으로-조회하기")],
  ["getting-started#4-백엔드--파이썬", docHref("guides/server-quickstart", "백엔드--파이썬")],
  ["getting-started#5-프론트와-백엔드-잇기", docHref("guides/server-quickstart", "프론트와-백엔드-잇기")],
  ["getting-started#6-앱-전체-기본값과-문구", docHref("customization", "문구")],
  ["getting-started#진입점과-의존성", docHref("install", "진입점과-의존성")],
  ["guides/data-modes#데모-설정", docHref("features", "예제-쓰는-법")],
]);

export function canonicalRouteHash(hash: string) {
  const moved = /^#\/docs\/([^#]+?)\/*#(.+)$/.exec(hash);
  if (moved) {
    try {
      const target = movedSections.get(moved[1] + "#" + decodeURIComponent(moved[2]));
      if (target) return target;
    } catch {
      return hash;
    }
  }
  return hash.replace(/^#\/docs\/guides\/menu\/*(?=#|$)/, docHref("guides/menus"))
    .replace(/^#\/docs\/row-definition\/*(?=#|$)/, docHref("guides/rows"))
    .replace(/^#\/docs\/examples\/compare\/*(?=#|$)/, docHref("guides/data-modes"))
    // 식 열 글은 옵션 이름(`formulaColumns`)을 따라 주소를 바꿨다 — 예제 앵커도 새 예제 폴더 이름으로
    .replace(/^#\/docs\/guides\/virtual-columns\/*(?=#|$)(#example-virtual-columns-)?/,
      (_, example?: string) => docHref("guides/formula-columns") + (example ? "#example-formula-columns-" : ""));
}

export function readRouteHash(): string {
  const hash = window.location.hash;
  const canonical = canonicalRouteHash(hash);
  if (canonical !== hash) window.history.replaceState(window.history.state, "", canonical);
  return canonical;
}
