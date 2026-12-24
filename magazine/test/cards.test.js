const test = require('node:test');
const assert = require('node:assert');
const { cards, story } = require('../lib/cards');
const { cardCount } = require('../lib/rules');
const { issue, place } = require('./helpers');

const names = (i) => cards(i).map((c) => c.name);
const html = (i, at, photos) => cards(i, photos)[at].html.replace(/\u00a0/g, ' ');
const NIGHT = { src: 'data:image/jpeg;base64,NIGHT', light: '#FFD98A', dark: '#071633', kind: 'place', credit: '사진 문화재청(2013), 공공누리 1유형', label: '사진 대온실, 문화재청(2013), 공공누리 1유형' };
const HALL = { src: 'data:image/jpeg;base64,HALL', light: '#FFFFFF', dark: '#000000', kind: 'place', credit: '사진 Novusordo2020(2017)', label: '사진 박물관 야경, Novusordo2020(2017), CC BY-SA 4.0' };
const photos = { night: NIGHT, hall: HALL };
const shot = (patch = {}) => issue({ cover: { title: '천 원짜리\n밤 산책', sub: '밤 9시까지 열어요', photo: 'night', ...patch }, places: [place({ photo: 'hall' })] });
const guide = (patch = {}) => issue({ kind: 'guide', places: undefined, steps: [{ title: '시간을 적어요', body: ['남은 시간을 적어요.'], prompt: '7시부터 10시까지', icon: 'plan' }], wrap: { title: '이제 저장해요', body: ['내일도 쓸 수 있어요.'] }, ...patch });

test('표지, 추천 이유, 장소, 예약 방법 순서로 나온다', () => {
  const two = issue({ places: [place(), place({ name: '다라 미술관', short: '다라' })] });
  assert.deepStrictEqual(names(two), ['01-cover', '02-why', '03-place', '04-place', '05-booking']);
  assert.strictEqual(cards(two).length, cardCount(two));
});

test('활용법 글은 표지, 추천 이유, 단계, 정리 순서다', () => {
  assert.deepStrictEqual(names(guide()), ['01-cover', '02-why', '03-step', '04-wrap']);
  assert.strictEqual(cards(guide()).length, cardCount(guide()));
});

test('표가 있으면 예약 방법 앞에 한 장 더 나온다', () => {
  const t = issue({ table: { title: '회차', head: ['회차', '시간'], rows: [['1회', '10:00'], ['2회', '20:30']], mark: [1] } });
  assert.deepStrictEqual(names(t), ['01-cover', '02-why', '03-place', '04-table', '05-booking']);
});

test('표지에는 사진과 이름, 제목, 한 줄 설명, 사진 출처가 있다', () => {
  const cover = html(shot(), 0, photos);
  for (const s of [NIGHT.src, '일곱시반', '천 원짜리<br>밤 산책', '밤 9시까지 열어요', NIGHT.credit]) assert.ok(cover.includes(s), s);
});

test('표지 제목은 아래에 두고, 사진이 아래쪽이 밝으면 위로 올릴 수 있다', () => {
  assert.doesNotMatch(html(shot(), 0, photos), /class="card cover[^"]* top/);
  assert.match(html(shot({ at: 'top' }), 0, photos), /class="card cover[^"]* top/);
});

test('주인공이 사진 아래쪽에 있으면 제목을 사진 밑으로 내린다', () => {
  assert.match(html(shot({ at: 'below' }), 0, photos), /class="card cover below"/);
  assert.match(story(shot({ at: 'below' }), photos), /class="card cover below tall"/);
  assert.doesNotMatch(html(issue({ cover: { title: '가', sub: '나', at: 'below' } }), 0), / below/); // 사진이 없으면 자리도 없다
});

test('글에서 정하지 않으면 사진에 적어 둔 제목 자리를 따른다', () => {
  const low = { night: { ...NIGHT, at: 'top' }, hall: HALL }; // 주인공이 아래쪽에 있는 사진
  assert.match(html(shot(), 0, low), /class="card cover top"/);
  assert.match(story(shot(), low), /class="card cover top tall"/);
  assert.match(html(shot({ at: 'below' }), 0, low), /class="card cover below"/);
  assert.match(html(shot({ at: 'bottom' }), 0, low), /class="card cover"/); // 다시 아래로 되돌릴 수도 있다
});

