// drawDB · AGPL-3.0 · 원본 편집기 캔버스(Canvas · Table · Relationship)와 원본 자동 배치를 읽기 전용으로 띄우는 연결부.
// 표·열·관계를 원본 자료 모양으로 바꿔 원본 문맥에 넣고, 바꾸는 동작은 모두 빈 함수로 막는다.
// 표 제목을 끌어 표 위치만 바꿀 수 있고(이 화면 안에서만, 저장하지 않음), Home 키로 처음 배치로 돌아간다.
import { createRoot } from "react-dom/client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { ko } from "./.upstream/src/i18n/locales/ko";
import { en } from "./.upstream/src/i18n/locales/en";
import Canvas from "./.upstream/src/components/EditorCanvas/Canvas";
import { CanvasContextProvider } from "./.upstream/src/context/CanvasContext";
import { SettingsContext } from "./.upstream/src/context/SettingsContext";
import { LayoutContext } from "./.upstream/src/context/LayoutContext";
import { DiagramContext, DiagramActionsContext } from "./.upstream/src/context/DiagramContext";
import TransformContextProvider from "./.upstream/src/context/TransformContext";
import UndoRedoContextProvider from "./.upstream/src/context/UndoRedoContext";
import SelectContextProvider from "./.upstream/src/context/SelectContext";
import AreasContextProvider from "./.upstream/src/context/AreasContext";
import NotesContextProvider from "./.upstream/src/context/NotesContext";
import TypesContextProvider from "./.upstream/src/context/TypesContext";
import EnumsContextProvider from "./.upstream/src/context/EnumsContext";
import ViewsContextProvider from "./.upstream/src/context/ViewsContext";
import SaveStateContextProvider from "./.upstream/src/context/SaveStateContext";
import { useTransform } from "./.upstream/src/hooks";
import { runLayout } from "./.upstream/src/utils/layout";
import { getRelatedFieldKeysByTable, getTableHeight, getTableWidth } from "./.upstream/src/utils/utils";
import { Cardinality, Constraint, DB, defaultBlue, defaultRelationshipColor } from "./.upstream/src/data/constants";
import "./.upstream/src/index.css";
import "./viewer.css";

i18n.use(initReactI18next).init({
  lng: "ko", fallbackLng: "en", resources: { ko, en }, interpolation: { escapeValue: false },
});

const dark = matchMedia("(prefers-color-scheme: dark)").matches;
document.body.setAttribute("theme-mode", dark ? "dark" : "light");
// 원본 편집기의 기본 설정이다. 저장소에 쓰지 않도록 원본 설정 문맥 대신 고정값을 넣고,
// 관계 이름은 원본 ‘관계 이름 표시’를 끈 것처럼 숨긴다(이름이 표와 겹쳐 열 이름을 가린다).
// 열 설명은 원본 ‘주석 표시’를 켜서 원본 표 안에 그대로 그린다.
const settings = {
  strictMode: false, showFieldSummary: true, showGrid: true, snapToGrid: false, showDataTypes: true,
  mode: dark ? "dark" : "light", autosave: false, showCardinality: true, showRelationshipLabels: false,
  showDebugCoordinates: false, showComments: true,
};
const layout = { header: false, sidebar: true, issues: false, toolbar: false, dbmlEditor: false, readOnly: true };
const baseColor = "#d97706";
const pad = 24;
const maxHeight = 760;

function send(message) {
  parent.postMessage({ app: "drawdb-local", ...message }, location.origin);
}

function valid({ tables, links }) {
  return Array.isArray(tables) && tables.length > 0 && tables.length <= 100 &&
    tables.every(t => typeof t?.name === "string" && Array.isArray(t.fields) && t.fields.length <= 500 &&
      t.fields.every(f => typeof f?.name === "string" && typeof f.type === "string" && typeof f.primary === "boolean")) &&
    Array.isArray(links) && links.length <= 500 &&
    links.every(l => l && [l.a, l.b, l.i, l.j].every(Number.isInteger) && tables[l.a]?.fields[l.i] && tables[l.b]?.fields[l.j]);
}

