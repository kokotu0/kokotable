/**
 * click-all.mjs 가 페이지 안에 심는 자 — 예제 하나만 띄우고, 누를 것을 찾고, 화면을 잰다.
 * Playwright 가 함수째 옮겨 심으므로 바깥 것을 쓰지 않는다.
 */
export function installProbe(exampleName) {
  // 글 하나에 예제가 여럿이면 보고 있는 것만 띄운다 — 다른 예제의 요청이 기다림을 늘린다
  const query = Element.prototype.querySelectorAll;
  Element.prototype.querySelectorAll = function (selector) {
    const found = query.call(this, selector);
    return selector === ".ex-mount[data-example]" ? Array.from(found).filter((el) => el.dataset.example === exampleName) : found;
  };

  const $$ = (selector, root = document) => Array.from(root === document ? document.querySelectorAll(selector) : query.call(root, selector));
  const S = window.__sweep = { requests: 0, pending: 0, last: performance.now(), clip: 0 };
  const touch = () => { S.last = performance.now(); };
  const realFetch = window.fetch;
  window.fetch = (...input) => {
    S.requests++; S.pending++; touch();
    return realFetch(...input).finally(() => { S.pending--; touch(); });
  };
  document.addEventListener("copy", () => S.clip++);
  if (navigator.clipboard) {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = (text) => { S.clip++; return write(text); };
  }
  new MutationObserver(touch).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });

  /** 요청이 끝나고 화면이 잠잠해질 때까지 */
  S.quiet = async (still = 70, limit = 8000) => {
    const until = performance.now() + limit;
    touch();
    // 여닫는 움직임이 끝나야 다음 것을 누를 수 있다. 끝없이 도는 표시는 기다리지 않는다
    const moving = () => document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity);
    while (performance.now() < until && (S.pending > 0 || performance.now() - S.last < still || moving())) await new Promise((r) => setTimeout(r, 20));
  };
  S.root = () => {
    const el = document.querySelector(`section.ex[data-example="${exampleName}"]`) ?? document.querySelector(`.ex-mount[data-example="${exampleName}"]`);
    el?.setAttribute("data-sweep-root", "");
    return el;
  };
  S.ready = () => {
    const root = S.root();
    root?.scrollIntoView({ block: "start", behavior: "instant" });
    return !!root && S.pending === 0 && !!root.querySelector("table tbody tr, [data-koko-pivot-chart], .recharts-surface, [data-koko-card], [class*=\"--card-xs\"], .ex-missing, .exf-details");
  };
  S.forget = () => {
    for (const key of Object.keys(localStorage)) if (key !== "koko-demo-settings") localStorage.removeItem(key);
    sessionStorage.clear();
  };

  // ── 찾기 ──

  const seen = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !el.closest("[inert]") && el.getClientRects().length > 0
    && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
  const text = (el) => (el.innerText ?? el.textContent ?? "").replace(/\s+/g, " ").trim();
  const nameOf = (el) => (el.getAttribute("aria-label") || (el.labels?.[0] && text(el.labels[0])) || text(el) || el.title || el.placeholder || el.id || "이름 없음").slice(0, 60);
  /** 열려 있는 팝오버 · 메뉴 · 창 — 뒤의 것이 위에 있다 */
  S.layers = () => {
    const found = $$('[data-radix-popper-content-wrapper] > *, [data-slot="dialog-content"], .MuiPopover-paper, .MuiDialog-paper, .mantine-Popover-dropdown, .mantine-Combobox-dropdown, .mantine-Select-dropdown, [role="dialog"]:not(.exf-view), [role="menu"], [role="listbox"]')
      .filter((el) => seen(el) && !el.closest("[data-sweep-ignore]"));
    return found.filter((el) => !found.some((other) => other !== el && other.contains(el)));
  };
  const AREAS = {
    frame: () => $$(".ex-head, .ld-example-tabs", S.root()),
    options: () => $$(".exf-opts", S.root()),
    filters: () => $$(".koko-filter", S.root()).length ? $$(".koko-filter", S.root()) : $$("[data-koko-filter-stack], .koko-search-bar", S.root()),
    paging: () => $$(".koko-pagination", S.root()),
    rows: () => $$("table", S.root()).flatMap((table) => $$("tbody tr", table).filter(seen).slice(0, 3)),
    toolbar: () => [S.root()],
  };
  const CONTROL = 'button, input, select, textarea, summary, [role="button"], [role="menuitem"], [role="option"], [role="tab"], [role="switch"], [role="combobox"], [role="checkbox"], [role="radio"], [role="treeitem"], [cmdk-item]';
  const SAMPLE = { number: "12", date: "2026-03-05", time: "13:45", "datetime-local": "2026-03-05T13:45", month: "2026-03", color: "#336699", email: "a@b.kr", url: "https://a.kr" };

  function raw(where, depth) {
    const scopes = where ? AREAS[where]() : S.layers().slice(depth - 1).slice(-1);
    const found = [...new Set(scopes.flatMap((scope) => $$(CONTROL, scope)))].filter((el) => {
      if (!seen(el) || el.type === "file" || el.type === "hidden" || el.closest("a[href]") || el.getAttribute("aria-hidden") === "true") return false;
      if (el.parentElement.closest(CONTROL) && !el.matches("input")) return false;
      if (where === "toolbar" && el.closest("thead, tbody, tfoot, .koko-filter, .koko-pagination, .exf-opts, .ex-head, .ld-example-tabs, .ex-panel, .ld-example-code, .koko-resize-handle")) return false;
      // MUI 고르기가 값을 담아 두는 숨은 input · Tab 으로만 나타나는 건너뛰기 버튼
      return !el.matches(".MuiSelect-nativeInput, .docs-skip-example");
    });
    const count = new Map();
    return found.map((el) => {
      const kind = el.matches("select") ? "native-select"
        : el.matches("input[type=range]") ? "range"
        : el.matches('input[type=checkbox], input[type=radio], [role="switch"], [role="checkbox"], [role="radio"]') ? "toggle"
        : el.matches("input, textarea") && !el.readOnly && !el.matches('[role="combobox"][aria-haspopup="listbox"][readonly]') ? "text" : "press";
      const label = `${el.getAttribute("role") ?? el.localName}:${nameOf(el)}`;
      const nth = count.get(label) ?? 0;
      count.set(label, nth + 1);
      return { el, kind, label, key: `${label}#${nth}`, like: el.getAttribute("role") === "option" ? "option" : label.replace(/\d+/g, "#") };
    });
  }
  S.controls = (where, depth) => raw(where, depth).map(({ el, kind, label, key, like }) => ({
    kind, label, key, like,
    disabled: !!el.disabled || el.getAttribute("aria-disabled") === "true" || el.hasAttribute("data-disabled"),
    radio: el.type === "radio" || el.getAttribute("role") === "radio",
    // 이미 고른 것을 다시 누르거나 읽기만 하는 칸이면 아무 일이 없어도 된다
    idle: (el.readOnly && !el.hasAttribute("aria-haspopup")) || ["aria-current", "aria-pressed", "aria-selected"].some((a) => el.hasAttribute(a) && el.getAttribute(a) !== "false"),
    sample: SAMPLE[el.type] ?? (el.inputMode === "numeric" || el.inputMode === "decimal" ? "12" : "가"),
    options: el.matches("select") ? Array.from(el.options, (o, i) => i).filter((i) => i !== el.selectedIndex && !el.options[i].disabled).slice(0, 12).concat(el.selectedIndex) : undefined,
  }));
  S.find = (where, depth, key) => raw(where, depth).find((c) => c.key === key)?.el ?? null;

  // ── 셀과 헤더 ──

  const bodyRow = () => $$("tbody tr[data-row-id]", S.root()).find((tr) => seen(tr) && tr.querySelector("td[data-column-id]") && !tr.classList.contains("koko-detail-row"));
  S.cells = () => { const row = bodyRow(); return row ? $$("td[data-column-id]", row) : []; };
  const EDITOR = 'input:not([type=hidden]), select, textarea, [role="combobox"], [role="switch"], button[aria-pressed]';
  S.editor = (index) => {
    const cell = S.cells()[index];
    if (!cell) return null;
    const open = cell.classList.contains("koko-editing");
    return open ? $$(EDITOR, cell).find(seen) ?? null : null;
  };
  S.cellInfo = (index) => {
    const cell = S.cells()[index];
    if (!cell) return null;
    const editor = S.editor(index);
    const box = cell.getBoundingClientRect();
    return {
      column: cell.dataset.columnId, text: text(cell), width: box.width, height: box.height,
      invalid: cell.getAttribute("aria-invalid") === "true",
      editable: cell.tabIndex === 0 || cell.classList.contains("cursor-text"),
      display: !!cell.dataset.columnId.startsWith("__") || cell.dataset.columnId.startsWith("koko-"),
      editor: editor && {
        kind: editor.matches('[role="switch"], input[type=checkbox]') ? "switch"
          : editor.matches('select, [role="combobox"], button') ? "choice" : "text",
        type: editor.type ?? "", value: editor.value ?? "", sample: SAMPLE[editor.type] ?? "가나다",
      },
    };
  };
  /** 고르기 편집 — 칩은 지금 값이 아닌 것을 누르고, 목록은 연다 */
  S.pickOther = (index) => {
    const cell = S.cells()[index];
    const editor = S.editor(index);
    if (editor.matches("select")) {
      const other = Array.from(editor.options).find((o) => !o.selected && !o.disabled);
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(editor, other.value);
      editor.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (editor.matches("button[aria-pressed]")) $$("button[aria-pressed=false]", cell)[0]?.click();
    else {
      editor.focus();
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
        editor.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" }));
      }
    }
  };
  S.heads = () => {
    const ids = new Map();
    for (const th of $$("thead th[data-column-id]", S.root()).filter(seen)) if (th.colSpan === 1) ids.set(th.dataset.columnId, th);
    return Array.from(ids, ([id, th]) => ({
      id, sortable: !!th.querySelector(".koko-header-sort"), menu: !!th.querySelector(".koko-column-menu-button"),
      resizable: !!th.querySelector(".koko-resize-handle"),
      // 그룹 기준인 열은 그룹 막대가 순서를 정해 끌어도 자리를 바꾸지 않는다
      draggable: th.draggable && !th.querySelector("[data-grouped-indicator]"), pinned: th.style.left ? "left" : th.style.right ? "right" : "",
    }));
  };

  // ── 재기 ──

  /** 화면이 달라졌는가 — 예제 · 떠 있는 것 · 입력값 · 주소 · 요청 · 스크롤 */
  S.signature = () => {
    const root = S.root();
    const parts = [root.outerHTML, ...S.layers().map((el) => el.outerHTML), location.href, S.requests, S.clip, Math.round(scrollY),
      ...$$("input, select, textarea").map((el) => `${el.value}${el.checked}`), document.activeElement?.closest("td,th,[data-sweep-root]")?.localName];
    let hash = 7;
    for (const char of parts.join("\u0001")) hash = (hash * 31 + char.charCodeAt(0)) | 0;
    return `${hash}`;
  };

  const pen = document.createElement("canvas").getContext("2d");
  const measure = (el, words) => {
    const style = getComputedStyle(el);
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    pen.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    return pen.measureText(words).width;
  };
  const inner = (el) => { const s = getComputedStyle(el); return el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); };
  const px = Math.round;
  const place = (el) => {
    const cell = el.closest("td[data-column-id], th[data-column-id]");
    return cell ? `${cell.localName} ${cell.dataset.columnId}` : el.closest(".koko-filter") ? "필터" : el.closest(".koko-pagination") ? "페이지" : el.closest(".exf-opts") ? "컨트롤" : el.closest("[data-sweep-root]") ? "예제" : "떠 있는 창";
  };
  // 배지처럼 모서리에 얹은 것과 아이콘은 그 요소의 글이 아니다
  const words = (el) => {
    const found = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (n) => n.nodeType === 1 && (n.localName === "svg" || ["absolute", "fixed"].includes(getComputedStyle(n).position)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    while (walk.nextNode()) {
      if (walk.currentNode.nodeType !== 3 || !walk.currentNode.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      found.push(...Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1));
    }
    return found;
  };
  const clipper = (el) => {
    let box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const style = getComputedStyle(p);
      if (style.overflowX === "visible" && style.overflowY === "visible") { if (style.position === "fixed") break; continue; }
      const r = p.getBoundingClientRect();
      box = { left: Math.max(box.left, r.left), top: Math.max(box.top, r.top), right: Math.min(box.right, r.right), bottom: Math.min(box.bottom, r.bottom) };
      if (style.position === "fixed") break;
    }
    return box;
  };
  /** 그 말을 다른 길로 읽을 수 있는가 — title · aria-label 이 그 글을 담고 있다 */
  const readable = (el) => {
    const full = text(el);
    // 셀과 헤더는 마우스를 올릴 때 title 을 단다
    el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    for (let p = el; p && p !== S.root(); p = p.parentElement) {
      for (const a of ["title", "aria-label"]) if (p.getAttribute(a)?.includes(full.slice(0, 40))) return true;
      if (p.matches("td, th, button, [role=option], [role=menuitem]")) break;
    }
    return false;
  };

  S.audit = () => {
    const out = [];
    const add = (kind, detail) => out.push({ kind, detail });
    const root = S.root();
    const layers = S.layers();
    const top = layers.at(-1);
    const scopes = layers.length ? layers : $$(".ex-head, .ld-example-tabs, .exf-opts, .ld-example-live, .ld-example-code, .ex-panel", root).length
      ? $$(".ex-head, .ld-example-tabs, .exf-opts, .ld-example-live, .ld-example-code, .ex-panel", root) : [root];
    const all = scopes.flatMap((scope) => [scope, ...$$("*", scope)]).filter((el) => el instanceof HTMLElement && seen(el));

    for (const box of $$(".ex-missing, .ex-alert, .koko-error-state", root).filter(seen)) add("error-box", text(box).slice(0, 160));
    if (document.documentElement.scrollWidth > innerWidth + 1) add("page-scroll-x", `페이지가 ${document.documentElement.scrollWidth - innerWidth}px 가로로 넘침`);

    const controls = all.filter((el) => el.matches(CONTROL) && !el.matches(".MuiSelect-nativeInput") && el.getAttribute("aria-hidden") !== "true");
    for (const el of controls) {
      const box = el.getBoundingClientRect();
      const name = `${place(el)} ${el.localName}${el.type && el.localName === "input" ? `[${el.type}]` : ""} "${nameOf(el)}"`;
      if (el.matches("input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=hidden], [type=color]), textarea")) {
        const min = { date: 105, time: 80, "datetime-local": 165 }[el.type] ?? 44;
        if (box.width < min) add("squashed", `${name} 폭 ${px(box.width)}px`);
        const shown = el.value || el.placeholder;
        const room = inner(el);
        if (!el.value && el.placeholder && measure(el, shown) > room + 1) add("placeholder-cut", `${name} '${shown}' ${px(measure(el, shown))}px 가 ${px(room)}px 안에`);
        if (el.value && (el.type === "number" || el.inputMode === "numeric") && measure(el, shown) > room + 1) add("value-cut", `${name} 숫자가 ${px(room)}px 안에서 잘림`);
        if (el.localName === "input" && el.clientHeight < parseFloat(getComputedStyle(el).fontSize)) add("squashed", `${name} 높이 ${el.clientHeight}px`);
      } else if (el.matches("select")) {
        const chosen = el.selectedOptions[0]?.textContent ?? "";
        if (measure(el, chosen) > inner(el) + 1) add("value-cut", `${name} '${chosen}' 이 ${px(inner(el))}px 안에서 잘림`);
      } else if (!el.matches("input")) {
        const rects = words(el);
        const label = text(el);
        if (label && rects.length) {
          if (rects.some((r) => r.right > box.right + 1.5 || r.left < box.left - 1.5) && !$$("*", el).some((c) => getComputedStyle(c).textOverflow === "ellipsis") && getComputedStyle(el).textOverflow !== "ellipsis") add("text-overflow", `${name} 글자가 버튼 밖으로`);
          // 앞 줄 아래에서 시작하는 글자가 있으면 줄이 바뀐 것
          const wraps = rects.some((r) => rects.some((q) => r.top >= q.bottom - 2));
          if (el.matches("button, [role=button], [role=tab]") && label.length <= 14 && !label.includes("\n") && wraps && !el.querySelector("div, p, small, br")) add("button-wrap", `${name} ${px(box.width)}×${px(box.height)}`);
        }
        if ((box.width < 14 || box.height < 14) && !el.matches("[role=option]")) add("tiny", `${name} ${px(box.width)}×${px(box.height)}px`);
      }
      // 가려졌는가 — 보이는 자리 안에 가운데가 있을 때만
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const clip = clipper(el);
      if ((top ? top.contains(el) : !el.closest("table")) && x > clip.left && x < clip.right && y > clip.top && y < clip.bottom) {
        const hit = document.elementFromPoint(x, y);
        if (hit && !el.contains(hit) && !hit.contains(el) && !hit.closest("label")?.contains(el) && !(el.labels && Array.from(el.labels).some((l) => l.contains(hit))) && !$$("*", el.parentElement).includes(hit) && !hit.closest("header, .docs-nav, nav.site")) add("covered", `${name} 위에 ${hit.localName}.${String(hit.className).slice(0, 40)}`);
      }
    }
    // 서로 겹친 컨트롤 — 스크롤에 가려진 부분은 빼고 본다
    const shown = (el) => {
      const [r, c] = [el.getBoundingClientRect(), clipper(el)];
      return { left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) };
    };
    const pinned = (el) => { const td = el.closest("td"); return !!td && getComputedStyle(td).position === "sticky"; };
    const flat = controls.filter((el) => (top ? top.contains(el) : !el.closest("thead")) && !el.closest("[role=listbox], [role=tree]"));
    for (let i = 0; i < flat.length && flat.length < 250; i++) for (let j = i + 1; j < flat.length; j++) {
      const [a, b] = [flat[i], flat[j]];
      if (a.contains(b) || b.contains(a) || (a.matches("input") !== b.matches("input"))) continue;
      if (pinned(a) !== pinned(b)) continue; // 고정한 열 밑으로 밀려 들어간 것
      const [p, q] = [shown(a), shown(b)];
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 4 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 4) add("overlap", `${place(a)} "${nameOf(a)}" 와 "${nameOf(b)}"`);
    }
    // 잘린 글자
    for (const el of all) {
      const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own || el.matches("input, select, textarea, pre, code, option")) continue;
      const style = getComputedStyle(el);
      let box = el;
      for (let p = el; p && scopes.some((s) => s.contains(p)); p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") { box = p; break; }
      const bs = getComputedStyle(box);
      if (!["hidden", "clip"].includes(bs.overflowX) || style.clip !== "auto" || el.closest(".sr-only")) continue;
      const wide = words(el).reduce((m, r) => Math.max(m, r.right), 0) - box.getBoundingClientRect().right;
      const cut = box === el ? el.scrollWidth - el.clientWidth : wide;
      if (cut <= 1.5) continue;
      const what = `${place(el)} '${text(el).slice(0, 24)}' ${px(cut)}px`;
      const dots = bs.textOverflow === "ellipsis" || style.textOverflow === "ellipsis";
      if (!dots) add("text-cut", what);
      else if (!readable(el)) add("ellipsis-only", what);
    }
    // 셀의 글이 옆 셀의 글과 겹쳤는가 — 그룹 이름처럼 빈 옆 셀로 이어지는 것과 고정한 열 밑으로 밀려 들어간 것은 괜찮다
    for (const td of all) {
      if (!td.matches("td[data-column-id]") || getComputedStyle(td).overflowX !== "visible") continue;
      const [mine, next] = [words(td), td.nextElementSibling ? words(td.nextElementSibling) : []];
      if (!mine.length || !next.length || [td, td.nextElementSibling].some((el) => getComputedStyle(el).position === "sticky")) continue;
      const over = Math.max(...mine.map((r) => r.right)) - Math.min(...next.map((r) => r.left));
      if (over > 1) add("cell-overflow", `${place(td)} 의 글이 옆 셀로 ${px(over)}px`);
    }
    // 떠 있는 것의 자리
    for (const el of layers) {
      const r = el.getBoundingClientRect();
      const name = `${el.getAttribute("role") ?? el.localName} "${nameOf(el).slice(0, 30)}"`;
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) add("offscreen", `${name} ${px(r.left)},${px(r.top)}–${px(r.right)},${px(r.bottom)} (화면 ${innerWidth}×${innerHeight})`);
      if (el.scrollWidth > el.clientWidth + 1) add("layer-scroll-x", `${name} 가로로 ${el.scrollWidth - el.clientWidth}px 넘침`);
      if (el === top) for (const [x, y] of [[r.left + 6, r.top + 6], [r.right - 6, r.top + 6], [r.left + 6, r.bottom - 6], [r.right - 6, r.bottom - 6], [(r.left + r.right) / 2, (r.top + r.bottom) / 2]]) {
        const hit = document.elementFromPoint(x, y);
        if (hit && x > 0 && y > 0 && x < innerWidth && y < innerHeight && !el.contains(hit) && !hit.contains(el)) { add("covered", `${name} 위에 ${hit.localName}.${String(hit.className).slice(0, 40)}`); break; }
      }
    }
    return out;
  };

  /** 키보드로 옮겨 갔을 때 어디에 있는지 보이는가 — 초점 앞뒤의 테두리 · 그림자 · 바탕을 견준다 */
  S.focusMarks = async () => {
    const found = [];
    const tried = new Set();
    const look = (el) => {
      const parts = [];
      for (let p = el, i = 0; p && i < 4; p = p.parentElement, i++) {
        const s = getComputedStyle(p);
        parts.push(s.outlineStyle === "none" ? "" : s.outline, s.boxShadow, s.borderColor, s.backgroundColor, s.textDecorationLine);
      }
      return parts.join("|");
    };
    for (const el of [...new Set([...$$(`${CONTROL}, [tabindex="0"]`, S.root())])].filter((e) => seen(e) && !e.disabled && e.tabIndex >= 0)) {
      const like = `${place(el)} ${el.localName} ${el.className} ${el.getAttribute("role")}`;
      if (tried.has(like)) continue;
      tried.add(like);
      document.activeElement?.blur?.();
      const before = look(el);
      el.focus({ focusVisible: true, preventScroll: true });
      if (document.activeElement !== el) continue;
      await new Promise((r) => setTimeout(r, 60));
      if (look(el) === before) found.push(`${place(el)} ${el.localName} "${nameOf(el)}"`);
    }
    document.activeElement?.blur?.();
    return found;
  };

  /** 사진에 담을 곳 — 예제와 떠 있는 것을 함께 */
  S.shotArea = () => {
    const boxes = [S.root(), ...S.layers()].map((el) => el.getBoundingClientRect());
    const left = Math.max(0, Math.min(...boxes.map((b) => b.left)) - 4);
    const upper = Math.max(0, Math.min(...boxes.map((b) => b.top)) - 4);
    return { x: left, y: upper, width: Math.min(innerWidth, Math.max(...boxes.map((b) => b.right)) + 4) - left, height: Math.max(40, Math.min(innerHeight, Math.max(...boxes.map((b) => b.bottom)) + 4) - upper) };
  };
}
