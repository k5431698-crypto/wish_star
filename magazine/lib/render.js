// 카드 HTML을 그림 파일로 찍는다. 글이 칸을 넘치면 조금 줄여 보고, 그래도 넘치면 문제로 알린다.
const fs = require('node:fs');
const path = require('node:path');
const { cards, story, W, STORY_H } = require('./cards');
const { PHOTOS, find, credit, label, used } = require('./photos');

const ASSETS = path.join(__dirname, '..', 'assets');
const base64 = (file) => fs.readFileSync(file).toString('base64');
const css = () => fs.readFileSync(path.join(ASSETS, 'card.css'), 'utf8')
  .replace(/url\(([\w-]+\.woff2)\)/g, (_, font) => `url(data:font/woff2;base64,${base64(path.join(ASSETS, 'fonts', font))})`);

// 글에 쓰인 사진을 사진첩에서 꺼낸다
function photosOf(issue, dir) {
  const out = {};
  const lost = [];
  for (const { name } of used(issue)) {
    const p = find(name, dir);
    if (p) out[name] = { src: `data:image/jpeg;base64,${base64(p.path)}`, light: p.light, dark: p.dark, focus: p.focus, at: p.at, kind: p.kind, credit: credit(p), label: label(p) };
    else lost.push(name);
  }
  return { photos: out, lost: [...new Set(lost)] };
}

// 브라우저 안에서 실행된다
function fitAndCheck() {
  const problems = [];
  const px = (el) => parseFloat(getComputedStyle(el).fontSize);
  const lineCount = (el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));

  for (const el of document.querySelectorAll('.fit')) {
    const textHeight = () => { const r = document.createRange(); r.selectNodeContents(el); return Math.round(r.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)); };
    const count = () => (el.closest('.poster') ? textHeight() : lineCount(el)); // 포스터의 제목 칸은 글보다 크다
    const tooBig = () => el.scrollWidth > el.clientWidth + 1 || count() > Number(el.dataset.lines);
    while (tooBig() && px(el) > Number(el.dataset.min)) el.style.fontSize = `${px(el) - 2}px`;
    if (tooBig()) problems.push([el.closest('.card').dataset.name, `제목이 길어요: "${el.textContent.slice(0, 24)}"`]);
  }

  // 표지의 그늘은 제목 자리를 따라간다
  for (const card of document.querySelectorAll('.cover')) {
    const [c, h] = [card.getBoundingClientRect(), card.querySelector('h1').getBoundingClientRect()];
    card.style.setProperty('--edge', `${Math.round((card.classList.contains('top') ? h.bottom : h.top) - c.top)}px`);
  }

  for (const card of document.querySelectorAll('.card')) {
    const name = card.dataset.name;
    const boxes = [card, ...card.querySelectorAll('.body, .text, .poster')].filter((b) => b !== card || card.classList.contains('place'));
    const over = () => boxes.find((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1);
    let k = Number(card.dataset.grow || 1);
    card.style.setProperty('--k', k);
    const shrink = (to) => { while (over() && k > to) card.style.setProperty('--k', (k = Math.round((k - 0.02) * 100) / 100)); };
    shrink(1);
    const title = card.querySelector('.poster h2'); // 포스터 이름은 커서, 본문을 줄이기 전에 먼저 줄인다
    while (title && over() && px(title) > 130) title.style.fontSize = `${px(title) - 4}px`;
    shrink(0.88);
    // 요일표의 시각은 칸 안에 한 줄로 들어가야 한다. 이름 칸이 넓으면 모든 시각을 같은 크기로 줄인다
    const times = [...card.querySelectorAll('.week .yes')];
    const wide = () => times.some((td) => { const r = document.createRange(); r.selectNodeContents(td); return r.getBoundingClientRect().width > td.clientWidth - 8; });
    while (wide() && px(times[0]) > 26) { const to = `${px(times[0]) - 1}px`; for (const td of times) td.style.fontSize = to; }
    if (wide()) problems.push([name, '요일표의 시각이 칸보다 넓어요. 장소의 short를 줄이세요']);
    const left = over();
    if (left) problems.push([name, `글이 아래로 ${left.scrollHeight - left.clientHeight}px, 옆으로 ${left.scrollWidth - left.clientWidth}px 넘쳐요`]);
  }
  return problems;
}

// 카드를 한 장만 화면에 띄운다
const alone = (page, name) => page.evaluate((name) => {
  for (const c of document.querySelectorAll('.card')) c.style.display = c.dataset.name === name ? '' : 'none';
  return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}, name);

