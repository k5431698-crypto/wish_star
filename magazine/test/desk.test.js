const test = require('node:test');
const assert = require('node:assert');
const { deskPost } = require('../lib/desk');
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
