import { DemoSettings } from "./DemoSettings";
import { NPM, REPO, STORYBOOK, docHref } from "./links";
import { useDemoSettings } from "./siteMode";

function DemoTools() {
  const { renderer } = useDemoSettings();
  return (
    <div className="demo-tools" data-renderer={renderer} role="group" aria-label="데모 도구">
      <DemoSettings />
    </div>
  );
}

export function Nav() {
  const primaryLinks = (
    <>
      <a href={docHref("getting-started")}>시작하기</a>
      <a href={docHref("README")}>문서</a>
    </>
  );
  const moreLinks = (
    <>
      <a href="#demo">데모</a>
      <a href={STORYBOOK}>Storybook</a>
      <a href={NPM} target="_blank" rel="noreferrer">npm</a>
      <a href={REPO} target="_blank" rel="noreferrer" className="gh">GitHub</a>
    </>
  );
  return (
    <>
      <nav aria-label="사이트">
        <div className="nav-primary">{primaryLinks}</div>
        <div className="nav-wide">{moreLinks}</div>
        <details
          className="nav-more"
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.currentTarget.open = false;
            e.currentTarget.querySelector("summary")?.focus();
          }}
        >
          <summary aria-label="사이트 메뉴">⋯</summary>
          <div className="nav-more-menu" onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}>
            <div className="nav-narrow">{primaryLinks}</div>
            {moreLinks}
          </div>
        </details>
      </nav>
      <DemoTools />
    </>
  );
}
