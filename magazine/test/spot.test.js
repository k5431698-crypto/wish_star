// 한 곳을 장면으로 보여 주는 글(kind: spot)
const test = require('node:test');
const assert = require('node:assert');
const { place: makePlace } = require('./helpers');
const place = typeof makePlace === 'function' ? makePlace() : makePlace;
const { cards, story } = require('../lib/cards');
const { check, cardCount } = require('../lib/rules');
const { caption, altTexts } = require('../lib/caption');
const { used } = require('../lib/photos');

const clone = (x) => JSON.parse(JSON.stringify(x));
const base = {
  id: '901-room', kind: 'spot', category: 'intro', date: '2026-12-28', ink: '주황',
  cover: { title: '가만히\n앉으러 간다', sub: '가나 미술관 둥근 방', photo: 'room', layout: 'full' },
  scenes: [
    { title: '문을 열면\n캄캄해요', body: ['긴 복도를 천천히 걸어요.'], photo: 'hall', focus: '70% 50%' },
    { title: '저 끝에\n하나만 있어요', body: ['방에 그림이 한 점뿐이에요.'], photo: 'room' },
  ],
  visit: { title: '둥근 방은\n2층에 있어요', photo: 'door' },
  places: [place],
  caption: { hook: '그림 한 점만 걸린 방.', body: '', tags: ['서울전시'] },
};
const shot = (shows) => ({ file: 'a.jpg', by: '가나 미술관', licence: '공공누리 1유형', source: 'https://example.org/p', shows, kind: 'place', width: 2000, height: 2500, sha: shows });
const album = { room: shot('둥근 방'), hall: shot('복도'), door: shot('입구') };
const seen = Object.fromEntries(Object.keys(album).map((n) => [n, { src: `data:${n}`, over: true }]));

test('표지, 장면, 가는 법 순서로 카드가 나온다', () => {
  assert.deepEqual(cards(base, seen).map((c) => c.name), ['01-cover', '02-scene', '03-scene', '04-visit']);
  assert.equal(cardCount(base), 4);
});

test('가격과 시간은 마지막 장에만 있고 시간표와 7시 이야기는 없다', () => {
  const list = cards(base, seen).map((c) => c.html);
  for (const html of list.slice(0, -1)) assert.doesNotMatch(html, /무료|21:00/);
  assert.match(list.at(-1), /무료/);
  assert.match(list.at(-1), /21:00/);
  assert.doesNotMatch(list.join('') + story(base, seen), /7시|출발|도착/);
});

test('장면마다 그 사진이 들어가고 사진 목록에도 잡힌다', () => {
  assert.match(cards(base, seen)[1].html, /data:hall/);
  assert.match(cards(base, seen)[1].html, /70% 50%/);
  assert.deepEqual(used(base).map((u) => u.name), ['room', 'hall', 'room', 'door']);
});

test('제대로 쓴 글은 검사를 통과한다', () => {
  assert.deepEqual(check(base, [base], album).errors, []);
});

test('장면에 사진이 없거나 장소가 둘이면 막는다', () => {
  const bare = clone(base); delete bare.scenes[0].photo;
  assert.match(check(bare, [bare], album).errors.join(), /장면.*사진/);
  const two = clone(base); two.places.push({ ...place, name: '다라 미술관' });
  assert.match(check(two, [two], album).errors.join(), /한 곳/);
});

test('글자를 얹으면 안 되는 사진과 그곳이 아닌 사진은 장면에 쓰지 못한다', () => {
  const sa = { ...album, hall: { ...album.hall, licence: 'CC BY-SA 4.0' } };
  assert.match(check(base, [base], sa).errors.join(), /CC BY-SA/);
  const mood = { ...album, hall: { ...album.hall, kind: 'mood' } };
  assert.match(check(base, [base], mood).errors.join(), /그곳을 찍은 사진/);
});

test('캡션은 번호 없이 한 곳만 적고, 대체 글은 카드 수와 같다', () => {
  const text = caption(base, album);
  assert.match(text, /^가나 미술관/m);
  assert.doesNotMatch(text, /1\. 가나/);
  const alts = altTexts(base, album);
  assert.equal(alts.length, 4);
  assert.doesNotMatch(alts.join(), /7시/);
});

test('짧게 적은 card.price가 있어도 캡션에는 값이 다 나온다', () => {
  const i = clone(base);
  i.places[0].card = { price: '예약 없이' };
  assert.match(caption(i, album), /^무료/m);
});

test('값이나 시간을 표지와 마지막 장에서 크게 보여 줄 수 있다', () => {
  const i = clone(base);
  i.cover = { ...i.cover, title: '멍 때리는\n방\n0원', key: '0원' };
  i.visit.key = '0원';
  const list = cards(i, seen).map((c) => c.html);
  assert.match(list[0], /<b class="key">0원<\/b>/);
  assert.match(list.at(-1), /<b class="key">0원<\/b>/);
  assert.equal(list.slice(1, -1).join('').includes('class="key"'), false);
  assert.deepEqual(check(i, [i], album).errors, []);
});

const hello = {
  id: '900-hello', kind: 'intro', category: 'intro', date: '2026-12-28', ink: '주황',
  cover: { title: '저녁에\n뭐하지?', sub: '타고, 보고', layout: 'sheet', at: 'right', photos: ['room', 'hall'] },
  scenes: base.scenes, visit: { title: '오늘은\n뭐 할까요?', body: ['하나만 골라요.'], photo: 'door' },
  caption: { hook: '저녁에 뭐하지?', body: '하나씩 골라 올려요.', tags: ['서울'] },
};

test('소개 글(intro)은 장소 없이 분위기 사진으로도 만들고, 가격 칸이 없다', () => {
  const mood = { ...album, hall: { ...album.hall, kind: 'mood' } };
  assert.deepEqual(check(hello, [hello], mood).errors, []);
  const list = cards(hello, seen);
  assert.deepEqual(list.map((c) => c.name), ['01-cover', '02-scene', '03-scene', '04-last']);
  assert.match(list[0].html, /class="card cover sheet/);
  assert.doesNotMatch(list.at(-1).html, /<dl>/);
  assert.match(list.at(-1).html, /하나만 골라요/);
  assert.match(story(hello, seen), /class="card cover sheet/);
  assert.equal(altTexts(hello, mood).length, 4);
  assert.match(caption(hello, mood), /하나씩 골라/);
  assert.ok(used(hello).some((u) => u.name === 'door'));
});

test('소개 글은 긴 글(essay) 틀로 그리고, list는 이름과 설명을 나란히 놓는다', () => {
  const i = clone(hello);
  i.cover = { title: '저녁의\n서울', sub: '여는 글', layout: 'full', at: 'top', photo: 'room' };
  i.scenes[0].list = [['보는 저녁', '전시와 공연을 다룹니다.']];
  const mood = { ...album, room: { ...album.room, kind: 'mood' } };
  assert.deepEqual(check(i, [i], mood).errors, []);
  const list = cards(i, seen).map((c) => c.html);
  assert.match(list[0], /class="card[^"]* opening/);
  assert.match(story(i, seen), /opening tall/);
  assert.match(list[0], /opening top/);
  for (const h of list.slice(1)) assert.match(h, /essay/);
  assert.match(list[1], /<dt>보는 저녁<\/dt><dd>전시와 공연을 다룹니다\.<\/dd>/);
  assert.match(altTexts(i, mood)[1], /보는 저녁: 전시와 공연/);
});
