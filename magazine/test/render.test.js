const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { render, sheet, undrawn, css, ready, fitAndCheck } = require('../lib/render');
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
    list[name] = { file: `${name}.jpg`, by: '가나', licence: 'CC0', source: 'https://example.org', shows: '벽', kind: 'mood', dark: '#17140F' };
  }
  await browser.close();
  fs.writeFileSync(path.join(dir, 'photos.json'), JSON.stringify(list));
  return dir;
}
const cover = (photo, patch = {}) => ({ title: '천 원짜리\n밤 산책', sub: '밤 9시까지 열어요', photo, layout: 'full', ...patch });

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
  const [low, high] = await render([make('900-a', { photo: 'white' }), make('901-b', { at: 'top' })], temp(), dir);
  assert.ok(low.problems.some((x) => /01-cover/.test(x) && /잘 안 보여요/.test(x)), low.problems.join('\n'));
  assert.ok(!high.problems.some((x) => /잘 안 보여요/.test(x)), high.problems.join('\n'));
});

test('사진첩에 적어 둔 제목 자리가 그림에도 쓰인다', async () => {
  const dir = await photos({ split: ['#0b0b10', '#ffffff'] });
  const album = path.join(dir, 'photos.json');
  const make = (id) => issue({ id, cover: cover('split') });
  const [low] = await render([make('900-a')], temp(), dir);
  fs.writeFileSync(album, JSON.stringify({ split: { ...JSON.parse(fs.readFileSync(album, 'utf8')).split, at: 'bottom' } }));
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
  await ready(page);
  return { page, problems: await page.evaluate(fitAndCheck) };
}

const PIC = { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=', dark: '#071633', kind: 'place', credit: '사진 가나(2013), CC0', label: '사진 벽, 가나(2013), CC0' };
const shots = { a: PIC, b: PIC, c: PIC };
const box = (page, sel) => page.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
// 글자가 실제로 그려진 자리. 칸이 아니라 글줄을 잰다
const inked = (page, sel) => page.$$eval(sel, (all) => all.flatMap((el) => { const range = document.createRange(); range.selectNodeContents(el); return [...range.getClientRects()].map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom })); }));
const apart = (one, two) => one.r <= two.l + 1 || two.r <= one.l + 1 || one.b <= two.t + 1 || two.b <= one.t + 1;

test('page와 sheet 표지에서는 어떤 글자도 사진 위에 얹히지 않는다', async (t) => {
  const looks = [{ layout: 'page', at: 'bottom' }, { layout: 'page', at: 'top' }, { layout: 'page', at: 'left' }, { layout: 'page', at: 'right', face: 'myungjo' }, { layout: 'sheet', photos: ['a', 'b', 'c'] }, { layout: 'sheet', at: 'left', photos: ['a', 'b'] }];
  for (const look of looks) {
    for (const sponsor of [null, { name: '가나 공방' }]) {
      const { page, problems } = await open(t, cards(issue({ sponsor, cover: cover('a', look) }), shots)[0].html);
      assert.deepStrictEqual(problems, [], JSON.stringify(look));
      const pictures = await page.$$eval('.photo', (all) => all.map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }));
      const words = await inked(page, 'h1, .name, .ad, .sub, .credit');
      assert.ok(pictures.every((p) => p.w > 250 && p.h > 250), `${JSON.stringify(look)} 사진이 너무 작다`);
      for (const w of words) for (const p of pictures) assert.ok(apart(w, p), `${JSON.stringify(look)} ${JSON.stringify(w)} ${JSON.stringify(p)}`);
      assert.ok(words.every((w) => w.l >= 20 && w.r <= 1066 && w.t >= 0 && w.b <= 1350), JSON.stringify(look));
    }
  }
});

test('표지 제목은 줄마다 같은 폭으로 꽉 찬다', async (t) => {
  const { page } = await open(t, cards(issue({ cover: { title: '오늘\n뭐 하지', sub: '가', layout: 'word' } }))[0].html);
  const [one, two] = await page.$$eval('h1 span', (all) => all.map((el) => el.getBoundingClientRect().width));
  assert.ok(Math.abs(one - two) < 4, `${one} ${two}`);
  assert.ok(one > 640);
});

