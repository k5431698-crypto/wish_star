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
  assert.match(caption(make.issue()), /예약 페이지는 프로필 링크에서/);
  const steps = (prompt) => ({ kind: 'guide', places: undefined, steps: [{ title: '가', body: ['나'], prompt }], wrap: { title: '끝', body: ['가'] } });
  assert.match(caption(make.issue(steps('저녁을 짜 줘.'))), /프롬프트는 프로필 링크에서/);
  assert.doesNotMatch(caption(make.issue(steps())), /프로필 링크/);
});
