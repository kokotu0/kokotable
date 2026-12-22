/**
 * `fill-height-check.sh` 가 부르는 측정 — 인자는 정적 Storybook 의 주소.
 * 이야기 '묶음 머리' 의 표 스크롤 상자가 화면 안에 들고, 페이지 자체는 스크롤하지 않아야 통과한다.
 */
import { chromium } from "playwright";

const base = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function storyIds() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${base}/index.json`);
      if (res.ok) {
        const index = await res.json();
        return Object.values(index.entries).filter((e) => e.type === "story" && e.title === "묶음 머리");
      }
    } catch { /* 서버가 아직 안 떴다 */ }
    await sleep(500);
  }
  throw new Error("Storybook index.json 을 받지 못했다");
}

const stories = await storyIds();
if (stories.length === 0) {
  console.error("이야기 '묶음 머리' 가 index.json 에 없다");
  process.exit(1);
}

const browser = await chromium.launch();
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  for (const story of stories) {
    await page.goto(`${base}/iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story`);
    await page.waitForSelector(".MuiTableContainer-root tbody tr", { timeout: 60_000 });
    await sleep(300);
    const m = await page.evaluate(() => {
      const box = document.querySelector(".MuiTableContainer-root");
      const r = box.getBoundingClientRect();
      const doc = document.scrollingElement ?? document.documentElement;
      return {
        viewport: window.innerHeight,
        pageScrollHeight: doc.scrollHeight,
        boxTop: Math.round(r.top),
        boxBottom: Math.round(r.bottom),
        boxClientHeight: box.clientHeight,
        boxScrollHeight: box.scrollHeight,
      };
    });
    const overflowsViewport = m.boxBottom > m.viewport + 1;
    const pageScrolls = m.pageScrollHeight > m.viewport + 1;
    const bad = overflowsViewport || pageScrolls;
    failed ||= bad;
    console.log(
      `${bad ? "FAIL" : "ok  "} ${story.id}: 화면 ${m.viewport}, 페이지 ${m.pageScrollHeight}, ` +
        `스크롤 상자 ${m.boxTop}–${m.boxBottom} (보이는 ${m.boxClientHeight} / 내용 ${m.boxScrollHeight})` +
        (overflowsViewport ? " — 스크롤 상자가 화면 밖으로" : "") +
        (pageScrolls ? " — 페이지가 스크롤함" : ""),
    );
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
