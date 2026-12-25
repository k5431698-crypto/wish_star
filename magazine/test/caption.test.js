const { test } = require('node:test');
const assert = require('node:assert/strict');
const { caption, altTexts } = require('../lib/caption');
const make = require('./helpers');

test('캡션에 가격·시간·위치가 모두 들어간다', () => {
  const c = caption(make.issue());
  for (const s of ['가나 미술관', '무료', '입장 마감 20:00', '시청역', '#퇴근후']) assert.ok(c.includes(s), s);
});

test('캡션에는 눌리지 않는 주소를 적지 않고, 예약이 필요한 곳만 예약을 말한다', () => {
  const c = caption(make.issue());
  assert.doesNotMatch(c, /example\.org|예약 없이|가격 |시간 |위치 /);
  const booked = caption(make.issue({ places: [make.place({ booking: { need: 'required', how: '티켓링크에서 예매해요', url: 'https://example.org/book' } })] }));
  assert.match(booked, /예약 필수\. 티켓링크에서 예매해요/);
  assert.doesNotMatch(booked, /example\.org/);
});

test('캡션 끝 한 줄에 확인한 날과 프로필 링크만 적는다', () => {
  assert.match(caption(make.issue()), /\n12월 27일에 확인했어요\. 안내 페이지는 프로필 링크에 있어요\.\n/);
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

test('복사할 수 없는 글은 프로필 링크로 안내한다', () => {
  const steps = (prompt) => ({ kind: 'guide', places: undefined, steps: [{ title: '가', body: ['나'], prompt }], wrap: { title: '끝', body: ['가'] } });
  assert.match(caption(make.issue(steps('저녁을 짜 줘.'))), /붙여 넣을 글은 프로필 링크에/);
  assert.doesNotMatch(caption(make.issue(steps())), /프로필 링크/);
});

const shots = {
  night: { file: 'night.jpg', by: '문화재청', licence: '공공누리 1유형', source: 'https://example.org/a', shows: '밤의 온실', kind: 'place', taken: '2013' },
  mood: { file: 'mood.jpg', by: 'Adobe Stock', licence: 'Adobe Stock', source: 'https://example.org/c', shows: '불 켜진 사무실', kind: 'mood' },
};

test('사진 찍은 사람은 캡션에 늘어놓지 않고, 밝혀야 하는 사진이 있을 때만 링크 모음에 있다고 알린다', () => {
  const c = caption(make.issue({ places: [make.place({ photo: 'night' })] }), shots);
  assert.doesNotMatch(c, /문화재청|공공누리/);
  assert.match(c, /안내 페이지와 사진 출처는 프로필 링크에 있어요/);
  assert.doesNotMatch(caption(make.issue({ why: { title: '가', body: ['나'], photo: 'mood' } }), shots), /사진 출처/);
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

test('카드에서 뺀 주의할 점은 첫 문장만 캡션에 적는다', () => {
  const c = caption(make.issue({ places: [make.place({ caution: '1월 1일은\n쉬어요. 주차는 어려워요.' })] }));
  assert.ok(c.includes('1월 1일은 쉬어요.') && !c.includes('주차'), c);
});

test('대체 텍스트의 표지 설명에 둘째 장 물음도 들어간다', () => {
  assert.ok(altTexts(make.issue({ cover: { title: '가', sub: '나', next: '왜 8시냐면' } }))[0].includes('왜 8시냐면'));
});
