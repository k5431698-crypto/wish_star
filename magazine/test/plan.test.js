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
