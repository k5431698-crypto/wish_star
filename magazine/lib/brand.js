// 계정을 만들 때 한 번 쓰는 그림: 프로필 사진과 하이라이트 표지
const fs = require('node:fs');
const path = require('node:path');
const { colours } = require('./cards');
const { css, ready } = require('./render');

const HIGHLIGHTS = { intro: '소개', exhibit: '전시', hobby: '체험', space: '공간', ai: 'AI' };

// 글자를 줄마다 폭에 꽉 채운 네모. 카드 표지와 같은 글자 모양을 쓴다
const box = (h, ground, words, width) => `<div style="width:1080px;height:${h}px;display:grid;place-content:center;background:${ground};color:#111"><h1 class="wide" style="line-height:1">${words.map((w) => `<span data-w="${width}">${w}</span>`).join('')}</h1></div>`;

async function brand(dir) {
  const { chromium } = require('playwright');
  const ink = (category) => colours({ category }).light;
  // 프로필은 동그랗게 잘리고 아주 작게 보이므로 네 글자를 두 줄로 크게 둔다
  const pictures = [['profile', box(1080, colours({ ink: '주황' }).light, ['일곱', '시반'], 640)]];
  for (const [key, word] of Object.entries(HIGHLIGHTS)) pictures.push([`highlight-${key}`, box(1920, key === 'intro' ? colours({ ink: '주황' }).light : ink(key), [word], key === 'ai' ? 400 : 560)]);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    for (const [name, html] of pictures) {
      await page.setContent(`<style>${css()}</style><body>${html}</body>`);
      await ready(page);
      await page.evaluate(() => { for (const s of document.querySelectorAll('.wide span')) { s.style.fontSize = '100px'; s.style.fontSize = `${(100 * s.dataset.w) / s.getBoundingClientRect().width}px`; } });
      await page.locator('body > div').screenshot({ path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 92 });
    }
  } finally {
    await browser.close();
  }
  return pictures.map(([n]) => `${n}.jpg`);
}

module.exports = { brand };