// 표지 글자 뒤의 사진만 찍어서 글자색과 얼마나 갈리는지 잰다
async function legible(page, name) {
  await alone(page, name);
  const card = page.locator(`[data-name="${name}"]`);
  const spots = await card.evaluate((el) => {
    const at = el.getBoundingClientRect();
    return [...el.querySelectorAll('h1, .sub')].flatMap((t) => {
      const range = document.createRange();
      range.selectNodeContents(t);
      const rects = [...range.getClientRects()].map((r) => ({ what: t.tagName === 'H1' ? '제목' : '설명', need: t.tagName === 'H1' ? 3 : 4, colour: getComputedStyle(t).color, x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height }));
      t.style.visibility = 'hidden';
      return rects;
    });
  });
  const shot = (await card.screenshot({ type: 'png' })).toString('base64');
  const bad = await page.evaluate(async ({ shot, spots }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${shot}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [img.width / 4, img.height / 4];
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const shine = (rgb) => { const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const out = [];
    for (const s of spots) {
      const ink = shine(s.colour.match(/[\d.]+/g).slice(0, 3).map(Number));
      const { data } = ctx.getImageData(s.x / 4, s.y / 4, Math.max(1, s.w / 4), Math.max(1, s.h / 4));
      const ratios = [];
      for (let i = 0; i < data.length; i += 4) { const y = shine([data[i], data[i + 1], data[i + 2]]); ratios.push((Math.max(ink, y) + 0.05) / (Math.min(ink, y) + 0.05)); }
      const low = ratios.sort((a, b) => a - b)[Math.floor(ratios.length * 0.1)]; // 가장 안 보이는 자리
      if (low < s.need) out.push([s.what, low]);
    }
    return out;
  }, { shot, spots });
  await card.evaluate((el) => { for (const t of el.querySelectorAll('h1, .sub')) t.style.visibility = ''; });
  const worst = {};
  for (const [what, low] of bad) worst[what] = Math.min(worst[what] || 99, low);
  return Object.entries(worst).map(([what, low]) => [name, `${what} 뒤가 비슷한 밝기라 글자가 잘 안 보여요 (${low.toFixed(1)}:1). cover.at이나 cover.focus를 바꾸거나 다른 사진을 고르세요`]);
}

// 컴퓨터가 바쁘면 덜 그려진 화면이 찍히기도 한다. 글자 자리가 한 가지 색뿐이면 안 그려진 것이다
async function undrawn(page, jpeg, spots) {
  return page.evaluate(async ({ jpeg, spots }) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${jpeg}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [img.width / 2, img.height / 2];
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return spots.filter((s) => {
      const { data } = ctx.getImageData(s.x / 2, s.y / 2, Math.max(1, s.w / 2), Math.max(1, s.h / 2));
      let [low, high] = [255, 0];
      for (let i = 0; i < data.length; i += 4) { low = Math.min(low, data[i + 1]); high = Math.max(high, data[i + 1]); }
      return high - low < 40;
    }).map((s) => s.text);
  }, { jpeg: jpeg.toString('base64'), spots });
}

// 링크 모음에 붙일 작은 표지
const shrink = (page, jpeg) => page.evaluate(async (jpeg) => {
  const img = new Image();
  img.src = `data:image/jpeg;base64,${jpeg}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [216, 270];
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, 216, 270);
  return canvas.toDataURL('image/jpeg', 0.8);
}, jpeg.toString('base64'));

const SPOTS = 'h1, h2, h3, .name, .sub, .lead span, .reason span, .what, .evening p, dd, .week .yes, .rows td, .prompt span, .save, footer p';

// 한 장씩만 화면에 띄워 찍고, 글자가 다 그려졌는지 확인한다
async function shoot(page, eye, name) {
  await alone(page, name);
  const card = page.locator(`[data-name="${name}"]`);
  const spots = await card.evaluate((el, SPOTS) => {
    const at = el.getBoundingClientRect();
    return [...el.querySelectorAll(SPOTS)].filter((e) => e.textContent.trim()).map((e) => { const r = e.getBoundingClientRect(); return { text: e.textContent.trim().slice(0, 20), x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height }; });
  }, SPOTS);
  let blank;
  for (let i = 0; i < 4; i++) {
    const jpeg = await card.screenshot({ type: 'jpeg', quality: 90 });
    blank = await undrawn(eye, jpeg, spots);
    if (!blank.length) return { jpeg, problems: [] };
    await page.waitForTimeout(300);
  }
  return { jpeg: null, problems: [[name, `글자가 그려지지 않았어요: ${blank.slice(0, 3).join(', ')}`]] };
}

async function render(issues, outDir, dir = PHOTOS) {
  const { chromium } = require('playwright');
  const style = css();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: W, height: STORY_H } });
    const eye = await browser.newPage(); // 찍은 그림을 들여다보는 창
    const results = [];
    for (const issue of issues) {
      const { photos, lost } = photosOf(issue, dir);
      const list = [...cards(issue, photos), { name: 'story', html: story(issue, photos) }];
      const html = list.map((c) => c.html.replace('<section ', `<section data-name="${c.name}" `)).join('');
      await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><style>${style}</style><body>${html}</body></html>`);
      await page.evaluate(() => Promise.all(["900 40px 'Wanted Sans'", "900 40px 'Noto Serif KR'"].map((f) => document.fonts.load(f, '일곱시반'))).then(() => document.fonts.ready));
      const problems = [...lost.map((n) => ['사진', `${n}이 사진첩에 없어요`]), ...await page.evaluate(fitAndCheck)];
      if (photos[issue.cover.photo]) for (const name of ['01-cover', 'story']) problems.push(...await legible(page, name));

      const to = path.join(outDir, issue.id);
      fs.rmSync(to, { recursive: true, force: true });
      fs.mkdirSync(to, { recursive: true });
      const files = [];
      let thumb = null;
      for (const c of list) {
        const { jpeg, problems: blank } = await shoot(page, eye, c.name);
        problems.push(...blank);
        if (!jpeg) continue;
        fs.writeFileSync(path.join(to, `${c.name}.jpg`), jpeg);
        files.push(`${c.name}.jpg`);
        thumb ??= await shrink(eye, jpeg);
      }
      results.push({ id: issue.id, dir: to, files, thumb, problems: problems.map(([name, what]) => `${name}: ${what}`) });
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
    const img = (f) => `<img src="data:image/jpeg;base64,${base64(path.join(dir, f))}" style="width:480px;display:block">`;
    await page.setContent(`<body style="margin:20px;background:#aaa;display:grid;grid-template-columns:repeat(${cols},480px);gap:20px;align-items:start">${files.map(img).join('')}</body>`);
    const out = path.join(dir, 'sheet.jpg');
    await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 85 });
    return out;
  } finally {
    await browser.close();
  }
}

module.exports = { render, sheet, undrawn, css, fitAndCheck };
