const test = require('node:test');
const assert = require('node:assert');
const { deskPost, bundle } = require('../lib/desk');
const { issue, place } = require('./helpers');

const files = ['01-cover.jpg', '02-why.jpg', '03-place.jpg', '04-booking.jpg', 'story.jpg'];

test('편집실 글에는 카드 순서대로 그림 주소가 있고 스토리는 따로 둔다', () => {
  const p = deskPost(issue(), files);
  assert.deepStrictEqual(p.images, files.slice(0, 4).map((f) => `img/900-sample/${f}`));
  assert.strictEqual(p.story, 'img/900-sample/story.jpg');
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
  const p = deskPost(g, ['01-cover.jpg', '02-why.jpg', '03-step.jpg', '04-wrap.jpg', 'story.jpg']);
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
  assert.deepStrictEqual(files, ['posts.json', 'issues.json', ...['01-cover', '02-why', '03-place', '04-booking', 'story'].map((n) => `img/021-b/${n}.jpg`)]);
  assert.strictEqual(bundle([a, b], '2027-02-10').files.length, 12);
  assert.deepStrictEqual(bundle([a, b], '2027-02-10', []).files, ['posts.json', 'issues.json']); // 그림이 그대로인 날
});

test('30일을 넘긴 지 14일 안쪽인 글의 그림만 뺄 목록에 넣는다', () => {
  const just = issue({ id: '010-just', date: '2027-01-08' });
  const long = issue({ id: '001-long', date: '2026-12-28' }); // 이미 뺀 글
  assert.deepStrictEqual(bundle([just, long], '2027-02-15').remove, ['01-cover', '02-why', '03-place', '04-booking', 'story'].map((n) => `img/010-just/${n}.jpg`));
});

const shots = {
  night: { file: 'night.jpg', by: '문화재청', licence: '공공누리 1유형', source: 'https://example.org/a', shows: '밤의 온실', kind: 'place', taken: '2013', sha: 'aaaa' },
  mood: { file: 'mood.jpg', by: 'Adobe Stock', licence: 'Adobe Stock', source: 'https://example.org/c', shows: '전구', kind: 'mood', sha: 'bbbb' },
};
const pictured = issue({ cover: { title: '가', sub: '나', photo: 'mood' }, places: [place({ photo: 'night' })] });

test('편집실 글에는 쓴 사진의 출처와 조건, 원본 주소가 있다', () => {
  assert.deepStrictEqual(deskPost(pictured, files, [pictured], shots).photos, [
    { where: '표지', text: '참고 사진 Adobe Stock', shows: '전구', place: false, url: 'https://example.org/c', terms: 'https://stock.adobe.com/license-terms' },
    { where: '가나 미술관', text: '사진 밤의 온실, 문화재청(2013), 공공누리 1유형', shows: '밤의 온실', place: true, url: 'https://example.org/a', terms: 'https://www.kogl.or.kr/info/license.do' },
  ]);
});

test('한 사진을 표지와 장소 카드에 함께 쓰면 확인할 줄은 하나다', () => {
  const twice = issue({ cover: { title: '가', sub: '나', photo: 'night', layout: 'page' }, places: [place({ photo: 'night' })] });
  assert.deepStrictEqual(deskPost(twice, files, [twice], shots).photos.map((p) => p.where), ['표지, 가나 미술관']);
});

test('새로 구한 사진만 올릴 목록에 넣고, 사진첩은 바뀐 날에만 올린다', () => {
  const make = (known) => bundle([pictured], '2026-12-28', [], { list: shots, known }).files;
  assert.deepStrictEqual(make({ night: shots.night }), ['posts.json', 'issues.json', 'photos.json', 'photo/mood.jpg']);
  assert.deepStrictEqual(make({ ...shots, night: { ...shots.night, focus: '10% 50%' } }), ['posts.json', 'issues.json', 'photos.json']); // 설명만 고친 날
  assert.deepStrictEqual(make(shots), ['posts.json', 'issues.json']);
});

test('편집실 글에는 카드와 같은 두 색이 있다', () => {
  assert.deepStrictEqual(deskPost(pictured, files, [pictured], shots).tone, { light: '#FF8FBF', dark: '#111111' });
  const own = issue({ ink: '노랑' });
  assert.strictEqual(deskPost(own, files, [own], shots).tone.light, '#FFD91A'); // 글에 고른 색이 먼저다
});
