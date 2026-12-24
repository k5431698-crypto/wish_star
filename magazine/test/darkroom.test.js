const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { develop } = require('../lib/darkroom');
const { album } = require('../lib/photos');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mag-dark-'));
async function paint(width, height) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent('<body style="margin:0;background:radial-gradient(#ffb84d,#0a1230 40%)">');
  const file = path.join(temp(), 'raw.jpg');
  await page.screenshot({ path: file, type: 'jpeg' });
  await browser.close();
  return file;
}
const facts = { by: '가나', licence: 'CC0', source: 'https://example.org', shows: '밤의 온실', kind: 'place' };

test('큰 사진은 줄여서 사진첩에 적는다', async () => {
  const dir = temp();
  const p = await develop(await paint(3000, 2100), 'greenhouse-night', facts, dir);
  assert.deepStrictEqual([p.width, p.height], [2000, 1400]);
  assert.match(p.sha, /^[0-9a-f]{16}$/);
  assert.deepStrictEqual(album(dir)['greenhouse-night'], p);
  assert.ok(fs.existsSync(path.join(dir, 'greenhouse-night.jpg')));
});

test('너무 작은 사진은 흐리게 나오므로 받지 않는다', async () => {
  const dir = temp();
  await assert.rejects(develop(await paint(860, 1400), 'small', facts, dir), /작아요/);
  await assert.rejects(develop(await paint(1600, 640), 'flat', facts, dir), /작아요/);
  assert.deepStrictEqual(album(dir), {});
  assert.strictEqual((await develop(await paint(960, 1700), 'slim', facts, dir)).width, 960); // 세로로 좁은 사진은 글자 옆에 세워 쓴다
});

test('얼굴이 또렷한 사람을 빼려면 사진을 잘라서 넣는다', async () => {
  const dir = temp();
  const p = await develop(await paint(3000, 2000), 'cut', { ...facts, crop: '40 0 60 100' }, dir); // 왼쪽에서 40%, 위에서 0%, 폭 60%, 높이 100%
  assert.deepStrictEqual([p.width, p.height], [1400, 1556]);
  assert.strictEqual(p.crop, '40 0 60 100');
  await assert.rejects(develop(await paint(3000, 2000), 'cut2', { ...facts, crop: '40 0 70 100' }, dir), /crop/);
  await assert.rejects(develop(await paint(3000, 2000), 'cut3', { ...facts, crop: '가운데' }, dir), /crop/);
});

test('쓸 수 없는 라이선스는 사진첩에 넣기 전에 막는다', async () => {
  await assert.rejects(develop('/nowhere.jpg', 'x', { ...facts, licence: 'CC BY-NC 4.0' }, temp()), /쓸 수 없는/);
});
