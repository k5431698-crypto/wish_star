// 계정을 만들 때 한 번 쓰는 그림: 프로필 사진과 하이라이트 표지
const fs = require('node:fs');
const path = require('node:path');
const { colours } = require('./cards');
const { css, ready } = require('./render');

const HIGHLIGHTS = { intro: '소개', exhibit: '전시', hobby: '체험', space: '공간', ai: '생활' };

// 글자를 줄마다 폭에 꽉 채운 네모. 카드 표지와 같은 글자 모양을 쓴다
const box = (h, ground, words, width) => `<div style="width:1080px;height:${h}px;display:grid;place-content:center;background:${ground};color:#111"><h1 class="wide" style="line-height:1">${words.map((w) => `<span data-w="${width}">${w}</span>`).join('')}</h1></div>`;

// 프로필 사진: 밤 색 바탕의 7과 반원. 사용자가 보낸 그림을 따라 그린 것이다
const MARK = '<svg width="1080" height="1080" viewBox="0 0 1254 1254" style="display:block"><rect width="1254" height="1254" fill="#1b2440"/><path fill="#fff4da" d="M290 278H910V398L533 992H288L627 459H290Z"/><path fill="#ffd91a" d="M571 992L850 549.5A238 238 0 0 1 966 754A238 238 0 0 1 728 992Z"/></svg>';

async function brand(dir) {
  const { chromium } = require('playwright');
  const ink = (category) => colours({ category }).light;
  const pictures = [['profile', `<div>${MARK}</div>`]];
  for (const [key, word] of Object.entries(HIGHLIGHTS)) pictures.push([`highlight-${key}`, box(1920, key === 'intro' ? colours({ ink: '주황' }).light : ink(key), [word], 560)]);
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

module.exports = { brand, MARK };
