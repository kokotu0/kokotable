'use client';
import { Component, type ReactNode } from "react";
import type { GroupPath } from "../../../../core/src/grouping/grouping";
import { warnOnce } from "../../../../core/src/utils/warnOnce";

/** React · JSON 이 아무 객체에서나 읽어 보는 이름 — 앱이 읽은 칸이 아니다 */
const PROBED = new Set(["$$typeof", "toJSON", "then"]);

interface Field { keys: string[]; value: unknown }

/**
 * 묶은 열의 값만 있는 행. `customer.grade` 로 묶었으면 `row.customer.grade` 로 읽힌다.
 * 없는 칸을 읽으면 `missed` 에 적는다 — 그 값으로 그린 이름은 틀렸거나 비었다.
 */
export function groupedRow(path: GroupPath, missed: Set<string>): object {
  const view = (fields: Field[], prefix: string): object => {
    const target: Record<string, unknown> = {};
    for (const { keys: [name] } of fields) {
      const own = fields.filter((field) => field.keys[0] === name);
      const leaf = own.find((field) => field.keys.length === 1);
      target[name!] = leaf ? leaf.value
        : view(own.map((field) => ({ keys: field.keys.slice(1), value: field.value })), `${prefix}${name}.`);
    }
    return new Proxy(target, {
      get(from, key, receiver) {
        if (typeof key === "string" && !(key in from) && !PROBED.has(key)) missed.add(prefix + key);
        return Reflect.get(from, key, receiver);
      },
    });
  };
  return view(path.map(({ key, value }) => ({ keys: key.split("."), value })), "");
}

interface GroupNameProps {
  columnId: string;
  /** 열의 `cell` — 바뀌면 물러선 이름을 버리고 다시 그려 본다 */
  source: unknown;
  /** 열의 `cell` 을 부른다 */
  draw: () => ReactNode;
  /** `draw` 가 읽었지만 그룹에는 없는 칸 */
  missed: Set<string>;
  /** 이름과 형식만 적용한 글자 */
  fallback: string;
}

const warn = ({ columnId, missed }: GroupNameProps) => warnOnce(
  `"${columnId}" 열의 cell 로 그룹 이름을 그릴 수 없어 값을 그대로 보입니다. 그룹에는 묶은 열의 값만 있는데 `
  + `${missed.size > 0 ? `row.${[...missed].join(", row.")} 칸을 읽었습니다` : "빈 내용이 나왔거나 오류가 났습니다"}. `
  + "cell 에서 value 나 renderedValue 로 그리거나, renderGroupValue 로 그룹 이름을 따로 그리세요.");

/** 열의 `cell` 을 한 번 부른다 — 컴포넌트라서 `cell` 이 훅을 써도 된다 */
function Drawn(props: GroupNameProps): ReactNode {
  let content: ReactNode;
  try {
    content = props.draw();
  } catch (error) {
    // 없는 칸 아래를 읽었거나(`row.customer.name`) 행 인스턴스를 요구하는 렌더러. 그 밖의 오류와 Suspense 는 넘긴다
    if (props.missed.size === 0 && !(error instanceof TypeError)) throw error;
  }
  if (props.missed.size === 0 && content !== undefined && content !== null && content !== "" && typeof content !== "boolean") return content;
  warn(props);
  return props.fallback;
}

/**
 * 그룹 이름 — 열의 `cell` 로 그리되, 그룹에 없는 칸을 읽었으면 값의 글자로 바꾼다.
 * `cell` 이 돌려준 컴포넌트는 나중에 그려지므로, 그 안에서 읽은 것은 화면에 나오기 전(커밋 때) 확인하고 오류는 여기서 잡는다.
 */
export class GroupName extends Component<GroupNameProps, { failed: boolean; source: unknown; version: number }> {
  override state = { failed: false, source: this.props.source, version: 0 };

  static getDerivedStateFromProps(props: GroupNameProps, state: { source: unknown; version: number }) {
    return props.source === state.source ? null : { failed: false, source: props.source, version: state.version + 1 };
  }

  static getDerivedStateFromError() { return { failed: true }; }

  override componentDidCatch() { warn(this.props); }
  override componentDidMount() { this.check(); }
  override componentDidUpdate() { this.check(); }

  check() {
    if (this.state.failed || this.props.missed.size === 0) return;
    warn(this.props);
    this.setState({ failed: true });
  }

  override render() { return this.state.failed ? this.props.fallback : <Drawn key={this.state.version} {...this.props} />; }
}
