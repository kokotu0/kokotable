# SLL 일정 · 결과

외부 API에서 받은 데이터를 표로 보여 주고 5분마다 갱신하는 예제입니다. SOOP LoL League(SLL)의 경기 일정과 결과를 씁니다. **한 행이 경기 하나**입니다.

<!-- example: feeds/sll -->

**해 볼 것**

1. **상태**에서 **종료**를 고르세요. 결과가 나온 경기만 남습니다.
2. **지금 새로고침**을 누르세요. 5분을 기다리지 않고 다시 받고, 옆의 마지막 갱신 시각이 바뀝니다.

## 표에 연결하는 방법

데이터를 받는 일과 표를 그리는 일을 나눕니다. 받는 코드는 `sllFeed.ts` 한 파일에 있고, 표는 그 결과를 `rows`로 받습니다.

```tsx
import { readSll, type SllMatch } from "./sllFeed";

const [rows, setRows] = useState<SllMatch[]>();       // 받기 전에는 undefined — 표가 불러오는 중으로 표시합니다
useEffect(() => {
  const load = (force = false) =>
    readSll({ season: "Winter 2026", force }).then(setRows, () => {});   // 실패하면 앞에 받은 행을 그대로 둡니다
  void load();
  const timer = setInterval(() => {
    if (document.visibilityState === "visible") void load(true);         // 보고 있는 탭에서만 갱신합니다
  }, 5 * 60_000);
  return () => clearInterval(timer);
}, []);

const table = useKokoTable({ rows, columns, initial: { sort: "startsAt" } });
```

`rows`를 새 배열로 바꾸면 표가 다시 계산합니다. 사용자가 넣은 필터와 정렬은 그대로 남습니다. 예제는 실패했을 때 표 위에 이유도 보여 줍니다.

<a id="노드-하나가-하는-일"></a>

## `sllFeed.ts`가 하는 일

| 함수 | 하는 일 |
|---|---|
| `readSll({ season, force })` | 경기 목록을 받습니다. 같은 탭에서 5분 안에 다시 호출하면 앞에 받은 결과를 돌려줍니다. `force: true`면 바로 다시 받습니다. 실패한 결과는 보관하지 않습니다. |
| `fetchSllMatches({ season, signal })` | 보관하지 않고 매번 받습니다. |
| `toSllMatch(raw)` | 응답 한 건을 표의 행으로 바꿉니다. |
| `sllQueryUrl(season)` | 요청할 주소를 만듭니다. |

`season`을 비우면 모든 시즌을 받습니다. 한 번에 최대 500경기입니다. 응답 형식이 예상과 다르면 추측하지 않고 오류를 던집니다.

받은 값은 표에서 읽기 쉽게 바꿉니다.

| 받은 값 | 표의 값 |
|---|---|
| UTC 시각 | 한국 시간 |
| `Quarterfinals` · `Semifinals` · `Finals` · `Group A` | 8강 · 4강 · 결승 · A조 |
| 정해지지 않은 팀(`TBD`) | 미정 |
| 영어 팀 이름 | 2026 Winter 시즌만 한국어 이름 |

상태는 받은 값에 없어 직접 계산합니다.

| 상태 | 조건 |
|---|---|
| 예정 | 시작 시각 전 |
| 진행 중 | 시작한 뒤 최대 판 수 × 1시간 안(3판이면 3시간) |
| 결과 대기 | 그 시간이 지났는데 승자가 없음 |
| 종료 | 승자가 있음 |

<a id="서버나-n8n-에서-돌리기"></a>

## 서버나 n8n에서 돌리기

여러 사람이 보는 화면이라면 브라우저마다 외부 API를 호출하지 말고 한 곳에서 받아 나눠 주세요. `fetchSllMatches`는 `fetch`만 쓰므로 Node 18 이상과 n8n에서도 동작합니다.

- **앱 서버**: 예약 작업에서 `fetchSllMatches`를 호출하고 경기 `id`를 키로 데이터베이스에 덮어씁니다. 표는 [서버 모드](../guides/server-mode.md)로 그 데이터베이스를 조회합니다.
- **n8n**: 일정 트리거(5분) → HTTP 요청(`sllQueryUrl("Winter 2026")`의 주소) → 코드 노드에서 `cargoquery`의 항목마다 `toSllMatch(item.title)` → 앱이나 데이터베이스로 보내기 순서로 잇습니다.

외부 API를 호출할 때는 앱 이름을 `User-Agent`에 적고, 몇 분에 한 번보다 자주 요청하지 마세요.

데이터는 [Leaguepedia](https://lol.fandom.com/wiki/SOOP_LoL_League)의 공개 API(`MatchSchedule`)에서 받습니다. 내용은 CC BY-SA 3.0이므로 화면에 출처를 표시해야 합니다.