// 열 설명: 사이트가 준 한국어 이름에 기본 키와 외래 키가 가리키는 곳을 붙인다.
function describe(tables, links, a, i) {
  const f = tables[a].fields[i];
  const parts = [f.label ?? ""];
  if (f.primary) parts.push(tables[a].fields.filter(o => o.primary).length > 1 ? "복합 기본 키" : "기본 키");
  for (const l of links) {
    if (l.a === a && l.i === i) parts.push(`${tables[l.b].name}.${tables[l.b].fields[l.j].name} 참조`);
  }
  return parts.filter(Boolean).join(" · ");
}

// 사이트가 보낸 표·열·관계를 원본 drawDB 자료 모양으로 바꾼다.
function toDrawDB({ tables, links }) {
  const diagram = {
    tables: tables.map((t, a) => ({
      id: "t" + a, name: t.name, comment: t.label ?? "", x: 0, y: 0, color: defaultBlue,
      locked: false, collapsed: false, indices: [], uniqueConstraints: [],
      fields: t.fields.map((f, i) => ({
        id: "t" + a + "f" + i, name: f.name, type: f.type.toUpperCase(), primary: f.primary,
        unique: f.primary && t.fields.filter(other => other.primary).length === 1,
        notNull: f.primary || !f.missing, increment: false, unsigned: false,
        default: "", check: "", size: "", comment: describe(tables, links, a, i),
      })),
    })),
  };
  diagram.relationships = links.map((l, k) => {
    const child = diagram.tables[l.a], parentTable = diagram.tables[l.b];
    const startFieldId = child.fields[l.i].id, endFieldId = parentTable.fields[l.j].id;
    return {
      id: "r" + k, name: `fk_${child.name}_${child.fields[l.i].name}_${parentTable.name}`,
      startTableId: child.id, startFieldId, endTableId: parentTable.id, endFieldId,
      fields: [{ startFieldId, endFieldId }],
      cardinality: l.one ? Cardinality.ONE_TO_ONE : Cardinality.MANY_TO_ONE,
      updateConstraint: Constraint.NONE, deleteConstraint: Constraint.NONE, color: defaultRelationshipColor,
    };
  });
  return diagram;
}

// 원본의 첫 자동 정렬 방식(dagre, 왼쪽에서 오른쪽)으로 표 위치를 정한다.
async function arrange(diagram) {
  const { tables } = await runLayout("dagre_left_to_right", { ...diagram, areas: [], settings });
  const at = new Map(tables.map(p => [p.id, p]));
  return { ...diagram, tables: diagram.tables.map(t => ({ ...t, x: at.get(t.id).x, y: at.get(t.id).y })) };
}

function bounds({ tables, relationships }) {
  const related = getRelatedFieldKeysByTable(relationships);
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const t of tables) {
    box.minX = Math.min(box.minX, t.x);
    box.minY = Math.min(box.minY, t.y);
    box.maxX = Math.max(box.maxX, t.x + getTableWidth(t));
    box.maxY = Math.max(box.maxY, t.y + getTableHeight(t, settings.showComments, related.get(t.id)));
  }
  return { ...box, width: box.maxX - box.minX + 2 * pad, height: box.maxY - box.minY + 2 * pad };
}

// 화면 폭과 실제 캔버스 높이에 맞춰 여백까지 포함한 전체 배치를 가운데 둔다.
function initialZoom(box, width, height = maxHeight) {
  return Math.min(1.25, width / box.width, height / box.height);
}

function initialView(box, size) {
  return {
    zoom: initialZoom(box, size.x, size.y),
    pan: { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 },
  };
}

function ReadOnlyDiagramContext({ diagram, children }) {
  const value = useMemo(() => {
    const ignore = () => {};
    const actions = new Proxy({ getTables: () => diagram.tables, getRelationships: () => diagram.relationships }, {
      get: (target, name) => (name in target ? target[name] : ignore),
    });
    const data = {
      tables: diagram.tables, relationships: diagram.relationships, database: DB.SQLITE, sqlHeader: "",
      tablesCount: diagram.tables.length, relationshipsCount: diagram.relationships.length,
    };
    return { actions, data: new Proxy(data, { get: (target, name) => (name in target ? target[name] : ignore) }) };
  }, [diagram]);
  return <DiagramActionsContext.Provider value={value.actions}>
    <DiagramContext.Provider value={value.data}>{children}</DiagramContext.Provider>
  </DiagramActionsContext.Provider>;
}

