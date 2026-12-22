import { Component, type ReactNode } from "react";

/**
 * 예제 하나의 오류 울타리 — 예제 파일(다른 사람이 쓴다)이나 틀 묶음 받기가 던져도 그 예제 자리만 알림으로 바뀌고
 * 글과 다른 예제는 남는다. 경계가 없으면 React 가 뿌리째 내려 문서 화면 전체가 빈다.
 */
export class ExampleBoundary extends Component<{ name: string; children: ReactNode }, { error: Error | null; attempt: number }> {
  state = { error: null as Error | null, attempt: 0 };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error, attempt } = this.state;
    if (!error) return <div key={attempt} style={{ display: "contents" }}>{this.props.children}</div>;
    return (
      <div className="ex ex-missing" role="alert">
        <strong>예제를 그리지 못했습니다</strong> — <code>{this.props.name}</code>
        <p>{error.message}</p>
        <button type="button" className="ex-btn" onClick={() => this.setState({ error: null, attempt: attempt + 1 })}>다시 시도</button>
      </div>
    );
  }
}
