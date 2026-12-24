const test = require('node:test');
const assert = require('node:assert');
const { voice } = require('../lib/voice');
const { issue, place } = require('./helpers');

const errs = (patch, others) => voice(issue(patch), others).errors.join('\n');
const warns = (patch, others) => voice(issue(patch), others).warnings.join('\n');
const why = (...body) => ({ why: { title: '가', body } });

test('사람이 쓴 짧은 글은 걸리지 않는다', () => {
  assert.deepStrictEqual(voice(issue()), { errors: [], warnings: [] });
});

for (const line of ['다양한 작품을 볼 수 있는 곳이에요.', '색다른 저녁을 선사해요.', '도움이 되었길 바라요.', '여러분의 저녁을 응원해요.', '전시 세 곳을 소개할게요.', '지금부터 하나씩 살펴볼게요.', '여유로운 저녁을 만끽하세요.']) {
  test(`어디서나 보는 말을 막는다: ${line}`, () => assert.match(errs(why(line)), /기계가 쓴 티/));
}

test('이모지를 막는다', () => {
  assert.match(errs(why('수요일엔 무료예요 ✨')), /이모지/);
  assert.strictEqual(errs(why('수·토 9시까지, 〈파리의 이방인〉 1,000원')), '');
});

test('전시 이름에 든 말은 보지 않는다', () => {
  assert.strictEqual(errs({ places: [place({ what: '〈다양한 빛의 매력〉 3월까지' })] }), '');
});

test('프롬프트는 AI에게 하는 말이라 보지 않는다', () => {
  const steps = [{ title: '가', body: ['나'], prompt: '다양한 안을 세 가지 짜 줘.' }];
  assert.strictEqual(errs({ kind: 'guide', places: undefined, steps }), '');
});

test('번역한 듯한 말은 고쳐 쓰라고 알린다', () => {
  assert.match(warns(why('네이버 예약을 통해 들어가요.')), /번역한 말투.*을 통해/);
  assert.match(warns(why('이곳의 경우 월요일에 쉬어요.')), /번역한 말투.*의 경우/);
});

test('같은 말끝이 세 번 이어지면 알린다', () => {
  assert.match(warns(why('사물함이 있어요. 탈의실도 있어요. 자판기도 있어요.')), /있어요.*세 번/);
  assert.doesNotMatch(warns(why('사물함이 있어요. 탈의실도 있어요. 샤워실은 없습니다.')), /세 번/);
  assert.doesNotMatch(warns(why('사물함이 있어요.', '탈의실은 세 칸이에요.', '자판기도 있어요.')), /세 번/);
});

test('"수 있어요"가 네 번을 넘으면 알린다', () => {
  const lines = ['볼 수 있어요', '갈 수 있고요', '살 수 있습니다', '탈 수 있죠'].map((x) => `${x}.`);
  const cover = { title: '가', sub: '나' };
  assert.doesNotMatch(warns({ cover, ...why(...lines) }), /"수 있"/);
  assert.match(warns({ cover, ...why(...lines, '쉴 수 있어요.') }), /"수 있".*5번/);
});

test('이어 주는 말 뒤에 쉼표가 몰리면 알린다', () => {
  assert.match(warns(why('무료이고, 넓지만, 멀어서, 일찍 가면, 좋아요.', '밤이라서, 추워요.')), /쉼표/);
  assert.doesNotMatch(warns(why('무료이고, 넓어요.')), /쉼표/);
});

test('다른 글에 쓴 문장을 또 쓰면 알린다', () => {
  // 가격, 시간, 예약 방법은 그대로지만 편집자가 쓴 문장은 모두 다른 글
  const old = (...body) => issue({ id: '899-old', date: '2026-12-21', cover: { title: '나', sub: '다' }, why: { title: '라', body }, places: [place({ what: '바', reason: '사' })], caption: { hook: '아', body: '자', tags: [] } });
  const line = '가방은 물품보관함에 넣고 올라가세요.';
  assert.match(warns(why(line), [old(line)]), /12월 21일 글과 같은 문장.*가방은/);
  assert.doesNotMatch(warns(why('가방은 들고 타도 돼요. 문은 밤 9시에 닫아요.'), [old(line)]), /같은 문장/);
});

test('다른 글과 제목이 같으면 알린다', () => {
  const old = issue({ id: '899-old', date: '2026-12-21', booking: { title: '셋 다\n예약 없이 가요' } });
  assert.match(warns({ booking: { title: '셋 다 예약 없이 가요', pick: '하나만 간다면 가나.' } }, [old]), /12월 21일 글과 같은 제목/);
});

test('여러 곳을 소개하면서 하나를 고르지 않으면 알린다', () => {
  const places = [place(), place({ name: '다라 미술관', short: '다라' })];
  assert.match(warns({ places }), /하나만 간다면/);
  assert.match(warns({ places }), /예약 카드 제목/);
  assert.doesNotMatch(warns({ places, booking: { title: '표는 가서 받아요', pick: '하나만 간다면 다라 미술관.' } }), /하나만|예약 카드/);
});