function Viewer({ source }) {
  const [base, setBase] = useState(source.baseIndex);
  const [moved, setMoved] = useState({});
  const diagram = useMemo(() => ({
    ...source.diagram,
    tables: source.diagram.tables.map((t, i) => ({ ...t, ...moved[t.id], color: i === base ? baseColor : defaultBlue })),
  }), [source, base, moved]);
  return <SettingsContext.Provider value={{ settings, setSettings: () => {} }}>
    <LayoutContext.Provider value={{ layout, setLayout: () => {} }}>
      <TransformContextProvider>
        <UndoRedoContextProvider>
          <SelectContextProvider>
            <AreasContextProvider>
              <NotesContextProvider>
                <TypesContextProvider>
                  <EnumsContextProvider>
                    <ViewsContextProvider>
                      <ReadOnlyDiagramContext diagram={diagram}>
                        <SaveStateContextProvider>
                          <Frame diagram={diagram} initial={source.diagram} base={base} setBase={setBase} setMoved={setMoved} />
                        </SaveStateContextProvider>
                      </ReadOnlyDiagramContext>
                    </ViewsContextProvider>
                  </EnumsContextProvider>
                </TypesContextProvider>
              </NotesContextProvider>
            </AreasContextProvider>
          </SelectContextProvider>
        </UndoRedoContextProvider>
      </TransformContextProvider>
    </LayoutContext.Provider>
  </SettingsContext.Provider>;
}

