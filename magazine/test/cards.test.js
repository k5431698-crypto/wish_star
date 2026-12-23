const test = require('node:test');
const assert = require('node:assert');
const { cards, story } = require('../lib/cards');
const { cardCount } = require('../lib/rules');
const { issue, place } = require('./helpers');

const names = (i) => cards(i).map((c) => c.name);

test('표지, 추천 이유, 장소, 예약 방법 순서로 나온다', () => {
  const two = issue({ places: [place(), place({ name: '다라 미술관', short: '다라' })] });
  assert.deepStrictEqual(names(two), ['01-cover', '02-why', '03-place', '04-place', '05-booking']);
  assert.strictEqual(cards(two).length, cardCount(two));
});

test('활용법 글은 표지, 추천 이유, 단계, 정리 순서다', () => {
  const guide = issue({ kind: 'guide', places: undefined, steps: [{ title: '시간을 적어요', body: ['남은 시간을 적어요.'], prompt: '7시부터 10시까지', icon: 'plan' }], wrap: { title: '이제 저장해요', body: ['내일도 쓸 수 있어요.'] } });
  assert.deepStrictEqual(names(guide), ['01-cover', '02-why', '03-step', '04-wrap']);
  assert.strictEqual(cards(guide).length, cardCount(guide));
});

test('표가 있으면 예약 방법 앞에 한 장 더 나온다', () => {
  const t = issue({ table: { title: '회차', head: ['회차', '시간'], rows: [['1회', '10:00'], ['2회', '20:30']], mark: [1] } });
  assert.deepStrictEqual(names(t), ['01-cover', '02-why', '03-place', '04-table', '05-booking']);
});

test('광고는 모든 카드와 스토리에 광고라고 적는다', () => {
  const ad = issue({ sponsor: { name: '가나 공방' } });
  for (const c of [...cards(ad), { name: 'story', html: story(ad) }]) assert.match(c.html, /class="ad"[^>]*>광고/, c.name);
  for (const c of cards(issue())) assert.doesNotMatch(c.html, /class="ad"/, c.name);
});

test('장소 카드에는 가격, 시간, 위치, 확인한 날이 있다', () => {
  const html = cards(issue())[2].html.replace(/\u00a0/g, ' ');
  for (const s of ['무료', '입장 마감 20:00', '시청역 1번 출구', '2026.12.27 확인 · 가나 미술관', '1시간 30분']) assert.ok(html.includes(s), s);
});

test('요일표에는 7시에 나와도 갈 수 있는 요일만 시각이 찬다', () => {
  const p = place({ evenings: [{ days: ['월', '화'], type: 'open', lastEntry: null, close: '18:00' }, { days: ['수'], type: 'open', lastEntry: '20:00', close: '21:00' }] });
  const html = cards(issue({ places: [p] }))[1].html;
  assert.strictEqual((html.match(/class="yes"/g) || []).length, 1);
  assert.strictEqual((html.match(/class="no"/g) || []).length, 6);
  assert.match(html, /class="yes">21:00</);
});

test('글에 든 꺾쇠는 태그가 되지 않는다', () => {
  const html = cards(issue({ why: { title: '<b>굵게</b>', body: ['a < b'] } }))[1].html;
  assert.ok(html.includes('&lt;b&gt;굵게&lt;/b&gt;'));
  assert.ok(!html.includes('<b>굵게'));
});

test('추천 이유 자리의 이름을 바꿀 수 있고 노선도에도 같은 이름이 나온다', () => {
  const html = cards(issue({ why: { label: '만드는 이유', title: '가', body: ['나'] } }))[1].html;
  assert.strictEqual((html.match(/만드는 이유/g) || []).length, 2);
  assert.doesNotMatch(html, /추천 이유/);
});

test('소개 글의 단계에는 번호를 붙이지 않고, 저녁 막대를 넣을 수 있다', () => {
  const step = { title: '기준', body: ['가'], icon: 'plan', evening: { days: ['수'], type: 'open', lastEntry: '20:00', close: '21:00' } };
  const make = (category) => cards(issue({ kind: 'guide', category, places: undefined, steps: [step], wrap: { title: '끝', body: ['가'] } }))[2].html;
  assert.doesNotMatch(make('intro'), /1단계/);
  assert.match(make('ai'), /1단계/);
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
});
