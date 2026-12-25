const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { brand } = require('../lib/brand');

test('프로필 사진은 밤 색 바탕에 크림색 7과 노란 반원이다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-'));
  const browser = await chromium.launch();
  try {
    await brand(dir);
    const page = await browser.newPage();
    const data = fs.readFileSync(path.join(dir, 'profile.jpg')).toString('base64');
    const got = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      // 그림 좌표는 원본 1254 칸 기준
      const at = (x, y) => [...g.getImageData(Math.round((x * img.width) / 1254), Math.round((y * img.height) / 1254), 1, 1).data.slice(0, 3)];
      return { size: [img.width, img.height], ground: at(40, 40), seven: at(600, 340), half: at(930, 760) };
    }, data);
    assert.deepStrictEqual(got.size, [1080, 1080]);
    const near = (a, hex) => a.every((v, i) => Math.abs(v - parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)) <= 6);
    assert.ok(near(got.ground, '#1b2440'), `바탕 ${got.ground}`);
    assert.ok(near(got.seven, '#fff4da'), `7 ${got.seven}`);
    assert.ok(near(got.half, '#ffd91a'), `반원 ${got.half}`);
  } finally {
    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