function Frame({ diagram, initial, base, setBase, setMoved }) {
  const { transform, setTransform } = useTransform();
  const foot = useRef(null);
  const view = useRef(null);
  const touched = useRef(false);
  const pointers = useRef(new Map());
  const [size, setSize] = useState({ x: 0, y: 0 });
  // 처음 배치로 높이와 처음 보기를 정한다(표를 옮겨도 관계도 높이는 그대로다).
  const box = useMemo(() => bounds(initial), [initial]);

  function reset(next = size) {
    touched.current = false;
    if (next.x > 0 && next.y > 0) setTransform(initialView(box, next));
  }
  // Home: 옮긴 표를 처음 자리로 돌리고 처음 보기로 돌아간다.
  function restore() {
    pointers.current.clear();
    setMoved({});
    reset();
  }
  function move(update) {
    touched.current = true;
    setTransform(update);
  }
  function zoomBy(factor) {
    move(prev => ({ ...prev, zoom: prev.zoom * factor }));
  }
  // 원본 ‘창 크기에 맞추기’와 같은 계산이다.
  function fit() {
    const now = bounds(diagram);
    const zoom = Math.floor(Math.min(size.x / (now.width - 2 * pad + 10), size.y / (now.height - 2 * pad + 10)) * 20) / 20;
    move({ zoom, pan: { x: (now.minX + now.maxX) / 2, y: (now.minY + now.maxY) / 2 } });
  }

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setSize({ x: Math.floor(entry.contentRect.width), y: Math.floor(entry.contentRect.height) });
    });
    observer.observe(view.current);
    return () => observer.disconnect();
  }, []);

  // 첫 배율에서 표 전체 높이가 들어가도록 높이를 알린다(최대 760px).
  useLayoutEffect(() => {
    if (!size.x) return;
    const height = Math.max(320, Math.min(maxHeight, Math.ceil(box.height * initialZoom(box, size.x))));
    const publish = () => send({ action: "height", height: height + foot.current.offsetHeight });
    const observer = new ResizeObserver(publish);
    observer.observe(foot.current);
    publish();
    return () => observer.disconnect();
  }, [size.x, box]);

  useEffect(() => {
    send({ action: "ready" });
    function receive(event) {
      if (event.source !== parent || event.origin !== location.origin || event.data?.app !== "drawdb-local") return;
      if (event.data.action === "base" && Number.isInteger(event.data.baseIndex) && diagram.tables[event.data.baseIndex]) {
        setBase(event.data.baseIndex);
      } else if (event.data.action === "reset") {
        touched.current = false;
        setMoved({});
        setSize(prev => ({ ...prev }));
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);
  useLayoutEffect(() => {
    if (!touched.current) reset();
  }, [size, initial, base]);

  // 원본 캔버스는 마우스 오른쪽·가운데 단추와 휠로만 움직인다. 읽기 전용에서는 왼쪽 끌기와 손가락으로도 움직인다.
  // 표 제목을 누르고 끌면 화면 대신 그 표만 옮긴다(배율로 나눠 손가락·마우스를 따라가게 한다).
  function down(e) {
    if (e.button !== 0 || e.target.closest("button, [role=button], .semi-popover")) return;
    const header = e.target.closest("foreignObject .font-bold");
    const index = header ? [...view.current.querySelectorAll("#diagram > foreignObject")].indexOf(header.closest("foreignObject")) : -1;
    const table = diagram.tables[index];
    if (table) {
      e.preventDefault();
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, table: { id: table.id, x: table.x, y: table.y, sx: e.clientX, sy: e.clientY } });
    } else {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
  }
  function drag(e) {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const now = { x: e.clientX, y: e.clientY };
    if (last.table) {
      touched.current = true;
      const { id, x, y, sx, sy } = last.table;
      setMoved(prev => ({ ...prev, [id]: { x: x + (now.x - sx) / transform.zoom, y: y + (now.y - sy) / transform.zoom } }));
      pointers.current.set(e.pointerId, { ...last, ...now });
      return;
    }
    const others = [...pointers.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    if (others.some(p => p.table)) return;
    if (others.length === 1) {
      const [other] = others;
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 0) zoomBy(after / before);
    } else {
      move(prev => ({ ...prev, pan: { x: prev.pan.x - (now.x - last.x) / prev.zoom, y: prev.pan.y - (now.y - last.y) / prev.zoom } }));
    }
    pointers.current.set(e.pointerId, now);
  }
  function up(e) {
    pointers.current.delete(e.pointerId);
  }
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = 80 / transform.zoom;
    const arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (arrows[e.key]) {
      e.preventDefault();
      const [dx, dy] = arrows[e.key];
      move(prev => ({ ...prev, pan: { x: prev.pan.x + dx, y: prev.pan.y + dy } }));
    } else if (e.key === "+" || e.key === "=") zoomBy(1.2);
    else if (e.key === "-") zoomBy(1 / 1.2);
    else if (e.key === "f" || e.key === "F") fit();
    else if (e.key === "Home") {
      e.preventDefault();
      restore();
    }
  }

  return <main className="drawdb-viewer">
    <div ref={view} className="drawdb-view" tabIndex={0}
      aria-label="읽기 전용 drawDB 관계도. 빈 곳을 끌거나 방향키로 이동하고, Ctrl+휠이나 두 손가락으로 확대합니다. 표 제목을 끌면 그 표를 옮기고, F 는 전체 맞춤, Home 은 처음 배치로 돌아갑니다."
      data-zoom={transform.zoom} onKeyDown={key}
      onPointerDownCapture={down} onPointerMoveCapture={drag} onPointerUpCapture={up} onPointerCancelCapture={up}
      onPointerLeave={e => e.pointerType === "mouse" && up(e)} onWheelCapture={() => { touched.current = true; }}>
      <CanvasContextProvider className="h-full w-full">
        <Canvas />
      </CanvasContextProvider>
    </div>
    <footer ref={foot}>
      drawDB · <a href="./LICENSE.txt" download>AGPL-3.0</a> · <a href="./source.tar.gz" download>원본과 수정 소스</a>
    </footer>
  </main>;
}

async function receive(event) {
  const data = event.data;
  if (event.source !== parent || event.origin !== location.origin ||
      data?.app !== "drawdb-local" || data.action !== "init" || !valid(data)) return;
  window.removeEventListener("message", receive);
  const diagram = await arrange(toDrawDB(data));
  const baseIndex = Number.isInteger(data.baseIndex) && data.tables[data.baseIndex] ? data.baseIndex : 0;
  createRoot(document.getElementById("root")).render(<Viewer source={{ diagram, baseIndex }} />);
}
if (window !== parent) window.addEventListener("message", receive);
