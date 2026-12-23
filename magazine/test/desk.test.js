const test = require('node:test');
const assert = require('node:assert');
const { deskPost, bundle } = require('../lib/desk');
const { issue, place } = require('./helpers');

const files = ['01-cover.png', '02-why.png', '03-place.png', '04-booking.png', 'story.png'];

test('편집실 글에는 카드 순서대로 그림 주소가 있고 스토리는 따로 둔다', () => {
  const p = deskPost(issue(), files);
  assert.deepStrictEqual(p.images, files.slice(0, 4).map((f) => `img/900-sample/${f}`));
  assert.strictEqual(p.story, 'img/900-sample/story.png');
  assert.strictEqual(p.alts.length, p.images.length);
  assert.ok(p.caption.includes('가나 미술관'));
});

test('사실 확인 목록은 장소마다 가격, 시간, 위치, 예약과 원문 주소를 묶는다', () => {
  const [f] = deskPost(issue(), files).facts;
  assert.strictEqual(f.name, '가나 미술관');
  assert.deepStrictEqual(f.lines.map((l) => l[0]), ['가격', '시간', '위치', '예약']);
  assert.deepStrictEqual(f.sources, [{ label: '가나 미술관', url: 'https://example.org/visit' }]);
  assert.strictEqual(f.checked, '2026-12-27');
  assert.strictEqual(f.official, true);
});

test('검색으로만 확인한 곳은 공식 확인이 아니라고 표시한다', () => {
  const p = place();
  p.sources[0].how = 'search';
  assert.strictEqual(deskPost(issue({ places: [p] }), files).facts[0].official, false);
});

test('활용법 글은 확인할 장소가 없고 프롬프트를 따로 준다', () => {
  const g = issue({ kind: 'guide', places: undefined, steps: [{ title: '붙여 넣기', body: ['복사해요.'], prompt: '저녁을 짜 줘.', icon: 'chat' }], wrap: { title: '끝', body: ['가'] } });
  const p = deskPost(g, ['01-cover.png', '02-why.png', '03-step.png', '04-wrap.png', 'story.png']);
  assert.deepStrictEqual(p.facts, []);
  assert.deepStrictEqual(p.prompts, [{ title: '붙여 넣기', text: '저녁을 짜 줘.' }]);
});

test('묶음에는 30일 안쪽 글만 그림까지 넣고, 더 지난 글은 제목만 남긴다', () => {
  const recent = issue({ id: '020-new', date: '2027-02-01' });
  const old = issue({ id: '001-old', date: '2026-12-28' });
  const b = bundle([old, recent], '2027-02-10');
  assert.deepStrictEqual(b.data.posts.map((p) => p.id), ['020-new']);
  assert.deepStrictEqual(b.data.old, [{ id: '001-old', date: '2026-12-28', weekday: '월', category: 'exhibit', title: '8시에 가도 들어갈 수 있는 전시' }]);
  assert.strictEqual(b.data.made, '2027-02-10');
});

test('편성표는 첫 발행일보다 앞서지 않고 앞으로 20일 치를 담는다', () => {
  assert.strictEqual(bundle([issue()], '2026-12-23').data.slots[0].date, '2026-12-28');
  const later = bundle([issue()], '2027-01-06').data.slots;
  assert.strictEqual(later[0].date, '2027-01-06');
  assert.strictEqual(later.length, 20);
});

test('올릴 목록에는 고른 글의 그림과 글자 파일 두 개만 들어간다', () => {
  const a = issue({ id: '020-a', date: '2027-02-01' });
  const b = issue({ id: '021-b', date: '2027-02-03' });
  const { files } = bundle([a, b], '2027-02-10', ['021-b']);
  assert.deepStrictEqual(files, ['posts.json', 'issues.json', ...['01-cover', '02-why', '03-place', '04-booking', 'story'].map((n) => `img/021-b/${n}.png`)]);
  assert.strictEqual(bundle([a, b], '2027-02-10').files.length, 12);
  assert.deepStrictEqual(bundle([a, b], '2027-02-10', []).files, ['posts.json', 'issues.json']); // 그림이 그대로인 날
});

test('30일을 넘긴 지 14일 안쪽인 글의 그림만 뺄 목록에 넣는다', () => {
  const just = issue({ id: '010-just', date: '2027-01-08' });
  const long = issue({ id: '001-long', date: '2026-12-28' }); // 이미 뺀 글
  assert.deepStrictEqual(bundle([just, long], '2027-02-15').remove, ['01-cover', '02-why', '03-place', '04-booking', 'story'].map((n) => `img/010-just/${n}.png`));
});
