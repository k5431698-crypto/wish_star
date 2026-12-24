// 카드 HTML을 그림 파일로 찍는다. 글이 칸을 넘치면 조금 줄여 보고, 그래도 넘치면 문제로 알린다.
const fs = require('node:fs');
const path = require('node:path');
const { cards, story, W, STORY_H } = require('./cards');
const { PHOTOS, find, credit, label, used, layoutOf } = require('./photos');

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
    if (p) out[name] = { src: `data:image/jpeg;base64,${base64(p.path)}`, focus: p.focus, at: p.at, kind: p.kind, credit: credit(p), label: label(p) };
    else lost.push(name);
  }
  return { photos: out, lost: [...new Set(lost)] };
}

// 브라우저 안에서 실행된다
function fitAndCheck() {
  const problems = [];
  const px = (el) => parseFloat(getComputedStyle(el).fontSize);
  const lineCount = (el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));

  // 글줄마다 낱말이 몇 개인지
  const rows = (el) => {
    const out = [];
    for (const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); walk.nextNode();) for (const m of walk.currentNode.data.matchAll(/[^ \n]+/g)) {
      const range = document.createRange();
      range.setStart(walk.currentNode, m.index);
      range.setEnd(walk.currentNode, m.index + m[0].length);
      const y = range.getBoundingClientRect().bottom;
      if (!out.length || y > out.at(-1).y + px(el) / 2) out.push({ y, words: [] });
      out.at(-1).words.push(m[0]);
    }
    return out.map((r) => r.words);
  };
  // 사람이 손으로 줄을 바꾸듯 다듬는다. 줄이 늘어나면 손대지 않는다
  const settle = (el) => {
    const tall = el.clientHeight;
    // 두 줄에 걸치는 문장은 다음 줄에서 시작한다
    for (const s of [...el.children].filter((c) => c.matches('.say')).slice(1)) {
      if (rows(s).length < 2) continue;
      const br = document.createElement('br');
      s.before(br);
      if (el.clientHeight > tall) br.remove();
    }
    // 그래도 문단 끝에 짧은 낱말 하나만 남으면, 폭을 조금 줄여 앞말과 함께 내린다
    const lone = () => { const r = rows(el); return r.length > 1 && r.at(-1).length === 1 && r.at(-1)[0].length <= 6; };
    const full = el.clientWidth;
    for (let w = full - 10; lone() && w > full * 0.6; w -= 10) el.style.maxWidth = `${w}px`;
    if (lone() || el.clientHeight > tall) el.style.maxWidth = '';
  };

  for (const el of document.querySelectorAll('.fit')) {
    const tooBig = () => el.scrollWidth > el.clientWidth + 1 || lineCount(el) > Number(el.dataset.lines);
    while (tooBig() && px(el) > Number(el.dataset.min)) el.style.fontSize = `${px(el) - 2}px`;
    if (tooBig()) problems.push([el.closest('.card').dataset.name, `제목이 길어요: "${el.textContent.slice(0, 24)}"`]);
  }

  // 줄마다 폭에 꽉 채우고, 높이를 넘으면 모든 줄을 같은 비율로 줄인다
  for (const el of document.querySelectorAll('.wide')) {
    const [width, room] = [Number(el.dataset.w), Number(el.dataset.room)];
    const rows = [...el.children].map((line) => { line.style.fontSize = '100px'; return [line, (100 * width) / line.getBoundingClientRect().width]; });
    const set = (k) => rows.forEach(([line, size]) => { line.style.fontSize = `${size * k}px`; });
    let k = 1;
    set(k);
    while (el.getBoundingClientRect().height > room && k > 0.4) set((k -= 0.01));
    if (Math.min(...rows.map(([, size]) => size * k)) < 88) problems.push([el.closest('.card').dataset.name, `제목이 길어요. 줄을 나누거나 줄이세요: "${el.textContent.slice(0, 24)}"`]);
  }

  // 세로 제목은 칸의 높이와 폭에 모두 맞춘다
  for (const el of document.querySelectorAll('.down')) {
    const box = getComputedStyle(el.parentElement);
    const width = el.parentElement.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight);
    const tooBig = () => el.scrollHeight > el.clientHeight + 1 || el.offsetWidth > width + 1;
    while (tooBig() && px(el) > 90) el.style.fontSize = `${px(el) - 2}px`;
    if (tooBig()) problems.push([el.closest('.card').dataset.name, `제목이 길어요. 줄을 나누거나 줄이세요: "${el.textContent.slice(0, 24)}"`]);
  }

  for (const card of document.querySelectorAll('.card')) {
    const name = card.dataset.name;
    const boxes = [card, ...card.querySelectorAll('.body, .left, .paper')];
    const over = () => boxes.find((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1);
    let k = Number(card.dataset.grow || 1);
    card.style.setProperty('--k', k);
    const shrink = (to) => { while (over() && k > to) card.style.setProperty('--k', (k = Math.round((k - 0.02) * 100) / 100)); };
    shrink(1);
    const lines = card.classList.contains('poster') ? [...card.querySelectorAll('h2 span')] : []; // 포스터 이름은 커서, 본문을 줄이기 전에 먼저 줄인다
    while (lines.length && over() && Math.min(...lines.map(px)) > 120) for (const l of lines) l.style.fontSize = `${px(l) * 0.98}px`;
    shrink(0.88);
    for (const el of card.querySelectorAll('.lead p, .what, .reason, .care, .booking li p, .pick, .memo, .paper > span, dd')) settle(el);
    const left = over();
    if (left) problems.push([name, `글이 아래로 ${left.scrollHeight - left.clientHeight}px, 옆으로 ${left.scrollWidth - left.clientWidth}px 넘쳐요`]);
  }
  return problems;
}

