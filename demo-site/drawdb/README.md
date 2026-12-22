# drawDB 관계도와 관계 편집기

drawDB contributors의 [drawDB 원본](https://github.com/drawdb-io/drawdb/tree/19e1dc4fb8baf5972f5023f0f3b7f57a1b73d0f9)을 upstream.tar.gz에 그대로 담았다. 원본과 이 폴더의 수정판은 GNU AGPL-3.0을 따른다. 보증은 없으며 전문은 LICENSE.txt에 있다. 빌드한 dist 에는 LICENSE.txt 와 원본·수정 소스 묶음(source.tar.gz)이 함께 들어가고, 관계도 아래 줄에서 둘 다 내려받을 수 있다.

이 폴더는 사이트 안에서 같은 출처의 iframe 으로 여는 두 화면을 만든다. 둘 다 사이트와 `postMessage`로만 주고받고, 원본 홈페이지 진입점(저장소·공유·분석 추적)은 쓰지 않는다. 외부 주소로 요청하지 않고 DB 에 쓰지 않는다.

- `viewer.html` · `viewer.jsx` — 홈 데이터 모델과 서울·음악 실습의 읽기 전용 관계도. 원본 편집기의 `Canvas`·`Table`·`Relationship` 부품과 원본 `index.css`를 그대로 쓰고, 표 위치는 원본 ‘자동 배치 → 왼쪽에서 오른쪽’과 같은 `runLayout("dagre_left_to_right")`으로 정한다. 연결부는 받은 표·열·키·관계를 원본 모양으로 바꾸고, 원본의 수정 동작을 빈 동작으로 바꾼다(`layout.readOnly`도 켠다). 원본 설정 ‘주석 표시’(`showComments`)를 켜서 표·열의 한국어 설명을 원본 표 안에 그리고, 기본 키와 외래 키 설명에는 역할과 가리키는 `표.열`을 붙인다. 툴바는 없고 끌기·손가락·방향키로 이동, Ctrl+휠·두 손가락으로 확대, F 로 전체 맞춤, Home 으로 처음 배치와 처음 보기로 돌아간다. 표 제목을 끌면 그 표만 옮겨지고 관계선이 따라온다(저장하지 않음). `viewer.css`는 관계도 아래 라이선스 줄과 이동 손잡이 모양만 꾸민다.
- `index.html` · `editor.jsx` · `SimpleCanvas.jsx` — 내 파일 실습의 관계 편집기. 원본 src/components/SimpleCanvas.jsx 의 표 이동과 관계선, 원본의 경로 계산과 상수를 쓰고, 열 버튼으로 두 끝을 잇고 관계를 바꾸거나 지우거나 취소할 수 있게 고쳤다.

## 빌드

Node.js 24 이상과 tar, npm 이 있어야 한다. 사이트의 Vite 설정이 빌드 때 `build.mjs`를 부르며, 이 폴더(내려받은 source.tar.gz 를 푼 폴더도 같다)에서 직접 불러도 된다.

```sh
node build.mjs
```

`build.mjs`는 upstream.tar.gz 를 `.upstream/`에 풀고, 원본의 package-lock.json 그대로 `npm ci`로 원본과 같은 판의 React 18 · Semi UI · Vite · Tailwind 를 설치한다. 이 폴더의 `node_modules`는 `.upstream/node_modules`를 가리키는 링크다. 그다음 원본 Tailwind 설정으로 `index.html`과 `viewer.html`을 `dist/`에 빌드하고 LICENSE.txt 와 source.tar.gz 를 함께 둔다. 입력이 바뀌지 않았으면 다시 빌드하지 않는다.

원본과 같은 그림인지는 [원본 비교 시험](../../tests/e2e/drawdb-original.sh)이 본다. 같은 스키마를 원본 drawDB 앱에 넣고 ‘주석 표시’를 켜고 자동 배치한 표 위치·열 설명·관계선과 사이트 관계도를 비교하고, 표 끌기·Home 복원·편집 차단도 본다.
