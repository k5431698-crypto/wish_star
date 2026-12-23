const { test } = require('node:test');
const assert = require('node:assert/strict');
const { check } = require('../lib/rules');
const make = require('./helpers');

const errs = (issue, all = []) => check(issue, all).errors.join('\n');

test('기준을 지킨 글은 오류가 없다', () => {
  assert.equal(errs(make.issue()), '');
});

for (const field of ['price', 'hours', 'where', 'reason']) {
  test(`장소에 ${field} 정보가 없으면 막는다`, () => {
    assert.match(errs(make.issue({ places: [make.place({ [field]: '' })] })), new RegExp(field));
  });
}

test('예약 방법이 없으면 막는다', () => {
  assert.match(errs(make.issue({ places: [make.place({ booking: { need: 'none', how: '', url: 'https://example.org' } })] })), /예약/);
});

test('7시에 출발해서 못 가는 곳이 하나라도 있으면 막는다', () => {
  const late = make.place({ name: '일찍 닫는 곳', evenings: [{ days: ['수'], type: 'open', lastEntry: '17:00', close: '18:00' }] });
  assert.match(errs(make.issue({ places: [make.place(), late] })), /일찍 닫는 곳.*7시/);
});

test('출처가 없으면 막는다', () => {
  assert.match(errs(make.issue({ places: [make.place({ sources: [] })] })), /출처/);
});

test('확인한 지 14일이 넘은 정보는 막는다', () => {
  const old = make.place({ sources: [{ label: 'x', url: 'https://example.org', checked: '2026-12-01', how: 'page' }] });
  assert.match(errs(make.issue({ places: [old] })), /14일/);
});

test('검색으로만 확인한 정보는 막지 않고 직접 확인하라고 알린다', () => {
  const soft = make.place({ sources: [{ label: 'x', url: 'https://example.org', checked: '2026-12-27', how: 'search' }] });
  const r = check(make.issue({ places: [soft] }));
  assert.deepEqual(r.errors, []);
  assert.match(r.warnings.join('\n'), /직접/);
});

test('발행일에 이미 끝난 정보면 막는다', () => {
  assert.match(errs(make.issue({ expires: '2026-12-20' })), /유효/);
});

for (const bait of ['댓글에 "전시" 남기면 링크 보내드려요', '팔로우하면 프롬프트를 드려요', '링크는 DM 주세요']) {
  test(`댓글·팔로우 유도 문구를 막는다: ${bait.slice(0, 8)}`, () => {
    const i = make.issue();
    i.caption.body = bait;
    assert.match(errs(i), /유도/);
  });
}

test('부풀린 말을 막는다', () => {
  const i = make.issue();
  i.cover.title = '인생 전시 4곳';
  assert.match(errs(i), /인생/);
});

test('협찬을 받았다는 말이 있는데 광고로 표시하지 않으면 막는다', () => {
  const i = make.issue();
  i.caption.body = '입장권을 제공받아 다녀왔어요.';
  assert.match(errs(i), /광고/);
});

test('광고가 최근 20편의 20%를 넘으면 막는다', () => {
  const plan = require('../lib/plan');
  const days = plan.slots('2026-12-28', 20);
  const all = days.map((d, n) => make.issue({ id: `9${n}`, date: d.date, category: d.category, sponsor: n < 5 ? { name: '공방' } : null }));
  const r = check(all[4], all);
  assert.match(r.errors.join('\n'), /20%/);
});

test('날짜와 요일이 어긋나면 막는다', () => {
  const i = make.issue();
  i.why.body = ['12월 30일(목)에 가 보세요.'];
  assert.match(errs(i), /12월 30일.*수/);
});

test('해가 바뀐 날짜도 요일을 맞춰 본다', () => {
  const i = make.issue();
  i.why.body = ['1월 8일(금)에 열려요.'];
  assert.equal(errs(i), '');
});

test('해시태그는 5개까지만 허용한다', () => {
  const i = make.issue();
  i.caption.tags = ['하나', '둘', '셋', '넷', '다섯', '여섯'];
  assert.match(errs(i), /해시태그/);
});

test('카드가 10장을 넘으면 막는다', () => {
  const many = Array.from({ length: 9 }, (_, n) => make.place({ name: `곳${n}` }));
  assert.match(errs(make.issue({ places: many })), /10장/);
});

test('요일별 분야와 다른 칸에 넣으면 막는다', () => {
  assert.match(errs(make.issue({ category: 'space' })), /월요일/);
});

test('30일 안에 소개한 곳을 다시 소개하면 알린다', () => {
  const before = make.issue({ id: '899', date: '2026-12-21' });
  const r = check(make.issue(), [before]);
  assert.match(r.warnings.join('\n'), /가나 미술관/);
});

test('활용법 글은 단계가 있어야 한다', () => {
  const g = make.issue({ kind: 'guide', category: 'ai', date: '2027-01-01', places: undefined, steps: [], wrap: { title: '끝', body: ['가'] } });
  assert.match(errs(g), /단계/);
});

test('없는 그림 이름을 쓰면 막는다', () => {
  assert.match(errs(make.issue({ places: [make.place({ icon: 'unicorn' })] })), /unicorn/);
});

test('실제로 없는 요일을 쓰면 막는다', () => {
  assert.match(errs(make.issue({ places: [make.place({ evenings: [{ days: ['수요일'], type: 'open', lastEntry: null, close: '21:00' }] })] })), /요일/);
});

test('장소의 시작일, 종료일, 쉬는 날은 날짜로 적고 순서가 맞아야 한다', () => {
  const at = (patch) => errs(make.issue({ places: [make.place(patch)] }));
  assert.equal(at({ from: '2027-01-14', until: '2027-04-04', closed: ['2027-02-07'] }), '');
  assert.equal(at({ closed: ['공휴일'] }), '');
  assert.match(at({ from: '1월 14일' }), /날짜는 2027-01-14처럼/);
  assert.match(at({ closed: ['설날'] }), /날짜는 2027-01-14처럼/);
  assert.match(at({ from: '2027-04-04', until: '2027-01-14' }), /시작일이 종료일보다 늦어요/);
  assert.match(at({ until: '2026-12-20' }), /발행일 전에 끝나요/);
});

test('공휴일에 나가는 장소 글은 그날 문을 여는지 확인하라고 알린다', () => {
  const warn = (date, patch = {}) => check(make.issue({ date, category: 'exhibit', expires: null, ...patch })).warnings.join('\n');
  assert.match(warn('2027-03-01'), /삼일절/);
  assert.doesNotMatch(warn('2027-03-03'), /공휴일/);
});
