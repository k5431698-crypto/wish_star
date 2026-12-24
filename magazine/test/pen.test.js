const test = require('node:test');
const assert = require('node:assert');
const { ring, arrow, blanks } = require('../lib/pen');

const path = (svg) => /d="([^"]+)"/.exec(svg)[1];

test('손으로 두른 동그라미는 자리마다 모양이 다르고, 다시 그려도 그대로다', () => {
  const seeds = ['글 0 수', '글 0 토', '글 1 수'];
  const drawn = seeds.map((s) => path(ring(s, 110, 88)));
  assert.strictEqual(new Set(drawn).size, 3);
  assert.deepStrictEqual(seeds.map((s) => path(ring(s, 110, 88))), drawn);
});

test('동그라미의 끝은 처음 자리와 딱 맞물리지 않는다', () => {
  const points = path(ring('가', 110, 88)).match(/-?[\d.]+,-?[\d.]+/g).map((p) => p.split(',').map(Number));
  const gap = Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]);
  assert.ok(gap > 3, `${gap}`);
  assert.ok(points.every(([x, y]) => x > -12 && x < 122 && y > -12 && y < 100), '칸 밖으로 크게 벗어나지 않는다');
});

test('대괄호 자리는 손글씨로 채우고 대괄호는 지운다', () => {
  const html = blanks('나는 [시청역] 근처에서\n[저녁 7시]에 퇴근해.');
  assert.strictEqual((html.match(/<i class="pen">/g) || []).length, 2);
  assert.match(html, /<i class="pen">시청역<\/i>/);
  assert.ok(!html.includes('['));
  assert.match(html, /<span>나는 .*<\/span><span>/s); // 줄마다 나눈다
  assert.ok(blanks('[<b>]').includes('&lt;b&gt;'));
});

test('길게 두른 동그라미는 양 끝 글자를 긋지 않게 끝이 뭉툭하다', () => {
  const [w, h] = [420, 94];
  const points = [...ring('긴 줄', w, h).match(/ d="([^"]+)"/)[1].matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const left = Math.min(...points.map(([x]) => x));
  // 끝에서 34px 들어온 곳(첫 글자가 시작하는 자리)에서 위아래로 글자 키의 절반보다 넉넉히 떨어져 있어야 한다
  const near = points.filter(([x]) => Math.abs(x - left - 34) < 9).map(([, y]) => Math.abs(y - (Math.min(...points.map((p) => p[1])) + Math.max(...points.map((p) => p[1]))) / 2));
  assert.ok(near.length && Math.min(...near) > 26, `${near}`);
});

test('손으로 그린 화살표도 자리마다 다르고, 다시 그려도 그대로다', () => {
  assert.match(arrow('글 0'), /^<svg class="arrow"[^>]*><path d="M/);
  assert.strictEqual(arrow('글 0'), arrow('글 0'));
  assert.notStrictEqual(path(arrow('글 0')), path(arrow('글 1')));
});
