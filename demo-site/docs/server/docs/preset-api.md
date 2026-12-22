# 서버에 프리셋 저장하기

<a id="preset-api-for-server-backed-stores"></a>

프리셋은 표의 필터, 정렬, 열 배치에 이름을 붙여 저장한 것입니다. 서버에 저장하면 다른 기기에서도 쓰고 팀원과 공유할 수 있습니다. 이때는 앱에서 저장 API를 만들고, 그 API를 호출하는 저장소(`PresetStore`)를 표에 연결합니다.

`koko-table-server`를 비롯한 koko 백엔드에는 프리셋 API가 없습니다. 브라우저에만 저장해도 된다면 이 글 대신 [프리셋](../../guides/presets-url.md)의 `createLocalStoragePresetStore`를 쓰세요. 서버가 필요 없습니다.

## 저장소 만들기

`PresetStore`에 목록, 저장, 삭제 함수를 채웁니다. 아래 예는 앱에 `/api/presets` 주소가 있다고 가정합니다.

```ts
// src/serverPresets.ts
import type { PresetStore } from "kokotable";

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`/api/presets${path}`, { headers: { "content-type": "application/json" }, ...init });
  if (!res.ok) throw new Error(await res.text());
  return res.status === 204 ? undefined : res.json();
}

export const serverPresets: PresetStore = {
  list: (tableKey) => api(`?tableKey=${encodeURIComponent(tableKey)}`),
  save: (preset) => preset.id
    ? api(`/${preset.id}`, { method: "PUT", body: JSON.stringify(preset) })
    : api("", { method: "POST", body: JSON.stringify(preset) }),
  remove: (id) => api(`/${id}`, { method: "DELETE" }),
};
```

만든 저장소는 `usePresets({ table, store: serverPresets })`에 넘깁니다. 화면에 프리셋 막대를 놓는 방법은 [프리셋](../../guides/presets-url.md)에 있습니다.

<a id="frontend-contract-presetstore-import-type--presetstore--from-kokotable-source-packagescoresrccontractspresetstorets"></a>
<a id="프론트엔드-저장소-계약"></a>

## 함수마다 서버가 할 일

| 함수 | 서버가 할 일 |
|---|---|
| `list(tableKey)` | 그 표의 프리셋을 배열로 돌려줍니다. |
| `save(preset)` | `id`가 있으면 수정하고 없으면 새로 만듭니다. 서버가 정한 `id`와 시각을 채워 저장한 결과를 돌려줍니다. |
| `remove(id)` | 프리셋 하나를 지웁니다. |
| `setDefault(tableKey, id)` | 표를 열 때 적용할 기본 프리셋을 정합니다. `id`가 `null`이면 해제합니다. 구현하지 않아도 됩니다. |

`setDefault`를 구현하지 않으면 각 프리셋의 `isDefault`를 바꿔 `save`로 하나씩 저장합니다. 기본 프리셋을 사용자마다 다르게 두거나 한 번에 바꾸려면 구현하세요.

## 저장할 필드

프리셋 한 건은 `TablePreset`입니다. 필수 필드는 `id`, `tableKey`, `name`, `state` 네 개입니다.

| 필드 | 뜻 |
|---|---|
| `id` | 프리셋 ID |
| `tableKey` | 표의 `key`. 같은 값을 쓰는 표끼리 프리셋을 함께 씁니다. |
| `name` · `description` | 이름과 짧은 설명. 설명은 이름에 마우스를 올리면 보입니다. |
| `state` | 필터, 정렬, 열 배치를 담은 JSON. 서버는 내용을 해석하지 않고 그대로 저장합니다. |
| `scope` | `"user"`는 나만, `"shared"`는 같은 표를 쓰는 모두 |
| `isDefault` | 기본 프리셋인지 여부. 표마다 하나만 둡니다. |
| `createdAt` · `updatedAt` | 만든 시각과 고친 시각 |
| `owner` | 만든 사람 |

TypeScript에서는 `TablePreset`과 `PresetStore`를 `kokotable`에서, `PresetState`와 `PresetInput`을 `kokotable/engine`에서 가져옵니다.

**권한은 서버에서 확인하세요.** 프리셋의 주인과 공유 범위는 요청에 들어온 값을 믿지 말고 로그인 정보로 정해야 합니다. 화면에서 수정 버튼을 숨기는 것만으로는 다른 사람의 프리셋을 지키지 못합니다.
