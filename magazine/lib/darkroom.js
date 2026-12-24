// 받은 사진을 자르고 카드에 쓸 크기로 줄여 사진첩에 적는다.
const fs = require('node:fs');
const path = require('node:path');
const { PHOTOS, album, save, problem, digest, checkNames } = require('./photos');

const SHORT = 1400; // 짧은 변의 최대 길이. 가로 사진을 세로 표지로 잘라도 흐려지지 않는 크기
const QUALITY = 0.86;
const LEAST = [900, 700]; // 이보다 작으면 카드에서 흐리게 보인다

// '40 0 60 100'은 왼쪽에서 40%, 위에서 0% 자리부터 폭 60%, 높이 100%만 남긴다는 뜻이다
function cut(crop = '0 0 100 100') {
  const box = String(crop).split(' ').map(Number);
  const [x, y, w, h] = box;
  if (box.length !== 4 || box.some((n) => !(n >= 0)) || !w || !h || x + w > 100 || y + h > 100) throw new Error(`crop은 '왼쪽 위 폭 높이'를 백분율로 적어요 (${crop})`);
  return box.map((n) => n / 100);
}

async function develop(file, name, facts, dir = PHOTOS) {
  const bad = problem(facts, 'place');
  if (bad) throw new Error(bad);
  const box = cut(facts.crop);
  const out = `${name}.jpg`;
  checkNames({ [name]: { file: out } });
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  let got;
  try {
    const page = await browser.newPage();
    got = await page.evaluate(async ({ src, box, short, quality }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const [x, y, w, h] = [box[0] * img.naturalWidth, box[1] * img.naturalHeight, box[2] * img.naturalWidth, box[3] * img.naturalHeight];
      const scale = Math.min(1, short / Math.min(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      return { width: canvas.width, height: canvas.height, jpeg };
    }, { src: `data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}`, box, short: SHORT, quality: QUALITY });
  } finally {
    await browser.close();
  }
  if (got.width < LEAST[0] || got.height < LEAST[1]) throw new Error(`사진이 작아요 (${got.width}×${got.height}). 가로 ${LEAST[0]}, 세로 ${LEAST[1]}은 넘어야 해요`);

  const bytes = Buffer.from(got.jpeg, 'base64');
  const photo = { file: out, ...facts, width: got.width, height: got.height, sha: digest(bytes) };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, out), bytes);
  save({ ...album(dir), [name]: photo }, dir);
  return photo;
}

module.exports = { develop };