test('한 곳만 소개하면 예약 카드에 사진을 크게 싣는다', () => {
  assert.match(html(shot(), 3, photos), /<ul class="one">/);
  assert.doesNotMatch(html(issue({ places: [place({ photo: 'hall' }), place({ name: '다라 미술관' })] }), 4, photos), /class="one"/);
  assert.doesNotMatch(html(issue(), 3), /class="one"/); // 사진이 없으면 키우지 않는다
  // 같은 사진이 이어서 나오지 않게, 표지 사진이 그곳 사진이면 그것을 쓴다
  assert.ok(html(shot(), 3, photos).includes(NIGHT.src) && !html(shot(), 3, photos).includes(HALL.src));
  assert.ok(html(shot(), 3, { ...photos, night: { ...NIGHT, kind: 'mood' } }).includes(HALL.src));
});

test('글 한 편의 색은 표지 사진에서 온다', () => {
  for (const c of cards(shot(), photos)) assert.match(c.html, /--light:#FFD98A;--dark:#071633/, c.name);
  assert.match(html(shot({ light: '#FFFFFF' }), 0, photos), /--light:#FFFFFF;--dark:#071633/); // 손으로 고친 색이 먼저다
});

test('사진이 없어도 분야 색으로 표지를 그린다', () => {
  const cover = html(issue(), 0);
  assert.doesNotMatch(cover, /<img/);
  assert.match(cover, /class="card cover[^"]* bare/);
  assert.match(cover, /--light:#[0-9A-F]{6};--dark:#[0-9A-F]{6}/);
  assert.notStrictEqual(/--light:(#\w+)/.exec(cover)[1], /--light:(#\w+)/.exec(html(issue({ category: 'hobby' }), 0))[1]);
});

test('장소 사진 위에는 아무 글자도 얹지 않고 출처는 아래 칸에 적는다', () => {
  const card = html(shot(), 2, photos);
  assert.strictEqual(/<figure class="photo">(.*?)<\/figure>/s.exec(card)[1].replace(/<img[^>]*>/, '').trim(), '');
  assert.ok(card.includes(HALL.label));
});

test('사진이 없는 장소는 이름을 크게 쓴다', () => {
  const card = html(issue(), 2);
  assert.doesNotMatch(card, /<img/);
  assert.match(card, /class="poster"[^>]*>.*가나 미술관/s);
  assert.strictEqual((card.match(/<h2/g) || []).length, 1);
});

test('활용법 글의 마지막 카드에는 표지 사진을 다시 깐다', () => {
  const g = guide({ cover: { title: '가', sub: '나', photo: 'night' } });
  assert.ok(html(g, 3, photos).includes(NIGHT.src));
  assert.doesNotMatch(html(guide(), 3), /<img/);
});

test('추천 이유와 단계에도 사진을 넣을 수 있고, 사진 위에는 글자를 얹지 않는다', () => {
  const g = guide({ why: { title: '가', body: ['나'], photo: 'night' }, steps: [{ title: '다', body: ['라'], icon: 'plan', photo: 'hall', focus: '20% 30%' }] });
  for (const [at, shot] of [[1, NIGHT], [2, HALL]]) {
    const card = html(g, at, photos);
    const box = /<figure class="shot">(.*?)<\/figure>/s.exec(card);
    assert.ok(box && box[1].includes(shot.src), `${at}번째 카드에 사진이 없다`);
    assert.strictEqual(box[1].replace(/<img[^>]*>/, '').trim(), '');
    assert.ok(card.includes(shot.label), '출처가 없다');
  }
  assert.match(html(g, 2, photos), /object-position:20% 30%/);
  assert.doesNotMatch(html(g, 1), /class="shot"/); // 사진첩에 없으면 빈 칸도 없다
});

test('요일표의 첫 칸은 이름 길이에 맞춘다', () => {
  const width = (short) => Number(/<th style="width:(\d+)px">/.exec(html(issue({ places: [place({ short }), place({ name: '다라', short: '다라' })] }), 1))[1]);
  assert.ok(width('월드컵경기장역') > width('시청역') && width('월드컵경기장역') <= 260);
});

test('사진에서 보여 줄 자리를 정할 수 있다', () => {
  assert.match(html(shot({ focus: '82% 50%' }), 0, photos), /object-position:82% 50%/);
  assert.match(cards(shot(), { ...photos, night: { ...NIGHT, focus: '10% 0%' } })[0].html, /object-position:10% 0%/);
});

test('광고는 모든 카드와 스토리에 광고라고 적는다', () => {
  const ad = { ...shot(), sponsor: { name: '가나 공방' } };
  for (const c of [...cards(ad, photos), { name: 'story', html: story(ad, photos) }]) assert.match(c.html, /class="ad"[^>]*>광고/, c.name);
  for (const c of cards(guide({ sponsor: { name: '가나 공방' } }))) assert.match(c.html, /class="ad"[^>]*>광고/, c.name);
  for (const c of cards(issue())) assert.doesNotMatch(c.html, /class="ad"/, c.name);
});

test('장소 카드에는 가격, 시간, 위치, 확인한 날이 있다', () => {
  const card = html(issue(), 2);
  for (const s of ['무료', '입장 마감 20:00', '시청역 1번 출구', '2026.12.27 확인, 가나 미술관', '1시간 30분']) assert.ok(card.includes(s), s);
});

test('예약 카드의 제목은 예약이 필요한지에 따라 달라진다', () => {
  const need = (...list) => html(issue({ places: list.map((n) => place({ booking: { need: n, how: '가', url: 'https://example.org' } })) }), 2 + list.length);
  assert.match(need('none', 'none'), /예약 없이<br>그냥 가면 돼요/);
  assert.match(need('required', 'required'), /예매하고<br>가세요/);
  assert.match(need('none', 'required'), /<h2[^>]*>예약 방법/);
  assert.match(need('optional'), /예약하면<br>더 편해요/);
});

test('예약 카드에는 장소 사진을 작게 넣고, 없으면 그림을 넣는다', () => {
  const two = { ...shot(), places: [place({ photo: 'hall' }), place({ name: '다라 미술관' })] };
  const card = html(two, 4, photos);
  assert.strictEqual((card.match(/<img/g) || []).length, 1);
  assert.strictEqual((card.match(/class="tile"/g) || []).length, 1);
});

test('요일표에는 7시에 나와도 갈 수 있는 요일만 시각이 찬다', () => {
  const p = place({ evenings: [{ days: ['월', '화'], type: 'open', lastEntry: null, close: '18:00' }, { days: ['수'], type: 'open', lastEntry: '20:00', close: '21:00' }] });
  const card = html(issue({ places: [p] }), 1);
  assert.strictEqual((card.match(/class="yes"/g) || []).length, 1);
  assert.strictEqual((card.match(/class="no"/g) || []).length, 6);
  assert.match(card, /class="yes">21:00</);
});

test('글에 든 꺾쇠는 태그가 되지 않는다', () => {
  const card = html(issue({ why: { title: '<b>굵게</b>', body: ['a < b'] } }), 1);
  assert.ok(card.includes('&lt;b&gt;굵게&lt;/b&gt;'));
  assert.ok(!card.includes('<b>굵게'));
});

test('소개 글의 단계에는 번호를 붙이지 않고, 저녁 막대를 넣을 수 있다', () => {
  const step = { title: '기준', body: ['가'], icon: 'plan', evening: { days: ['수'], type: 'open', lastEntry: '20:00', close: '21:00' } };
  const make = (category) => html(guide({ category, steps: [step] }), 2);
  assert.doesNotMatch(make('intro'), /class="no">1</);
  assert.match(make('ai'), /class="no">1</);
  assert.match(make('intro'), /class="evening/);
});

test('붙여 읽어야 하는 말은 줄이 바뀌어도 떨어지지 않는다', () => {
  const { glue } = require('../lib/cards');
  const show = (s) => glue(s).replace(/\u00a0/g, '_');
  assert.strictEqual(show('8시 30분 회차를 볼 수 있어요'), '8시_30분 회차를 볼_수_있어요');
  assert.strictEqual(show('1월 28일까지 한 번에'), '1월_28일까지 한_번에');
  assert.strictEqual(show('이촌역 2번 출구에서 약 10분'), '이촌역 2번_출구에서 약_10분');
  assert.strictEqual(show('문화가 있는 날'), '문화가 있는_날');
  assert.strictEqual(show('10시 전에 나오는 길에'), '10시_전에 나오는_길에');
  assert.strictEqual(show('가기 전에 링크를 눌러 보세요'), '가기_전에 링크를 눌러 보세요');
  assert.strictEqual(glue('[저녁 7시]에 퇴근해'), '[저녁 7시]\u2060에 퇴근해');
});