test('이름이 긴 곳이 있어도 요일은 모두 같은 크기로 칸 안에 들어간다', async (t) => {
  const names = ['광화문역', '회현역', '월드컵경기장역'];
  const places = names.map((short, i) => place({ name: `${short} 러너지원공간`, short, evenings: [{ days: i ? [...'화수목금'] : ['수'], type: 'open', lastEntry: null, close: '23:00' }] }));
  const { page, problems } = await open(t, cards(issue({ places }))[1].html);
  assert.deepStrictEqual(problems, []);
  const table = await box(page, '.days table');
  const words = await inked(page, '.days th, .days td');
  assert.ok(words.every((w) => w.l >= table.l - 1 && w.r <= table.r + 1));
  assert.strictEqual(new Set(await page.$$eval('.days td', (all) => all.map((td) => td.offsetWidth))).size, 1); // 칸마다 폭이 다르면 표가 지저분하다
  assert.strictEqual(await page.$$eval('.ring', (all) => all.length), 3);
});

test('사진 칸은 어느 안쪽 카드에서나 같은 높이에서 시작하고, 제목도 같은 자리에 같은 크기로 놓인다', async (t) => {
  const table = { title: '회차', note: '하루 두 번', head: ['회차'], rows: [['1회'], ['2회']], photo: 'a' };
  const long = '작품이 열두 점뿐이라 한 시간이면 충분해요. 퇴근하고 들르기에도 알맞아요.';
  const post = issue({ why: { title: '가 보면\n문 닫을 시간', body: ['짧아요.'], photo: 'a' }, places: [place({ photo: 'a', reason: long, caution: '1월 1일은 쉬어요.' }), place({ name: '다라 미술관', short: '다라' })], table });
  const seen = [];
  for (const card of cards(post, shots).slice(1, -1)) { // 표지와 예약 카드를 빼고
    const { page, problems } = await open(t, card.html);
    assert.deepStrictEqual(problems, [], card.name);
    const h2 = await page.$eval('h2', (el) => ({ top: el.getBoundingClientRect().top, size: parseFloat(getComputedStyle(el).fontSize) }));
    seen.push({ name: card.name, shot: (await box(page, '.shot')).t, ...h2 });
  }
  const same = (key, list) => assert.strictEqual(new Set(list.map((x) => Math.round(x[key]))).size, 1, `${key} ${JSON.stringify(seen)}`);
  same('shot', seen);
  same('top', seen);
  same('size', seen.filter((x) => /place/.test(x.name)));
  same('size', seen.filter((x) => !/place/.test(x.name)));
});

test('카드의 글씨는 폰에서 읽히는 크기다', async (t) => {
  // 1080px 카드는 폰에서 3분의 1쯤으로 보인다. 30px보다 작으면 11포인트가 안 된다. 서명(.at)만 예외로 작게 둔다(2026-12-28 사용자 말)
  const table = { title: '회차', note: '하루 두 번', head: ['회차', '시간'], rows: [['1회', '19:00']] };
  const post = issue({ why: { title: '가 보면\n문 닫을 시간', body: ['짧아요.'] }, places: [place({ photo: 'a' }), place({ name: '다라 미술관', short: '다라' })], table });
  for (const card of cards(post, shots)) {
    const { page } = await open(t, card.html);
    const small = await page.$$eval('.card *', (all) => all.filter((el) => !el.matches('.at') && [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()))
      .map((el) => [el.textContent.trim().slice(0, 12), parseFloat(getComputedStyle(el).fontSize)]).filter(([, size]) => size < 30));
    assert.deepStrictEqual(small, [], card.name);
  }
});

