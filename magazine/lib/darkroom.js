// 받은 사진을 카드에 쓸 크기로 줄이고, 불빛 색과 어둠 색을 뽑아 사진첩에 적는다.
const fs = require('node:fs');
const path = require('node:path');
const { PHOTOS, album, save, problem, tones, digest, checkNames } = require('./photos');

const SHORT = 1400; // 짧은 변의 최대 길이. 가로 사진을 세로 표지로 잘라도 흐려지지 않는 크기
const QUALITY = 0.86;

async function develop(file, name, facts, dir = PHOTOS) {
  const bad = problem(facts, 'place');
  if (bad) throw new Error(bad);
  const out = `${name}.jpg`;
  checkNames({ [name]: { file: out } });
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  let got;
  try {
    const page = await browser.newPage();
    got = await page.evaluate(async ({ src, short, quality }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const scale = Math.min(1, short / Math.min(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      const tiny = document.createElement('canvas');
      tiny.width = tiny.height = 48;
      const t = tiny.getContext('2d');
      t.drawImage(img, 0, 0, 48, 48);
      const d = t.getImageData(0, 0, 48, 48).data;
      return { width: canvas.width, height: canvas.height, jpeg, pixels: Array.from({ length: 48 * 48 }, (_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]) };
    }, { src: `data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}`, short: SHORT, quality: QUALITY });
  } finally {
    await browser.close();
  }
  if (got.width < 1080 || got.height < 700) throw new Error(`사진이 작아요 (${got.width}×${got.height}). 가로 1080, 세로 700은 넘어야 해요`);

  const bytes = Buffer.from(got.jpeg, 'base64');
  const photo = { file: out, ...facts, width: got.width, height: got.height, ...tones(got.pixels), sha: digest(bytes) };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, out), bytes);
  save({ ...album(dir), [name]: photo }, dir);
  return photo;
}

module.exports = { develop };
