const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { render, undrawn, css, fitAndCheck } = require('../lib/render');
const { cards } = require('../lib/cards');
const { issue, place } = require('./helpers');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mag-'));
// JPEG에서 가로세로가 적힌 칸(SOF)을 찾아 읽는다
function size(file) {
  const b = fs.readFileSync(file);
  assert.strictEqual(b.readUInt16BE(0), 0xffd8, `${file}은 JPEG이어야 한다`);
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  return null;
}

// 위쪽과 아래쪽 색이 다른 사진을 만들어 사진첩에 넣는다
async function photos(shots) {
  const { chromium } = require('playwright');
  const dir = temp();
  const list = {};
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 600, height: 400 } });
  for (const [name, [top, bottom]] of Object.entries(shots)) {
    await page.setContent(`<body style="margin:0;height:400px;background:linear-gradient(${top} 62%,${bottom} 62%)">`);
    await page.screenshot({ path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 80 });
    list[name] = { file: `${name}.jpg`, by: '가나', licence: 'CC0', source: 'https://example.org', shows: '벽', kind: 'mood', light: '#FFE3A0', dark: '#17140F' };
  }
  await browser.close();
  fs.writeFileSync(path.join(dir, 'photos.json'), JSON.stringify(list));
  return dir;
}
const cover = (photo, patch = {}) => ({ title: '천 원짜리\n밤 산책', sub: '밤 9시까지 열어요', photo, ...patch });

test('카드는 1080×1350, 스토리는 1080×1920 그림으로 나온다', async () => {
  const dir = temp();
  const [r] = await render([issue()], dir);
  assert.deepStrictEqual(r.problems, []);
  assert.match(r.thumb, /^data:image\/jpeg;base64,/);
  assert.ok(r.thumb.length < 40000); // 링크 모음 한 페이지에 여러 장이 들어간다
  assert.deepStrictEqual(r.files, ['01-cover.jpg', '02-why.jpg', '03-place.jpg', '04-booking.jpg', 'story.jpg']);
  for (const f of r.files) assert.deepStrictEqual(size(path.join(dir, '900-sample', f)), f === 'story.jpg' ? [1080, 1920] : [1080, 1350], f);
});

test('글이 넘치면 어느 카드인지 알려 준다', async () => {
  const long = '한 시간 동안 천천히 둘러보기에 좋은 곳이라서 퇴근하고 들르기에 알맞아요. '.repeat(12);
  const [r] = await render([issue({ places: [place({ reason: long })] })], temp());
  assert.ok(r.problems.length > 0);
  assert.match(r.problems[0], /03-place/);
});

test('이름이 너무 길어 줄이 넘쳐도 알려 준다', async () => {
  const p = place({ name: '아주 긴 이름을 가진 뮤지컬 〈오셀로와 이아고 그리고 데스데모나와 카시오와 로데리고 이야기〉' });
  const [r] = await render([issue({ places: [p] })], temp());
  assert.ok(r.problems.some((x) => /03-place/.test(x) && /제목이 길어요/.test(x)), r.problems.join('\n'));
});

test('표지 글자 뒤가 밝으면 알려 주고, 어두운 쪽으로 옮기면 통과한다', async () => {
  const dir = await photos({ split: ['#0b0b10', '#ffffff'], white: ['#ffffff', '#ffffff'] });
  const make = (id, patch) => issue({ id, cover: cover('split', patch) });
  const [low, high] = await render([make('900-a', { photo: 'white', light: '#FFFFFF', dark: '#FFFFFF' }), make('901-b', { at: 'top' })], temp(), dir);
  assert.ok(low.problems.some((x) => /01-cover/.test(x) && /잘 안 보여요/.test(x)), low.problems.join('\n'));
  assert.ok(!high.problems.some((x) => /잘 안 보여요/.test(x)), high.problems.join('\n'));
});

