// 계정을 만들 때 한 번 쓰는 그림: 프로필 사진과 하이라이트 표지
const fs = require('node:fs');
const path = require('node:path');
const { THEME } = require('./cards');
const { css } = require('./render');

const HIGHLIGHTS = { intro: '소개', exhibit: '전시', hobby: '체험', space: '공간', ai: 'AI' };

const box = (w, h, { ground, ink }, size, text) => `<div style="width:${w}px;height:${h}px;display:grid;place-items:center;background:${ground};color:${ink};font:900 ${size}px/1.02 'Noto Serif KR';letter-spacing:-.07em;text-align:center">${text}</div>`;

async function brand(dir) {
  const { chromium } = require('playwright');
  // 프로필은 동그랗게 잘리고 아주 작게 보이므로 네 글자를 두 줄로 크게 둔다
  const pictures = [['profile', box(1080, 1080, { ground: '#14151A', ink: THEME.intro.light }, 380, '일곱<br>시반')]];
  for (const [key, word] of Object.entries(HIGHLIGHTS)) pictures.push([`highlight-${key}`, box(1080, 1920, { ground: THEME[key].light, ink: THEME[key].dark }, 270, word)]);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    for (const [name, html] of pictures) {
      await page.setContent(`<style>${css()}</style><body>${html}</body>`);
      await page.evaluate(() => document.fonts.load("900 40px 'Noto Serif KR'", '일곱시반'));
      await page.locator('body > div').screenshot({ path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 92 });
    }
  } finally {
    await browser.close();
  }
  return pictures.map(([n]) => `${n}.jpg`);
}

module.exports = { brand };
