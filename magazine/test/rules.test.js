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

test('당분간 "AI"라는 글자를 독자에게 보이는 글에 쓰지 않는다', () => {
  assert.match(errs(make.issue({ why: { title: '가', body: ['AI한테 물어보세요.'] } })), /"AI"/);
  assert.match(errs(make.issue({ caption: { hook: '가', tags: ['AI활용법'] } })), /"AI"/);
  assert.doesNotMatch(errs(make.issue({ why: { title: '가', body: ['챗GPT한테 물어보세요.'] } })), /"AI"/);
});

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

const shots = {
  night: { file: 'night.jpg', by: '문화재청', licence: '공공누리 1유형', source: 'https://example.org/a', shows: '밤의 온실', kind: 'place', taken: '2013' },
  hall: { file: 'hall.jpg', by: '가나', licence: 'CC BY-SA 4.0', source: 'https://example.org/b', shows: '박물관 야경', kind: 'place', taken: '2017' },
  mood: { file: 'mood.jpg', by: 'Adobe Stock', licence: 'Adobe Stock', source: 'https://example.org/c', shows: '전구', kind: 'mood' },
};
const pictured = (cover, photo, more) => make.issue({ cover: { title: '가', sub: '나', photo: cover, ...more }, places: [make.place(photo ? { photo } : {})] });

test('사진첩에 없는 사진과 쓸 수 없는 사진은 막는다', () => {
  assert.match(check(pictured('nope'), [], shots).errors.join('\n'), /사진첩에 없는 사진이에요 \(nope\)/);
  assert.match(check(pictured('hall', undefined, { layout: 'full' }), [], shots).errors.join('\n'), /표지.*CC BY-SA 4\.0/s);
  assert.deepEqual(check(pictured('hall', undefined, { layout: 'page' }), [], shots).errors, []); // 글자가 사진 밖에 있으면 된다
  assert.deepEqual(check(pictured('night', 'hall'), [], shots).errors, []);
});

test('장소 칸에는 그곳을 찍은 사진만 쓴다', () => {
  assert.match(check(pictured('mood', 'mood'), [], shots).errors.join('\n'), /가나 미술관.*그곳을 찍은 사진만/s);
  assert.deepEqual(check(pictured('mood'), [], shots).errors, []);
});

test('광고에는 이름을 밝히고 빌린 사진을 쓰지 않는다', () => {
  const ad = { ...pictured('mood', 'hall'), sponsor: { name: '가나 공방' } };
  assert.match(check(ad, Array.from({ length: 9 }, (_, i) => make.issue({ id: `80${i}-x`, date: '2026-12-21' })), shots).errors.join('\n'), /광고주에게 받은 사진/);
});

test('표지 사진을 30일 안에 또 쓰면 알려 준다', () => {
  const again = check(pictured('night'), [make.issue({ id: '901-b', date: '2026-12-21', cover: { title: '가', sub: '나', layout: 'sheet', photos: ['hall', 'night'] } })], shots).warnings.join('\n');
  assert.match(again, /표지 사진.*2026-12-21/);
  assert.doesNotMatch(check(pictured('night'), [], shots).warnings.join('\n'), /표지 사진/);
});

test('화면을 채우는 표지에 작은 사진을 쓰면 막는다', () => {
  const small = { ...shots, night: { ...shots.night, width: 960, height: 1400 } };
  assert.match(check(pictured('night', undefined, { layout: 'full' }), [], small).errors.join('\n'), /작아요/);
  assert.deepEqual(check(pictured('night', undefined, { layout: 'page' }), [], small).errors, []);
});

test('표지의 짜임과 색은 정해 둔 것만 쓴다', () => {
  assert.match(errs(make.issue({ cover: { title: '가', sub: '나', layout: 'poster' } })), /없는 짜임.*poster/);
  assert.match(errs(make.issue({ ink: '금색' })), /없는 색.*금색/);
  assert.match(errs(make.issue({ cover: { title: '가', sub: '나', photo: 'night', at: 'below' } })), /cover\.at.*below/);
  assert.match(errs(make.issue({ cover: { title: '가', sub: '나', layout: 'sheet', photos: ['night'] } })), /두세 장/);
});

