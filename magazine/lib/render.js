// 카드 HTML을 그림 파일로 찍는다. 글이 칸을 넘치면 조금 줄여 보고, 그래도 넘치면 문제로 알린다.
const fs = require('node:fs');
const path = require('node:path');
const { cards, story, W } = require('./cards');

const ASSETS = path.join(__dirname, '..', 'assets');
const css = () => fs.readFileSync(path.join(ASSETS, 'card.css'), 'utf8')
  .replace('url(FONT)', `url(data:font/woff2;base64,${fs.readFileSync(path.join(ASSETS, 'fonts', 'WantedSansVariable.woff2')).toString('base64')})`);

// 브라우저 안에서 실행된다
function fitAndCheck() {
  const problems = [];
  const px = (el) => parseFloat(getComputedStyle(el).fontSize);
  const lineCount = (el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));

  for (const el of document.querySelectorAll('.fit')) {
    const tooBig = () => el.scrollWidth > el.clientWidth + 1 || lineCount(el) > Number(el.dataset.lines);
    while (tooBig() && px(el) > Number(el.dataset.min)) el.style.fontSize = `${px(el) - 2}px`;
    if (tooBig()) problems.push([el.closest('.card').dataset.name, `제목이 길어요: "${el.textContent.slice(0, 24)}"`]);
  }

  for (const card of document.querySelectorAll('.card')) {
    const name = card.dataset.name;
    const boxes = [...card.querySelectorAll('.body, .text, .band')];
    const over = () => boxes.find((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1);
    let k = Number(card.dataset.grow || 1);
    card.style.setProperty('--k', k);
    while (over() && k > 0.88) card.style.setProperty('--k', (k = Math.round((k - 0.02) * 100) / 100));
    const left = over();
    if (left) problems.push([name, `글이 아래로 ${left.scrollHeight - left.clientHeight}px, 옆으로 ${left.scrollWidth - left.clientWidth}px 넘쳐요`]);

    const band = card.querySelector('.band');
    if (band) {
      const a = band.getBoundingClientRect();
      const b = band.firstElementChild.getBoundingClientRect();
      if (b.top < a.top + 24 || b.bottom > a.bottom - 24) problems.push([name, `위쪽 색 띠에서 글이 넘쳐요 (${Math.round(b.height)}px)`]);
    }

    const stops = [...card.querySelectorAll('.stop')].map((s) => s.getBoundingClientRect());
    const text = card.querySelector('h1');
    if (text) {
      const range = document.createRange();
      range.selectNodeContents(text);
      for (const a of range.getClientRects()) if (stops.some((b) => a.right > b.left - 12 && a.bottom > b.top && a.top < b.bottom)) { problems.push([name, '제목이 그림에 닿아요']); break; }
    }
    const spans = [...card.querySelectorAll('.strip span')].map((s) => { const r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect(); });
    spans.forEach((r, i) => { if (i && r.left < spans[i - 1].right + 6) problems.push([name, `노선도 이름이 겹쳐요 (${i}번째)`]); });
  }
  return problems;
}

async function render(issues, outDir) {
  const { chromium } = require('playwright');
  const style = css();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: W, height: 1350 } });
    const results = [];
    for (const issue of issues) {
      const list = [...cards(issue), { name: 'story', html: story(issue) }];
      const html = list.map((c) => c.html.replace('<section ', `<section data-name="${c.name}" `)).join('');
      await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><style>${style}</style><body>${html}</body></html>`);
      await page.evaluate(() => document.fonts.load("900 40px 'Wanted Sans'", '일곱시반').then(() => document.fonts.ready));
      const problems = await page.evaluate(fitAndCheck);

      const dir = path.join(outDir, issue.id);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const files = [];
      for (const c of list) {
        const file = `${c.name}.png`;
        await page.locator(`[data-name="${c.name}"]`).screenshot({ path: path.join(dir, file) });
        files.push(file);
      }
      results.push({ id: issue.id, dir, files, problems: problems.map(([name, what]) => `${name}: ${what}`) });
    }
    return results;
  } finally {
    await browser.close();
  }
}

// 카드를 한 장에 모아 본다 (만든 사람이 눈으로 확인하는 용도)
async function sheet({ dir, files }) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const cols = 4;
    const page = await browser.newPage({ viewport: { width: cols * 500 + 20, height: 800 } });
    const img = (f) => `<img src="data:image/png;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}" style="width:480px;display:block">`;
    await page.setContent(`<body style="margin:20px;background:#aaa;display:grid;grid-template-columns:repeat(${cols},480px);gap:20px;align-items:start">${files.map(img).join('')}</body>`);
    const out = path.join(dir, 'sheet.png');
    await page.screenshot({ path: out, fullPage: true });
    return out;
  } finally {
    await browser.close();
  }
}

module.exports = { render, sheet };