test('둘째 장 물음은 어느 표지에서든 카드 안에, 다른 글자와 겹치지 않고 손글씨로 놓인다', async (t) => {
  const looks = [{ layout: 'full' }, { layout: 'full', at: 'bottom' }, { layout: 'page', at: 'bottom' }, { layout: 'page', at: 'top' }, { layout: 'page', at: 'right', face: 'myungjo' }, { layout: 'sheet', photos: ['a', 'b'] }, { layout: 'word' }, { layout: 'sheet', photos: ['a', 'b'], title: '수요일 밤엔\n전시가\n0원', key: '0원' }];
  for (const look of looks) {
    const text = { sub: '국립 박물관과 미술관 세 곳이\n밤 9시까지 열어요', next: '몇 시부터 0원일까?' };
    const { page, problems } = await open(t, cards(issue({ cover: cover('a', { ...text, ...look }) }), shots)[0].html);
    assert.deepStrictEqual(problems, [], JSON.stringify(look));
    const next = await box(page, '.next');
    assert.ok(next.l >= 0 && next.r <= 1080 && next.b <= 1350, `${JSON.stringify(look)} ${JSON.stringify(next)}`);
    for (const sel of ['h1', '.name', '.sub span']) for (const r of await inked(page, sel)) assert.ok(apart(next, r), `${JSON.stringify(look)} ${sel} ${JSON.stringify([next, r])}`);
    assert.match(await page.$eval('.next', (el) => getComputedStyle(el).fontFamily), /Nanum Pen/);
  }
});

test('좁은 칸의 물음은 말이 되는 자리에서 끊긴다', async (t) => {
  for (const [next, one, two] of [['왜 하필 7시 반?', '7시', '반?'], ['8시 것만 고른 이유', '고른', '이유']]) {
    const c = cover('a', { layout: 'page', at: 'bottom', title: '저녁\n세 시간', sub: '퇴근길에도 데이트에도\n갈 곳을 모아요', next });
    const { page } = await open(t, cards(issue({ cover: c }), shots)[0].html);
    const tops = await page.$eval('.next', (el, words) => words.map((word) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        const at = node.data.replace(/\u00a0/g, ' ').indexOf(word);
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + word.length);
        return Math.round(range.getBoundingClientRect().top);
      }
      return null;
    }), [one, two]);
    assert.ok(tops[0] !== null && tops[0] === tops[1], `${next} ${tops}`);
  }
});

test('표지의 핵심 줄은 다른 줄보다 훨씬 크고 잉크 색이다', async (t) => {
  const look = cover('a', { title: '구두 벗고\n스케이트\n1,000원', key: '1,000원' });
  const { page, problems } = await open(t, cards(issue({ cover: look }), shots)[0].html);
  assert.deepStrictEqual(problems, []);
  const [one, two, key] = await page.$$eval('h1 span', (all) => all.map((el) => ({ size: parseFloat(getComputedStyle(el).fontSize), color: getComputedStyle(el).color, width: el.getBoundingClientRect().width })));
  assert.ok(key.size >= Math.max(one.size, two.size) * 1.35, `${one.size} ${two.size} ${key.size}`);
  assert.notStrictEqual(key.color, one.color);
  assert.ok(key.width > 900, String(key.width));
});

test('사진이 없는 표 장은 표가 아래까지 자리를 채운다', async (t) => {
  const table = { title: '밤에 볼 수 있는 곳', head: ['구역', '저녁 관람'], rows: [['홍화문', '밤 9시까지'], ['통명전', '밤 9시까지']] };
  const card = cards(issue({ table }), shots).find((c) => c.name.endsWith('table'));
  const { page, problems } = await open(t, card.html);
  assert.deepStrictEqual(problems, []);
  const rows = await box(page, '.rows'), foot = await box(page, 'footer');
  assert.ok(foot.t - rows.b < 60, `표 아래 ${Math.round(foot.t - rows.b)}px가 비어요`);
});