const cover = (id, date, layout, ink, at) => make.issue({ id, date, ink, cover: { title: '가', sub: '나', photo: 'night', layout, at } });
const near = (one, ...others) => check(one, others, shots).warnings.join('\n');

test('바로 앞이나 뒤의 글과 표지 짜임이나 색이 같으면 알린다', () => {
  const before = cover('901-b', '2026-12-25', 'full', '하늘', 'top');
  const after = cover('902-c', '2026-12-29', 'page', '보라', 'bottom');
  assert.match(near(cover('900-a', '2026-12-28', 'full', '빨강', 'bottom'), before, after), /표지 짜임이 같아요.*2026-12-25/);
  assert.match(near(cover('900-a', '2026-12-28', 'sheet', '보라'), before, after), /색이 같아요.*2026-12-29/);
  assert.doesNotMatch(near(cover('900-a', '2026-12-28', 'page', '빨강', 'right'), before, after), /같아요/); // 같은 page여도 글자 자리가 다르면 다른 짜임이다
  assert.doesNotMatch(near(cover('900-a', '2026-12-28', 'full', '빨강', 'right'), before, after), /같아요/); // 제목을 세로로 세우면 다른 짜임이다
  assert.doesNotMatch(near(cover('900-a', '2026-12-28', 'full', '하늘', 'top'), after, cover('903-d', '2026-12-24', 'full', '하늘', 'top'), { ...before, ink: '초록', cover: { ...before.cover, layout: 'sheet' } }), /같아요/); // 바로 옆 글만 본다
});

test('글자만 있는 표지가 잦으면 알린다', () => {
  const words = ['2026-12-21', '2026-12-23'].map((d, i) => cover(`80${i}-w`, d, 'word', '노랑'));
  const between = cover('803-p', '2026-12-25', 'full', '하늘');
  assert.match(near(cover('900-a', '2026-12-28', 'word', '빨강'), ...words, between), /글자만 있는 표지/);
  assert.doesNotMatch(near(cover('900-a', '2026-12-28', 'word', '빨강'), words[0], between), /글자만 있는 표지/);
});

test('참고 사진 표지가 이어지면 알린다', () => {
  const mood = (id, date, layout) => make.issue({ id, date, cover: { title: '가', sub: '나', photo: 'mood', layout } });
  assert.match(near(mood('900-a', '2026-12-28', 'page'), mood('901-b', '2026-12-25', 'full')), /참고 사진 표지가 이어져요/);
  assert.doesNotMatch(near(mood('900-a', '2026-12-28', 'page'), cover('901-b', '2026-12-25', 'full')), /참고 사진/);
});

test('말투 검사도 함께 한다', () => {
  assert.match(errs(make.issue({ why: { title: '가', body: ['다양한 작품이 있어요.'] } })), /기계가 쓴 티/);
});

test('사진 이름과 자리는 독자가 읽는 글로 보지 않는다', () => {
  const i = make.issue({ cover: { title: '가', sub: '나', photo: '인생', focus: '핫플', light: '강추', dark: '미친', photos: ['최고의'], focuses: ['대박'], face: '강추' }, ink: '빨강' });
  assert.doesNotMatch(check(i).errors.join('\n'), /부풀린/);
});

test('추천 이유와 단계의 사진도 사진첩에 있고 쓸 수 있는 것인지 본다', () => {
  const g = (photo) => make.issue({ kind: 'guide', category: 'ai', date: '2027-01-01', places: undefined, cover: { title: '가', sub: '나', photo: 'mood' }, why: { title: '가', body: ['나'], photo }, steps: [{ title: '다', body: ['라'], photo }], wrap: { title: '끝', body: ['가'] } });
  const bad = check(g('nope'), [], shots).errors.join('\n');
  assert.match(bad, /추천 이유: 사진첩에 없는 사진/);
  assert.match(bad, /다: 사진첩에 없는 사진/);
  assert.deepEqual(check(g('mood'), [], shots).errors, []); // 장소가 아니라 분위기를 보여 주는 자리다
  assert.deepEqual(check(g('hall'), [], shots).errors, []); // 글자를 얹지 않으니 CC BY-SA도 된다
});

