const test = require('node:test');
const assert = require('node:assert');
const { cards, story, colours, stops, INKS } = require('../lib/cards');
const { cardCount } = require('../lib/rules');
const { issue, place } = require('./helpers');

const names = (i) => cards(i).map((c) => c.name);
const html = (i, at, photos) => cards(i, photos)[at].html.replace(/\u00a0/g, ' ');
const photo = (key, more = {}) => ({ src: `data:image/jpeg;base64,${key}`, kind: 'place', dark: '#071633', width: 1400, height: 933, credit: `사진 ${key} 찍은 이`, label: `사진 ${key}, 찍은 이`, ...more });
const [NIGHT, HALL, ROOM] = ['NIGHT', 'HALL', 'ROOM'].map((k) => photo(k));
const photos = { night: NIGHT, hall: HALL, room: ROOM };
const shot = (patch = {}) => issue({ cover: { title: '천 원짜리\n밤 산책', sub: '밤 9시까지 열어요', photo: 'night', ...patch }, places: [place({ photo: 'hall' })] });
const guide = (patch = {}) => issue({ kind: 'guide', places: undefined, steps: [{ title: '시간을 적어요', body: ['남은 시간을 적어요.'], prompt: '[7시]부터 10시까지', icon: 'plan' }], wrap: { title: '이제 저장해요', body: ['내일도 쓸 수 있어요.'] }, ...patch });
const three = (patch = {}) => issue({ places: ['가나', '다라', '마바'].map((short) => place({ name: `${short} 미술관`, short, ...patch })) });
// 사진 칸에 그림 말고 다른 것이 들었는지 본다
const figures = (card) => [...card.matchAll(/<figure[^>]*>(.*?)<\/figure>/gs)].map((m) => m[1].replace(/<img[^>]*>/, '').trim());

test('표지, 추천 이유, 장소, 예약 방법 순서로 나온다', () => {
  const two = issue({ places: [place(), place({ name: '다라 미술관', short: '다라' })] });
  assert.deepStrictEqual(names(two), ['01-cover', '02-why', '03-place', '04-place', '05-booking']);
  assert.strictEqual(cards(two).length, cardCount(two));
});

test('활용법 글은 표지, 추천 이유, 단계, 정리 순서다', () => {
  assert.deepStrictEqual(names(guide()), ['01-cover', '02-why', '03-step', '04-wrap']);
  assert.strictEqual(cards(guide()).length, cardCount(guide()));
});

test('표가 있으면 예약 방법 앞에 한 장 더 나온다', () => {
  const t = issue({ table: { title: '회차', head: ['회차', '시간'], rows: [['1회', '10:00'], ['2회', '20:30']], mark: [1] } });
  assert.deepStrictEqual(names(t), ['01-cover', '02-why', '03-place', '04-table', '05-booking']);
});

