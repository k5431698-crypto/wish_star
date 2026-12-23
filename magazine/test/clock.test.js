const { test } = require('node:test');
const assert = require('node:assert/strict');
const clock = require('../lib/clock');

test('입장 마감이 7시 반보다 빠르면 못 가는 곳으로 판정한다', () => {
  const r = clock.judge({ type: 'open', lastEntry: '19:00', close: '20:00' });
  assert.equal(r.ok, false);
  assert.match(r.why, /입장 마감/);
});

test('들어가도 머물 시간이 1시간이 안 되면 못 가는 곳으로 판정한다', () => {
  const r = clock.judge({ type: 'open', lastEntry: null, close: '20:15' });
  assert.equal(r.ok, false);
  assert.match(r.why, /45분/);
});

test('밤 9시까지 여는 곳은 7시 반부터 1시간 30분 머물 수 있다', () => {
  const r = clock.judge({ type: 'open', lastEntry: '20:30', close: '21:00' });
  assert.equal(r.ok, true);
  assert.equal(r.stay, 90);
});

test('7시 반에 시작하는 공연은 늦으므로 싣지 않는다', () => {
  const r = clock.judge({ type: 'show', start: '19:30', minutes: 100 });
  assert.equal(r.ok, false);
  assert.match(r.why, /시작/);
});

test('8시에 시작하는 110분 공연은 9시 50분에 끝난다', () => {
  const r = clock.judge({ type: 'show', start: '20:00', minutes: 110 });
  assert.equal(r.ok, true);
  assert.equal(clock.toClock(r.end), '21:50');
});

test('끝나는 시각을 직접 적은 회차도 판정한다', () => {
  const r = clock.judge({ type: 'show', start: '20:30', end: '21:30' });
  assert.equal(r.ok, true);
  assert.equal(r.stay, 60);
});

test('시각을 읽기 쉬운 말로 바꾼다', () => {
  assert.equal(clock.say('21:00'), '9시');
  assert.equal(clock.say('20:30'), '8시 30분');
  assert.equal(clock.say('00:30'), '밤 12시 30분');
  assert.equal(clock.span(90), '1시간 30분');
  assert.equal(clock.span(60), '1시간');
  assert.equal(clock.span(45), '45분');
});

test('요일표에는 7시 출발로 갈 수 있는 요일만 나온다', () => {
  const place = { evenings: [
    { days: ['화', '수', '목'], type: 'open', lastEntry: '19:00', close: '20:00' },
    { days: ['금'], type: 'open', lastEntry: '20:00', close: '21:00' },
  ] };
  assert.deepEqual(clock.week(place), { 월: '', 화: '', 수: '', 목: '', 금: '9시', 토: '', 일: '' });
});

test('시간 막대는 갈 수 있는 일정 중 가장 오래 머무는 것을 쓴다', () => {
  const place = { evenings: [
    { days: ['월'], type: 'open', lastEntry: null, close: '21:00' },
    { days: ['화'], type: 'open', lastEntry: null, close: '22:00' },
  ] };
  assert.equal(clock.best(place).close, '22:00');
  assert.equal(clock.best({ evenings: [{ days: ['월'], type: 'open', lastEntry: null, close: '18:00' }] }), null);
});

test('시간 막대 구간은 이동, 여유, 공연 순서로 빈틈없이 이어진다', () => {
  const s = clock.segments({ type: 'show', start: '20:00', minutes: 110 });
  assert.deepEqual(s.map((x) => x.kind), ['move', 'slack', 'show']);
  for (let i = 1; i < s.length; i++) assert.equal(s[i].from, s[i - 1].to);
  assert.equal(clock.toClock(s[0].from), '19:00');
  assert.equal(clock.toClock(s.at(-1).to), '21:50');
});

test('요일을 정확히 계산한다', () => {
  assert.equal(clock.weekday('2026-12-30'), '수');
  assert.equal(clock.weekday('2027-01-01'), '금');
});

test('요일 묶음을 말로 바꾼다', () => {
  assert.strictEqual(clock.dayText(['월', '화', '수', '목', '금', '토', '일']), '매일');
  assert.strictEqual(clock.dayText(['월', '화', '수', '목', '금']), '평일');
  assert.strictEqual(clock.dayText(['화', '수', '목', '금']), '화~금요일');
  assert.strictEqual(clock.dayText(['토', '수']), '수·토요일');
  assert.strictEqual(clock.dayText(['금']), '금요일');
});