test('사진첩에 적어 둔 제목 자리가 그림에도 쓰인다', async () => {
  const dir = await photos({ split: ['#0b0b10', '#ffffff'] });
  const album = path.join(dir, 'photos.json');
  const make = (id) => issue({ id, cover: cover('split') });
  const [low] = await render([make('900-a')], temp(), dir);
  fs.writeFileSync(album, JSON.stringify({ split: { ...JSON.parse(fs.readFileSync(album, 'utf8')).split, at: 'top' } }));
  const [high] = await render([make('901-b')], temp(), dir);
  assert.notStrictEqual(low.thumb, high.thumb);
});

// 카드 한 장을 브라우저에 띄우고 글자 크기를 맞춘 뒤 살펴본다
async function open(t, html) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css()}</style><body>${html.replace('<section ', '<section data-name="card" ')}`);
  await page.evaluate(() => Promise.all(["800 34px 'Wanted Sans'", "900 40px 'Noto Serif KR'"].map((f) => document.fonts.load(f, '23:00 일곱시반'))));
  return { page, problems: await page.evaluate(fitAndCheck) };
}

test('이름이 긴 곳이 있어도 요일표의 시각은 칸 안에 한 줄로 들어간다', async (t) => {
  const names = ['광화문역', '회현역', '월드컵경기장역'];
  const places = names.map((short) => place({ name: `${short} 러너지원공간`, short, evenings: [{ days: [...'월화수목금토일'], type: 'open', lastEntry: null, close: '23:00' }] }));
  const { page, problems } = await open(t, cards(issue({ places }))[1].html);
  assert.deepStrictEqual(problems, []);
  const cells = await page.$$eval('.week .yes', (all) => all.map((td) => {
    const range = document.createRange();
    range.selectNodeContents(td);
    const text = range.getBoundingClientRect();
    return { oneLine: range.getClientRects().length === 1, inside: text.width <= td.clientWidth - 8, size: getComputedStyle(td).fontSize };
  }));
  assert.strictEqual(cells.length, 21);
  assert.ok(cells.every((c) => c.oneLine && c.inside), JSON.stringify(cells[0]));
  assert.strictEqual(new Set(cells.map((c) => c.size)).size, 1); // 칸마다 크기가 다르면 표가 지저분하다
});

test('추천 이유 카드의 사진은 글이 남긴 자리를 채우고, 글이 길어도 너무 작아지지 않는다', async (t) => {
  const NIGHT = { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=', light: '#FFD98A', dark: '#071633', kind: 'mood', credit: '참고 사진', label: '참고 사진' };
  const make = (body) => cards(issue({ kind: 'guide', places: undefined, why: { title: '가 보면\n문 닫을 시간', body, photo: 'night' }, steps: [{ title: '가', body: ['나'] }], wrap: { title: '끝', body: ['가'] } }), { night: NIGHT })[1].html;
  const height = (page) => page.$eval('.shot', (el) => el.getBoundingClientRect().height);
  const brief = await open(t, make(['짧은 글이에요.']));
  const wordy = await open(t, make(Array(3).fill('많은 미술관과 박물관이 저녁 6시쯤 문을 닫아서 퇴근하고 가면 들어갈 수 없어요.')));
  assert.deepStrictEqual([...brief.problems, ...wordy.problems], []);
  assert.ok(await height(brief.page) > await height(wordy.page));
  assert.ok(await height(wordy.page) >= 380);
});

test('글자가 그려지지 않은 채 찍힌 그림을 알아챈다', async (t) => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const spots = [{ text: '일곱시반', x: 20, y: 20, w: 200, h: 60 }, { text: '가격', x: 20, y: 200, w: 200, h: 60 }];
  const shoot = async (html) => { await page.setContent(`<body style="margin:0;background:#fff;font:50px/60px sans-serif">${html}`); return page.screenshot({ type: 'jpeg' }); };
  const line = (t, y) => `<div style="position:absolute;left:20px;top:${y}px">${t}</div>`;
  const full = await shoot(line('ABCD', 20) + line('EFGH', 200));
  const half = await shoot(line('ABCD', 20));
  assert.deepStrictEqual(await undrawn(page, full, spots), []);
  assert.deepStrictEqual(await undrawn(page, half, spots), ['가격']);
});