test('장소 카드는 사진이 있든 없든 글과 사진 칸과 시간표가 겹치지 않는다', async (t) => {
  for (const photo of ['a', undefined]) {
    const places = [place({ photo, caution: '1월 1일은 쉬어요. 가기 전에 입장료를 한 번 보세요.' }), place({ photo })];
    const { page, problems } = await open(t, cards(issue({ places }), shots)[2].html);
    assert.deepStrictEqual(problems, [], photo);
    const parts = [await box(page, '.shot'), await box(page, '.times'), await box(page, 'footer')];
    const words = await inked(page, '.body h2, .body p, .body dl');
    for (const w of words) for (const p of parts) assert.ok(apart(w, p), `${photo} ${JSON.stringify(w)} ${JSON.stringify(p)}`);
    assert.ok(parts[0].h >= 380 && parts[0].w === 1080, `${photo} ${JSON.stringify(parts[0])}`);
  }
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

// 고른 문단들이 몇 줄로 놓였는지. 줄마다 낱말의 목록
const rows = (page, sel) => page.$$eval(sel, (all) => all.map((el) => {
  const out = [];
  for (const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); walk.nextNode();) for (const m of walk.currentNode.data.matchAll(/[^ \n]+/g)) {
    const range = document.createRange();
    range.setStart(walk.currentNode, m.index); range.setEnd(walk.currentNode, m.index + m[0].length);
    const y = range.getBoundingClientRect().bottom;
    if (!out.length || y > out.at(-1).y + 20) out.push({ y, words: [] });
    out.at(-1).words.push(m[0]);
  }
  return out.map((r) => r.words.join(' '));
}));
// 줄바꿈 다듬기만 본다. 디자인의 글자 크기가 바뀌어도 같은 문장으로 시험하도록 크기를 고정한다
const pinned = (html) => `<style>.lead{font-size:49.45px !important}.paper{font-size:52.8px !important}</style>${html}`;
const leadOf = async (t, ...body) => rows((await open(t, pinned(cards(issue({ why: { title: '7시 30분에 앉으면\n두 시간 반', body } }))[1].html))).page, '.lead p');

test('문단 끝에 짧은 낱말 하나만 떨어지지 않는다', async (t) => {
  const [short] = await leadOf(t, '공공도서관이라 책값도 자릿값도 안 드는 데다 평일 밤 열 시까지 열어요.');
  assert.strictEqual(short.length, 2);
  assert.ok(short[1].includes(' '), short.join(' / '));
  const { page } = await open(t, pinned(cards(issue({ kind: 'guide', places: undefined, booking: undefined, steps: [{ title: '적어요', body: ['적어요.'], prompt: '집은 [사당역]이고 [밤 10시 30분]까지 들어가고 싶어.' }], wrap: { title: '끝', body: ['끝.'] } }))[2].html));
  const [prompt] = await rows(page, '.paper > span');
  assert.strictEqual(prompt[1], '들어가고 싶어.');
});

test('두 줄에 걸치는 문장은 다음 줄에서 시작한다', async (t) => {
  const got = await leadOf(t, '세 곳 모두 평일 밤 10시까지는 열어요. 이태원 그래픽은 11시까지고요.', '월요일만 조심하세요. 별마당 도서관 말고는 쉽니다.', '네이버에서 예약해요. 다음 주 표가 매주 월요일 오전 열 시에 열려요.');
  assert.deepStrictEqual(got.map((r) => r.map((l) => l.replace(/\u00a0/g, ' '))), [['세 곳 모두 평일 밤 10시까지는 열어요.', '이태원 그래픽은 11시까지고요.'], ['월요일만 조심하세요.', '별마당 도서관 말고는 쉽니다.'], ['네이버에서 예약해요.', '다음 주 표가 매주 월요일 오전 열 시에 열려요.']]);
});

test('문장을 다음 줄로 내려서 줄이 늘어나면 그대로 둔다', async (t) => {
  const [r] = await leadOf(t, '입장은 여덟 시까지예요. 문을 닫는 아홉 시까지는 안에서 천천히 걸어도 괜찮아요.');
  assert.strictEqual(r.length, 2);
  assert.match(r[0], /^입장은 여덟 시까지예요\. 문을/);
});

test('모아 보기의 맨 위에는 앞뒤 글과 나란히 놓인 표지가 있다', async () => {
  const [r] = await render([issue()], temp());
  const alone = size(await sheet(r));
  const row = size(await sheet(r, [r.thumb, r.thumb, r.thumb]));
  assert.strictEqual(row[0], alone[0]);
  assert.ok(row[1] > alone[1] + 300, `${row} ${alone}`);
});
