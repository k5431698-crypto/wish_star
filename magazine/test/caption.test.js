const { test } = require('node:test');
const assert = require('node:assert/strict');
const { caption, altTexts } = require('../lib/caption');
const make = require('./helpers');

test('캡션에 가격·시간·위치·예약·공식 주소가 모두 들어간다', () => {
  const c = caption(make.issue());
  for (const s of ['가나 미술관', '무료', '입장 마감 20:00', '시청역', '예약 없이', 'example.org/visit', '#퇴근후']) assert.ok(c.includes(s), s);
});

test('캡션은 확인한 날짜와 계산 기준을 밝힌다', () => {
  const c = caption(make.issue());
  assert.match(c, /2026\.12\.27/);
  assert.match(c, /7시 출발/);
});

test('광고 글은 첫 줄에 광고라고 쓴다', () => {
  const c = caption(make.issue({ sponsor: { name: '가나 미술관' } }));
  assert.match(c.split('\n')[0], /^\[광고\]/);
});

test('광고가 아닌 글에는 광고 표시가 없다', () => {
  assert.ok(!caption(make.issue()).includes('[광고]'));
});

test('AI 활용법은 프롬프트 전문을 캡션에 공개한다', () => {
  const g = make.issue({ kind: 'guide', places: undefined, steps: [{ title: '붙여 넣기', body: ['복사하세요'], prompt: '나는 서울 직장인이야.\n오늘 저녁을 짜 줘.' }], wrap: { title: '끝', body: ['가'] } });
  assert.ok(caption(g).includes('나는 서울 직장인이야.\n오늘 저녁을 짜 줘.'));
});

test('카드마다 대체 텍스트를 하나씩 만든다', () => {
  const a = altTexts(make.issue());
  assert.equal(a.length, 4);
  assert.match(a[2], /가나 미술관.*무료/s);
});

test('누를 수 없는 주소와 복사할 수 없는 프롬프트는 프로필 링크로 안내한다', () => {
  const booked = make.issue({ places: [make.place({ booking: { need: 'required', how: '미리 예약해요', url: 'https://example.org/book' } })] });
  assert.match(caption(booked), /예약 페이지는 프로필 링크에서/);
  const steps = (prompt) => ({ kind: 'guide', places: undefined, steps: [{ title: '가', body: ['나'], prompt }], wrap: { title: '끝', body: ['가'] } });
  assert.match(caption(make.issue(steps('저녁을 짜 줘.'))), /붙여 넣을 글은 프로필 링크에서/);
  assert.doesNotMatch(caption(make.issue(steps())), /프로필 링크/);
});

test('예약이 필요 없는 곳만 있으면 예약 페이지라고 하지 않는다', () => {
  const c = caption(make.issue());
  assert.match(c, /안내 페이지는 프로필 링크에서/);
  assert.doesNotMatch(c, /예약 페이지/);
});

const shots = {
  night: { file: 'night.jpg', by: '문화재청', licence: '공공누리 1유형', source: 'https://example.org/a', shows: '밤의 온실', kind: 'place', taken: '2013' },
  mood: { file: 'mood.jpg', by: 'Adobe Stock', licence: 'Adobe Stock', source: 'https://example.org/c', shows: '불 켜진 사무실', kind: 'mood' },
};

test('캡션 끝에 쓴 사진의 출처를 한 줄에 한 번씩만 적는다', () => {
  const i = make.issue({ cover: { title: '가', sub: '나', photo: 'mood' }, places: [make.place({ photo: 'night' }), make.place({ name: '다라', photo: 'night' })] });
  const c = caption(i, shots);
  const credit = c.split('\n').filter((l) => l.startsWith('사진 '));
  assert.deepStrictEqual(credit, ['사진 문화재청(2013), 공공누리 1유형 / 참고 사진 Adobe Stock']);
  assert.ok(c.indexOf('참고 사진') < c.indexOf('#퇴근후'));
  assert.doesNotMatch(caption(make.issue(), shots), /사진/);
});

test('대체 텍스트는 사진에 무엇이 있는지도 말한다', () => {
  const a = altTexts(make.issue({ cover: { title: '가', sub: '나', photo: 'mood' }, places: [make.place({ photo: 'night' })] }), shots);
  assert.match(a[0], /사진: 불 켜진 사무실/);
  assert.match(a[2], /사진: 밤의 온실/);
  assert.doesNotMatch(altTexts(make.issue())[0], /사진/);
  const g = altTexts(make.issue({ kind: 'guide', places: undefined, why: { title: '가', body: ['나'], photo: 'mood' }, steps: [{ title: '다', body: ['라'], photo: 'night' }], wrap: { title: '끝', body: ['가'] } }), shots);
  assert.match(g[1], /사진: 불 켜진 사무실/);
  assert.match(g[2], /사진: 밤의 온실/);
});

test('카드에서 뺀 주의할 점은 캡션에 적는다', () => {
  const c = caption(make.issue({ places: [make.place({ caution: '1월 1일은\n쉬어요.' })] }));
  assert.ok(c.includes('1월 1일은 쉬어요.'), c);
});

test('대체 텍스트의 표지 설명에 둘째 장 물음도 들어간다', () => {
  assert.ok(altTexts(make.issue({ cover: { title: '가', sub: '나', next: '왜 8시냐면' } }))[0].includes('왜 8시냐면'));
});
