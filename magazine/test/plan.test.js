const { test } = require('node:test');
const assert = require('node:assert/strict');
const plan = require('../lib/plan');

test('4주 20편의 비중이 전시 40 · 취미 25 · 공간 20 · AI 15가 된다', () => {
  const slots = plan.slots('2026-12-28', 20);
  const count = {};
  for (const s of slots) count[s.category] = (count[s.category] || 0) + 1;
  assert.deepEqual(count, { exhibit: 8, hobby: 5, space: 4, ai: 3 });
});

test('주말에는 발행 칸이 없다', () => {
  const days = plan.slots('2026-12-28', 20).map((s) => s.weekday);
  assert.ok(!days.includes('토') && !days.includes('일'));
});

test('시작일이 주말이면 다음 월요일부터 센다', () => {
  assert.equal(plan.slots('2027-01-02', 1)[0].date, '2027-01-04');
});

test('다음 빈 칸은 이미 글이 있는 날을 건너뛴다', () => {
  const issues = [{ date: '2026-12-28', category: 'exhibit' }, { date: '2026-12-29', category: 'hobby' }];
  const next = plan.nextOpen(issues, '2026-12-28', 2);
  assert.deepEqual(next.map((s) => s.date), ['2026-12-30', '2026-12-31']);
});

test('소개 글은 발행 칸과 비중 계산에서 뺀다', () => {
  const issues = [{ date: '2026-12-28', category: 'intro' }];
  assert.equal(plan.nextOpen(issues, '2026-12-28', 1)[0].date, '2026-12-28');
});

test('광고 비중은 최근 20편을 기준으로 센다', () => {
  const issues = Array.from({ length: 30 }, (_, i) => ({
    date: plan.slots('2026-12-28', 30)[i].date, category: 'exhibit', sponsor: i >= 10 && i < 15 ? { name: 'x' } : null,
  }));
  assert.equal(plan.adShare(issues), 0.25);
});

test('빈칸이 공휴일이면 이름을 함께 알려 준다', () => {
  const [fri, mon] = plan.nextOpen([], '2027-01-01', 2);
  assert.equal(fri.holiday, '새해 첫날');
  assert.equal(mon.holiday, undefined);
  assert.equal(plan.HOLIDAYS['2027-02-09'], '설 연휴 대체공휴일');
});

// 안 올린 글 미루기. 날짜는 2027년 1월, 월·수가 전시, 화가 취미, 목이 공간
const queue = (list) => list.map(([id, category, date, expires = null]) => ({ id, category, date, expires }));
const moved = (r) => Object.fromEntries(r.moves.map((m) => [m.id, m.to]));

test('밀린 글이 없으면 아무 날짜도 바꾸지 않는다', () => {
  const issues = queue([['a', 'exhibit', '2027-01-04'], ['b', 'hobby', '2027-01-05']]);
  assert.deepEqual(plan.reflow(issues, { today: '2027-01-04' }), { moves: [], late: [] });
});

test('못 올린 글은 같은 분야의 다음 칸으로 가고 뒤의 글도 차례로 밀린다', () => {
  const issues = queue([['mon', 'exhibit', '2027-01-04'], ['tue', 'hobby', '2027-01-05'], ['wed', 'exhibit', '2027-01-06'], ['next', 'exhibit', '2027-01-13']]);
  assert.deepEqual(moved(plan.reflow(issues, { today: '2027-01-05' })), { mon: '2027-01-06', wed: '2027-01-11' });
});

test('올린 글은 그대로 두고 자리도 비우지 않는다', () => {
  const issues = queue([['done', 'exhibit', '2027-01-04'], ['late', 'exhibit', '2026-12-30'], ['today', 'exhibit', '2027-01-06']]);
  assert.deepEqual(moved(plan.reflow(issues, { today: '2027-01-04', done: ['done'] })), { late: '2027-01-06', today: '2027-01-11' });
});

test('보류한 글은 같은 분야의 맨 뒤로 보낸다', () => {
  const issues = queue([['a', 'exhibit', '2027-01-04'], ['b', 'exhibit', '2027-01-06'], ['c', 'exhibit', '2027-01-11']]);
  assert.deepEqual(moved(plan.reflow(issues, { today: '2027-01-04', held: ['a'] })), { a: '2027-01-13' });
});

test('새 날짜가 유효 기간을 넘기면 옮기지 않고 따로 알린다', () => {
  const issues = queue([['old', 'exhibit', '2027-01-04', '2027-01-05'], ['ok', 'exhibit', '2027-01-06', '2027-01-31']]);
  assert.deepEqual(plan.reflow(issues, { today: '2027-01-05' }), { moves: [], late: ['old'] });
});

test('소개 글은 남은 첫 발행일로 따라간다', () => {
  const issues = queue([['intro', 'intro', '2026-12-28'], ['mon', 'exhibit', '2026-12-28']]);
  assert.deepEqual(moved(plan.reflow(issues, { today: '2027-01-02' })), { intro: '2027-01-04', mon: '2027-01-04' });
});

test('피드에서 앞뒤로 놓이는 글을 날짜 차례로 고른다', () => {
  const all = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-04', '2027-01-05', '2027-01-06'].map((date, i) => ({ id: `00${i}-a`, date, ...(i === 3 ? { hold: true } : {}) }));
  assert.deepStrictEqual(plan.around(all[4], all).map((i) => i.id), ['000-a', '001-a', '002-a', '004-a', '005-a', '006-a']); // 보류한 글은 빼고, 앞 셋과 뒤 둘
  assert.deepStrictEqual(plan.around(all[0], all).map((i) => i.id), ['000-a', '001-a', '002-a']);
});
