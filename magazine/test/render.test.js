const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { render } = require('../lib/render');
const { issue, place } = require('./helpers');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mag-'));
// PNG 머리글에서 가로세로를 읽는다
const size = (file) => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test('카드는 1080×1350, 스토리는 1080×1920 그림으로 나온다', async () => {
  const dir = temp();
  const [r] = await render([issue()], dir);
  assert.deepStrictEqual(r.problems, []);
  assert.deepStrictEqual(r.files, ['01-cover.png', '02-why.png', '03-place.png', '04-booking.png', 'story.png']);
  for (const f of r.files) assert.deepStrictEqual(size(path.join(dir, '900-sample', f)), f === 'story.png' ? [1080, 1920] : [1080, 1350], f);
});

test('글이 넘치면 어느 카드인지 알려 준다', async () => {
  const long = '한 시간 동안 천천히 둘러보기에 좋은 곳이라서 퇴근하고 들르기에 알맞아요. '.repeat(12);
  const [r] = await render([issue({ places: [place({ reason: long })] })], temp());
  assert.ok(r.problems.length > 0);
  assert.match(r.problems[0], /03-place/);
});

test('위쪽 색 띠에서 글이 넘쳐도 알려 준다', async () => {
  const p = place({ name: '아주 긴 이름을 가진 뮤지컬 〈오셀로와 이아고 그리고 데스데모나〉', what: '종로구 동숭길에 있는 큰 극장에서 1월 14일부터 4월 4일까지 화요일부터 일요일까지 공연해요' });
  const [r] = await render([issue({ places: [p] })], temp());
  assert.ok(r.problems.some((x) => /03-place/.test(x) && /띠/.test(x)), r.problems.join('\n'));
});