// 글꼴을 다 읽을 때까지 기다린다. 쓰지 않는 글꼴도 이름을 불러 둔다
const FONTS = ["800 40px 'Wanted Sans'", "900 40px 'Gothic A1'", "800 40px 'Nanum Myeongjo'", "400 40px 'Nanum Pen'"];
const ready = (page) => page.evaluate((fonts) => Promise.all(fonts.map((f) => document.fonts.load(f, '일곱시반'))).then(() => document.fonts.ready), FONTS);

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
    return [...el.querySelectorAll('h1, .name')].flatMap((t) => {
      const range = document.createRange();
      range.selectNodeContents(t);
      const rects = [...range.getClientRects()].map((r) => ({ what: t.tagName === 'H1' ? '제목' : '이름', need: 3, colour: getComputedStyle(t).color, x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height }));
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
  await card.evaluate((el) => { for (const t of el.querySelectorAll('h1, .name')) t.style.visibility = ''; });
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

const SPOTS = 'h1, h2, h3, .name, .sub, .form span, .lead span, .reason span, .what, .care, dd, .days td, .times b, .times span, .rows td, .paper span, .booking li p, .pick, .memo, footer p';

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
      await ready(page);
      const problems = [...lost.map((n) => ['사진', `${n}이 사진첩에 없어요`]), ...await page.evaluate(fitAndCheck)];
      if (layoutOf(issue.cover) === 'full' && photos[issue.cover.photo]) for (const name of ['01-cover', 'story']) problems.push(...await legible(page, name));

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

// 카드를 한 장에 모아 본다 (만든 사람이 눈으로 확인하는 용도). feed는 앞뒤 글과 함께 피드에 놓인 표지들이다
async function sheet({ dir, files }, feed = []) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const cols = 4;
    const page = await browser.newPage({ viewport: { width: cols * 500 + 20, height: 800 } });
    const img = (f) => `<img src="data:image/jpeg;base64,${base64(path.join(dir, f))}" style="width:480px;display:block">`;
    const row = feed.length ? `<div style="grid-column:1/-1;display:grid;grid-template-columns:repeat(6,1fr);gap:4px">${feed.map((src) => `<img src="${src}" style="width:100%;display:block">`).join('')}</div>` : '';
    await page.setContent(`<body style="margin:20px;background:#aaa;display:grid;grid-template-columns:repeat(${cols},480px);gap:20px;align-items:start">${row}${files.map(img).join('')}</body>`);
    const out = path.join(dir, 'sheet.jpg');
    await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 85 });
    return out;
  } finally {
    await browser.close();
  }
}

module.exports = { render, sheet, undrawn, css, ready, fitAndCheck };