for (const dull of ['밤의 미술관을 만나 보세요', '특별한 경험이 기다려요', '단순한 전시가 아니라 하루의 쉼표예요', '이번 주를 놓치지 마세요', '밤 9시까지 — 매주 수요일']) {
  test(`어디서나 보는 홍보 문구를 막는다: ${dull.slice(0, 9)}`, () => {
    assert.match(errs(make.issue({ why: { title: '가', body: [dull] } })), /흔한 문구/);
  });
}

test('가 보지 않으면 알 수 없는 느낌은 근거를 확인하라고 알린다', () => {
  const warn = (reason) => check(make.issue({ places: [make.place({ reason })] })).warnings.join('\n');
  for (const w of ['평일 저녁에는 조용해요.', '분위기가 좋아요.', '의자가 편해요.', '커피가 맛있어요.']) assert.match(warn(w), /가 보지 않으면/, w);
  assert.doesNotMatch(warn('작품이 열두 점뿐이라 한 시간이면 충분해요.'), /가 보지 않으면/);
});

test('표지 제목이 세 줄을 넘거나 한 줄이 길면 알린다', () => {
  const warn = (title) => check(make.issue({ cover: { title, sub: '나' } })).warnings.join('\n');
  assert.match(warn('수요일엔 밤 9시까지\n여는 전시 3곳'), /표지 제목/);
  assert.match(warn('천 원\n짜리\n밤\n산책'), /표지 제목/);
  assert.doesNotMatch(warn('8시에\n불이\n꺼진다'), /표지 제목/);
  assert.doesNotMatch(warn('책 읽을 곳\n가방은 역에'), /표지 제목/);
});

test('캡션 첫 줄이 길면 피드에서 잘린다고 알린다', () => {
  const warn = (hook) => check(make.issue({ caption: { hook, body: '', tags: [] } })).warnings.join('\n');
  assert.match(warn('가'.repeat(61)), /첫 줄/);
  assert.doesNotMatch(warn('퇴근 후에도 문을 여는 미술관이 있어요.'), /첫 줄/);
});

test('장소 카드에 싣는 가격과 위치는 한 줄이다. 길면 card에 짧게 적게 한다', () => {
  const long = 'R석 77,000원, S석 66,000원, A석 55,000원';
  assert.match(errs(make.issue({ places: [make.place({ price: long })] })), /card\.price/);
  assert.doesNotMatch(errs(make.issue({ places: [make.place({ price: long, card: { price: '55,000~77,000원' } })] })), /card\.price/);
  assert.match(errs(make.issue({ places: [make.place({ where: '용산구 회나무로39길 33, 이태원역에서 약 700m' })] })), /card\.where/);
});

test('표지에서 크게 키울 줄은 제목의 한 줄과 똑같아야 한다', () => {
  const cover = { title: '구두 벗고\n스케이트\n1,000원', sub: '서울광장', key: '1,000' };
  assert.match(errs(make.issue({ cover })), /cover\.key/);
  assert.doesNotMatch(errs(make.issue({ cover: { ...cover, key: '1,000원' } })), /cover\.key/);
});

test('표지의 둘째 장 물음은 18자 안이고, 없으면 알려 준다', () => {
  const cover = (next) => ({ title: '가\n나', sub: '다', next });
  assert.match(errs(make.issue({ cover: cover('이 물음은 열여덟 글자를 훨씬 넘기는 긴 문장이에요') })), /cover\.next/);
  assert.match(check(make.issue()).warnings.join('\n'), /둘째 장/);
  assert.doesNotMatch(check(make.issue({ cover: cover('왜 8시냐면') })).warnings.join('\n'), /둘째 장/);
});