test('표지의 짜임은 글마다 고르고, 적지 않으면 사진이 있는지로 정한다', () => {
  for (const layout of ['full', 'page', 'sheet', 'word']) assert.match(html(shot({ layout }), 0, photos), new RegExp(`class="card cover ${layout} `), layout);
  assert.match(html(shot(), 0, photos), /class="card cover page /);
  assert.match(html(issue(), 0), /class="card cover word /);
});

test('어느 짜임이든 표지에는 서명, 제목, 한 줄 설명이 있고 사진 출처 줄은 없다', () => {
  for (const layout of ['full', 'page', 'sheet', 'word']) {
    const cover = html(shot({ layout }), 0, photos);
    for (const s of ['@pm_730_seoul', '<span>천 원짜리</span><span>밤 산책</span>', '밤 9시까지 열어요']) assert.ok(cover.includes(s), `${layout} ${s}`);
    if (layout !== 'word') assert.ok(/<img/.test(cover), layout);
    assert.ok(!cover.includes('class="credit"') && !cover.includes(NIGHT.credit), layout);
  }
  assert.ok(!/<img/.test(html(shot({ layout: 'word' }), 0, photos)));
});

test('제목 자리를 정할 수 있고, 적지 않으면 사진 위에 얹을 때만 사진첩에 적힌 자리를 따른다', () => {
  const low = { ...photos, night: { ...NIGHT, at: 'bottom' } };
  assert.match(html(shot({ at: 'top' }), 0, photos), /class="card cover page at-top/);
  assert.match(html(shot(), 0, { ...photos, night: { ...NIGHT, at: 'top' } }), /class="card cover page at-bottom/); // 글자가 사진 밖에 있으면 상관없다
  assert.match(html(shot({ layout: 'full' }), 0, low), /class="card cover full at-bottom/);
  assert.match(html(shot({ layout: 'full', at: 'top' }), 0, low), /class="card cover full at-top/);
  assert.match(story(shot({ at: 'top' }), photos), /class="card cover page at-top[^"]* tall/);
});

test('사진 묶음 표지는 고른 사진을 쓰고, 고르지 않으면 장소 사진을 차례로 쓴다', () => {
  const two = { ...three(), cover: { title: '전시가\n0원', sub: '세 곳', layout: 'sheet' } };
  two.places.forEach((p, i) => { p.photo = ['hall', 'room', 'night'][i]; });
  const count = (cover) => (cover.match(/<img/g) || []).length;
  assert.strictEqual(count(html(two, 0, photos)), 3);
  assert.ok(html(two, 0, photos).indexOf(HALL.src) < html(two, 0, photos).indexOf(ROOM.src));
  two.cover.photos = ['night', 'hall'];
  assert.strictEqual(count(html(two, 0, photos)), 2);
});

test('글자만 쓰는 표지에는 빈칸을 손글씨로 채운 문장을 넣을 수 있다', () => {
  const cover = html(issue({ cover: { title: '오늘\n뭐 하지', sub: '바꿔 쓰세요', form: '나는 [시청역] 근처에서' } }), 0);
  assert.match(cover, /나는 <i class="pen">시청역<\/i> 근처에서/);
});

test('글자가 차례로 어두워지는 표지는 검은 바탕에 그린다', () => {
  const cover = html(issue({ cover: { title: '8시에\n불이\n꺼진다', sub: '세 편', fade: true } }), 0);
  assert.match(cover, /class="card cover word [^"]*on-black/);
  const shades = [...cover.matchAll(/<i style="opacity:([\d.]+)">/g)].map((m) => Number(m[1]));
  assert.strictEqual(shades.length, 8); // 띄어쓰기를 뺀 글자마다
  assert.ok(shades[0] === 1 && shades.at(-1) >= 0.4 && shades.every((v, i) => i === 0 || v <= shades[i - 1]), shades.join(' '));
});

test('글 한 편의 색은 잉크 하나에서 온다', () => {
  for (const c of cards({ ...shot(), ink: '하늘' }, photos)) assert.ok(c.html.includes(`--ink:${INKS.하늘.fill};--pen:${INKS.하늘.pen}`), c.name);
  assert.strictEqual(colours({ ...shot(), ink: '하늘' }).light, INKS.하늘.fill);
  assert.notStrictEqual(colours(issue()).light, colours(issue({ category: 'hobby' })).light); // 적지 않으면 분야마다 다른 잉크
  for (const [name, { fill, pen }] of Object.entries(INKS)) for (const c of [fill, pen]) assert.match(c, /^#[0-9A-F]{6}$/, name);
});

test('사진 위에는 글자를 얹지 않는다. 표지를 가득 채운 사진만 빼고', () => {
  const long = { ...three({ photo: 'hall' }), cover: shot({ layout: 'sheet' }).cover };
  for (const c of [...cards(long, photos), ...cards(shot(), photos)]) for (const inside of figures(c.html)) assert.strictEqual(inside, '', c.name);
});

const places_ = (i, p) => cards(i, p).filter((c) => /place/.test(c.name)).map((c) => c.html);

test('장소 카드는 모두 같은 틀이다. 이름, 설명, 이유, 가격·시간·위치, 사진 칸, 시간표 순서다', () => {
  const list = places_(three({ photo: 'hall', layout: 'side' }), photos); // 예전에 적어 둔 layout은 무시한다
  for (const card of list) {
    assert.match(card, /^<section class="card place framed"/);
    const at = ['<h2', 'class="what"', 'class="reason"', '<dl', '<figure class="shot"', 'class="times"', '<footer'].map((x) => card.indexOf(x));
    assert.ok(at.every((n, i) => n > (at[i - 1] ?? -1)), at.join(' '));
  }
});

test('사진이 없는 장소는 같은 자리에 잉크 판을 깔고 추천 이유를 크게 적는다', () => {
  const card = html(issue(), 2);
  assert.match(card, /^<section class="card place framed"/);
  assert.match(card, /<div class="shot plate"><p>.*작품이 열두 점뿐이라/s);
  assert.doesNotMatch(card, /class="reason"|<img/);
});

test('안쪽 카드의 제목은 모두 같은 크기다. 남은 자리에 맞춰 키우지 않는다', () => {
  const table = { title: '회차', head: ['회차'], rows: [['1회']] };
  for (const i of [issue(), three(), guide(), issue({ table })]) {
    for (const card of cards(i).slice(1)) {
      assert.doesNotMatch(card.html, /class="wide"|data-grow="(?!1")/, card.name);
      assert.match(card.html, /<h2 class="fit"/, card.name);
    }
  }
});

test('장소 카드에는 가격, 시간, 위치가 있고 출처와 확인일 줄은 없다', () => {
  const card = html(shot(), 2, photos).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const s of ['무료', '8:00 입장 마감', '시청역 1번 출구', '가나 미술관']) assert.ok(card.includes(s), s);
  for (const s of ['확인', '12월 27일', 'HALL, 찍은 이']) assert.ok(!card.includes(s), s);
});

test('시간표는 7시에 출발한 사람이 언제 무엇을 하는지 차례로 적는다', () => {
  const open = { days: ['수'], type: 'open', lastEntry: '20:30', close: '21:00' };
  assert.deepStrictEqual(stops(open), [['7:00', '출발'], ['7:30', '도착'], ['8:30', '입장 마감'], ['9:00', '문 닫음']]);
  assert.deepStrictEqual(stops({ ...open, lastEntry: null, close: '23:00' }), [['7:00', '출발'], ['7:30', '도착'], ['11:00', '문 닫음']]);
  assert.deepStrictEqual(stops({ days: ['화'], type: 'show', start: '20:00', minutes: 110 }), [['7:00', '출발'], ['7:30', '도착'], ['8:00', '시작'], ['9:50', '끝']]);
  assert.strictEqual(stops({ days: ['금'], type: 'show', start: '23:30', minutes: 60 }).at(-1)[0], '12:30');
});

test('어느 장소의 시간표든 퇴근, 도착부터 적고, 마지막 시각은 늘 마지막 칸에 둔다', () => {
  for (const card of places_(three())) {
    assert.match(card, /<b>7:00<\/b>.*<b>7:30<\/b>/s);
    assert.match(card, /<li class="last"><b>9:00<\/b><span>문 닫음/);
    assert.doesNotMatch(card, /brief|tower/);
  }
});

test('장소 카드의 시간표에는 갈 수 있는 요일을 함께 적는다', () => {
  const card = html(issue({ places: [place({ evenings: [{ days: ['수', '토'], type: 'open', lastEntry: '20:00', close: '21:00' }, { days: ['월'], type: 'open', lastEntry: '17:00', close: '18:00' }] })] }), 2);
  assert.match(card, /class="times"[^>]*>.*수·토요일/s);
  assert.match(card, /<b>8:00<\/b><span>입장 마감<\/span>/);
  assert.doesNotMatch(card, /5:00/);
});

test('추천 이유에는 7시에 나와도 갈 수 있는 요일에만 동그라미를 친다', () => {
  const p = place({ evenings: [{ days: ['월', '화'], type: 'open', lastEntry: null, close: '18:00' }, { days: ['수', '토'], type: 'open', lastEntry: '20:00', close: '21:00' }] });
  const card = html(issue({ places: [p] }), 1);
  assert.strictEqual((card.match(/class="ring"/g) || []).length, 2);
  assert.strictEqual((card.match(/class="no"/g) || []).length, 5);
});

test('이어진 요일은 사람이 하듯 한 번에 크게 두른다', () => {
  const rings = (days) => [...html(issue({ places: [place({ evenings: [{ days, type: 'show', start: '20:00', minutes: 90 }] })] }), 1).matchAll(/class="ring" viewBox="0 0 (\d+) /g)].map((m) => Number(m[1]));
  const [one] = rings(['수']);
  const run = rings(['화', '수', '목', '금']);
  assert.strictEqual(run.length, 1);
  assert.ok(run[0] > one * 3, `${run[0]} ${one}`);
  assert.strictEqual(rings(['월', '수', '목', '일']).length, 3);
});

test('갈 수 있는 요일이 모두 같으면 한 줄만 크게 그린다', () => {
  const rows = (issue) => (html(issue, 1).match(/<tr>/g) || []).length;
  assert.strictEqual(rows(three()), 1);
  assert.match(html(three(), 1), /<table class="one">/);
  assert.match(html(three(), 1), /셋 다 7시에 출발해도 갈 수 있는 요일/);
  const mixed = three();
  mixed.places = mixed.places.map((p, i) => (i ? p : { ...p, evenings: [{ days: ['금'], type: 'open', lastEntry: '20:00', close: '21:00' }] }));
  assert.strictEqual(rows(mixed), 3);
  assert.doesNotMatch(html(mixed, 1), /class="one"/);
});

test('요일이 한 줄이면 추천 이유에도 사진을 넣을 수 있다', () => {
  const withPhoto = three();
  withPhoto.why = { ...withPhoto.why, photo: 'night' };
  assert.match(html(withPhoto, 1, photos), /<figure class="shot"/);
  assert.match(html(withPhoto, 1, photos), /class="days"/);
});

test('어디나 매일 열면 요일에 동그라미를 치지 않는다', () => {
  const daily = { evenings: [{ days: [...'월화수목금토일'], type: 'open', lastEntry: null, close: '23:00' }] };
  assert.doesNotMatch(html(three(daily), 1), /class="ring"|class="days"/);
});

test('추천 이유와 단계에도 사진을 넣을 수 있고 출처는 카드에 적지 않는다', () => {
  const g = guide({ why: { title: '가', body: ['나'], photo: 'night' }, steps: [{ title: '다', body: ['라'], icon: 'plan', photo: 'hall', focus: '20% 30%' }] });
  for (const [at, one] of [[1, NIGHT], [2, HALL]]) {
    const card = html(g, at, photos);
    assert.ok(card.includes(one.src) && !card.includes(one.label), `${at}번째 카드`);
  }
  assert.match(html(g, 2, photos), /object-position:20% 30%/);
  assert.doesNotMatch(html(g, 1), /<figure/); // 사진첩에 없으면 빈 칸도 없다
});

test('프롬프트의 바꿔 쓸 자리는 손글씨로 보여 준다', () => {
  assert.match(html(guide(), 2), /<i class="pen">7시<\/i>.*부터 10시까지/s);
});

test('예약 카드의 제목은 글에 적은 것을 쓰고, 없으면 예약이 필요한지로 정한다', () => {
  const need = (list, more = {}) => html(issue({ places: list.map((n, i) => place({ name: `${i}`, booking: { need: n, how: `가${i}`, url: 'https://example.org' } })), ...more }), 2 + list.length);
  assert.match(need(['none'], { booking: { title: '표는 가서\n받아요' } }), /표는 가서<br>받아요/);
  assert.match(need(['none', 'none']), /예약 없이<br>가면 돼요/);
  assert.match(need(['required', 'required']), /미리<br>예매해요/);
  assert.match(need(['none', 'required']), /<h2[^>]*>예약 방법/);
});

test('예약 카드에는 하나만 고른다면 무엇인지 적을 수 있다', () => {
  const pick = html(issue({ booking: { title: '가', pick: '하나만 간다면\n가나 미술관' } }), 3);
  assert.match(pick, /class="pick"[^>]*>하나만 간다면<br>가나 미술관/);
  assert.doesNotMatch(html(issue(), 3), /class="pick"/);
});

test('예약하는 법이 모두 같으면 한 번만 적는다', () => {
  const same = html(three(), 5);
  assert.strictEqual((same.match(/예약 없이 바로 들어가요/g) || []).length, 1);
  assert.ok(same.includes('가나, 다라, 마바'));
});

test('제목 크기를 줄여 사진의 주인공을 피할 수 있다', () => {
  assert.match(html(shot({ layout: 'full', size: 70 }), 0, photos), /data-w="694"/);
  assert.match(html(shot({ layout: 'full', at: 'right', size: 40 }), 0, photos), /<h1 class="down" style="height:540px"/);
});

test('사용자가 남긴 한마디는 손글씨로 싣는다', () => {
  assert.match(html(issue({ memo: '여기 진짜 좋았어요' }), 3), /<p class="memo">여기 진짜 좋았어요<\/p>/);
  assert.match(html(guide({ memo: '저도 매일 써요' }), 3), /<p class="memo">저도 매일 써요<\/p>/);
  assert.doesNotMatch(html(issue(), 3), /class="memo"/);
});

test('사진에서 보여 줄 자리를 정할 수 있다', () => {
  assert.match(html(shot({ focus: '82% 50%' }), 0, photos), /object-position:82% 50%/);
  assert.match(cards(shot(), { ...photos, night: { ...NIGHT, focus: '10% 0%' } })[0].html, /object-position:10% 0%/);
});

test('광고는 모든 카드와 스토리에 광고라고 적는다', () => {
  for (const layout of ['full', 'page', 'sheet', 'word']) {
    const ad = { ...shot({ layout }), sponsor: { name: '가나 공방' } };
    for (const c of [...cards(ad, photos), { name: 'story', html: story(ad, photos) }]) assert.match(c.html, /class="ad"[^>]*>광고/, `${layout} ${c.name}`);
  }
  for (const c of cards(guide({ sponsor: { name: '가나 공방' } }))) assert.match(c.html, /class="ad"[^>]*>광고/, c.name);
  for (const c of cards(issue())) assert.doesNotMatch(c.html, /class="ad"/, c.name);
});

test('일곱시반 글자는 카드에 넣지 않고, 로고와 계정 이름만 작은 서명으로 남긴다', () => {
  for (const c of [...cards(shot(), photos), ...cards(guide())]) {
    assert.doesNotMatch(c.html, /class="name"/, c.name);
    assert.match(c.html, /<i class="at">@pm_730_seoul<\/i>/, c.name);
  }
});

test('글에 든 꺾쇠는 태그가 되지 않는다', () => {
  const card = html(issue({ why: { title: '<b>굵게</b>', body: ['a < b'] } }), 1);
  assert.ok(card.includes('&lt;b&gt;굵게&lt;/b&gt;'));
  assert.ok(!card.includes('<b>굵게'));
});

test('소개 글의 단계에는 시간표를 본보기로 넣을 수 있다', () => {
  const step = { title: '기준', body: ['가'], icon: 'plan', evening: { days: ['수'], type: 'open', lastEntry: '20:00', close: '21:00' } };
  assert.match(html(guide({ category: 'intro', steps: [step] }), 2), /class="times"/);
});

test('안쪽 카드의 맨 아래에는 서명만 남긴다. 확인일과 출처는 캡션이 맡는다', () => {
  const places = issue({ places: [place({ photo: 'hall' })], table: { title: '회차', head: ['회차'], rows: [['1회']] } });
  for (const i of [places, guide({ why: { title: '가', body: ['나'], photo: 'night' } })]) {
    for (const card of cards(i, photos).slice(1)) {
      assert.match(card.html, /<footer><i class="at">@pm_730_seoul<\/i><\/footer>/, card.name);
      assert.doesNotMatch(card.html, /확인한 정보|확인, |찍은 이/, card.name);
    }
  }
});

test('표, 예약 방법, 마무리에도 사진을 넣을 수 있다', () => {
  const table = { title: '회차', head: ['회차'], rows: [['1회']], photo: 'night' };
  const places = issue({ table, booking: { photo: 'hall' } });
  const names_ = names(places);
  for (const [name, one] of [['table', NIGHT], ['booking', HALL]]) {
    const card = cards(places, photos)[names_.findIndex((n) => n.endsWith(name))].html;
    assert.ok(card.includes('<figure class="shot"') && card.includes(one.src), name);
  }
  const wrapped = cards(guide({ wrap: { title: '끝', body: ['끝.'], photo: 'room' } }), photos).at(-1).html;
  assert.ok(wrapped.includes('<figure class="shot"') && wrapped.includes(ROOM.src));
  assert.doesNotMatch(cards(issue({ table: { ...table, photo: undefined } }), photos).find((c) => c.name.endsWith('table')).html, /<figure/);
});

test('붙여 읽어야 하는 말은 줄이 바뀌어도 떨어지지 않는다', () => {
  const { glue } = require('../lib/cards');
  const show = (s) => glue(s).replace(/\u00a0/g, '_');
  assert.strictEqual(show('8시 30분 회차를 볼 수 있어요'), '8시_30분 회차를 볼_수_있어요');
  assert.strictEqual(show('1월 28일까지 한 번에'), '1월_28일까지 한_번에');
  assert.strictEqual(show('이촌역 2번 출구에서 약 10분'), '이촌역 2번_출구에서 약_10분');
  assert.strictEqual(show('문화가 있는 날'), '문화가 있는_날');
  assert.strictEqual(show('10시 전에 나오는 길에'), '10시_전에 나오는_길에');
  assert.strictEqual(show('가기 전에 링크를 눌러 보세요'), '가기_전에 링크를 눌러_보세요');
  assert.strictEqual(glue('[저녁 7시]에 퇴근해'), '[저녁 7시]\u2060에 퇴근해');
  assert.strictEqual(show('8시가 넘으면 안 들여보내 줘요. 불을 켜 둔 길이에요'), '8시가 넘으면 안_들여보내_줘요. 불을 켜_둔 길이에요');
  assert.strictEqual(show('옛 잡지까지 500여 점'), '옛 잡지까지 500여_점');
  assert.strictEqual(show('jens kuu(2016), CC BY 2.0'), 'jens kuu(2016), CC_BY_2.0');
  assert.strictEqual(show('Gipe0001(2009), CC BY-SA 3.0'), 'Gipe0001(2009), CC_BY-SA_3.0');
});

test('장소 카드에는 핵심만 남긴다. 가격과 위치는 card에 적은 짧은 말을 싣고, 시간은 시간표가, 주의할 점은 캡션이 맡는다', () => {
  const p = place({ price: '20,000원, 20시부터는 10,000원', where: '용산구 회나무로 33, 이태원역에서 700m', hours: '화~금 13:00~23:00', caution: '성인만 들어갈 수 있어요.', card: { where: '이태원역에서 700m' } });
  const h = html(issue({ places: [p] }), 2);
  for (const kept of ['<b>20,000원, 20시부터는 10,000원</b>', '<b>이태원역에서 700m</b>', 'class="times"']) assert.ok(h.includes(kept), kept);
  for (const gone of ['회나무로', '<dt>시간</dt>', '13:00', '성인만']) assert.ok(!h.includes(gone), gone);
});

test('시간표는 퇴근이 아니라 출발로 적는다. 직장인이 아니어도 같은 시간표다', () => {
  const h = html(issue(), 2);
  assert.ok(h.includes('<b>7:00</b><span>출발</span>'));
  assert.ok(!h.includes('퇴근</span>'));
});

test('마지막 장에만 같이 갈 사람에게 보내 달라는 한 줄을 적는다. 글마다 바꿔 쓸 수 있다', () => {
  for (const i of [issue(), guide()]) {
    const all = cards(i);
    assert.match(all.at(-1).html.replace(/\u00a0/g, ' '), /<p class="share">.*보내 주세요/);
    assert.ok(all.slice(0, -1).every((c) => !c.html.includes('class="share"')));
  }
  const own = cards(issue({ share: '같이 넘어질 사람에게 보내 주세요' })).at(-1).html.replace(/\u00a0/g, ' ');
  assert.ok(own.includes('같이 넘어질 사람에게'));
});

test('표지의 핵심 줄은 따로 표시해서 크게 그린다', () => {
  const look = { title: '구두 벗고\n스케이트\n1,000원', sub: '서울광장', photo: 'night', key: '1,000원' };
  const h = html(issue({ cover: look }), 0, photos);
  assert.ok(h.includes('<span class="key">1,000원</span>'), h);
  assert.strictEqual((h.match(/class="key"/g) || []).length, 1);
});

test('표지에 둘째 장이 답할 물음이 있으면 손으로 그린 화살표와 함께 싣는다. 스토리에는 넘길 장이 없어 뺀다', () => {
  const i = issue({ cover: { title: '구두 벗고\n스케이트', sub: '서울광장', next: '밥 먹고 가면 늦을까?' } });
  const next = /<b class="next">([\s\S]*?)<\/b>/.exec(html(i, 0))[1];
  assert.strictEqual(next.replace(/<[^>]+>/g, ''), '밥 먹고 가면 늦을까?');
  assert.match(next, /<i>늦을까\?<svg class="arrow"/); // 화살표는 마지막 낱말에 붙어 다닌다
  assert.ok(!story(i).includes('class="next"'));
  assert.ok(!html(issue(), 0).includes('class="next"'));
});

test('모든 장과 스토리에 계정 이름을 한 번만 연하게 넣는다', () => {
  for (const c of [...cards(shot(), photos), ...cards(guide()), { name: 'story', html: story(shot(), photos) }]) {
    assert.strictEqual(c.html.split('@pm_730_seoul').length - 1, 1, c.name);
  }
});

test('글자를 얹어도 되는 사진은 안쪽 카드에서도 화면을 꽉 채우고, 안 되는 사진은 제 칸에만 둔다', () => {
  const free = { ...photos, hall: photo('HALL', { over: true }), night: photo('NIGHT', { over: true }) };
  const i = issue({ why: { title: '가', body: ['나'], photo: 'night' }, places: [place({ photo: 'hall' })] });
  assert.match(html(i, 1, free), /class="card why bleed"/);
  assert.match(html(i, 2, free), /class="card place bleed"/);
  assert.match(html(i, 1, photos), /class="card why framed"/);
  assert.match(html(i, 2, photos), /class="card place framed"/);
});

test('밝은 사진은 cover.dim만큼 어둡게 깔 수 있다', () => {
  assert.match(cards(shot({ dim: 30 }), photos)[0].html, /--dim:0\.3/);
  assert.doesNotMatch(cards(shot(), photos)[0].html, /--dim/);
});

test('카드에는 눌리지 않는 주소를 적지 않는다', () => {
  for (const c of cards(issue())) assert.doesNotMatch(c.html, /class="url"|example\.org/);
});
