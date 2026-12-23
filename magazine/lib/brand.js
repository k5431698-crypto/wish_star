// 계정을 만들 때 한 번 쓰는 그림: 프로필 사진과 하이라이트 표지
const fs = require('node:fs');
const path = require('node:path');
const { icon, clock } = require('./icons');
const { THEME, INK } = require('./cards');

const HIGHLIGHTS = [['intro', 'plan'], ['exhibit', 'frame'], ['hobby', 'pot'], ['space', 'shelf'], ['ai', 'chat']];

const box = (w, h, bg, inner) => `<div style="width:${w}px;height:${h}px;background:${bg};display:grid;place-items:center">${inner}</div>`;

async function brand(dir) {
  const { chromium } = require('playwright');
  // 프로필은 동그랗게 잘리므로 시계를 가운데 크게 둔다
  const profile = box(1080, 1080, INK, `<div style="width:900px;height:900px">${clock({ ring: '#fff', face: '#fff', hand: INK, w: 13 })}</div>`);
  const covers = HIGHLIGHTS.map(([key, fig]) => {
    const t = THEME[key];
    return [`highlight-${key}`, box(1080, 1920, t.ground, `<div style="width:460px;height:460px;color:${t.on};--tile:${t.ground}">${icon(fig)}</div>`)];
  });
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    for (const [name, html] of [['profile', profile], ...covers]) {
      await page.setContent(`<body style="margin:0">${html}</body>`);
      await page.locator('body > div').screenshot({ path: path.join(dir, `${name}.png`) });
    }
  } finally {
    await browser.close();
  }
  return ['profile', ...covers.map(([n]) => n)].map((n) => `${n}.png`);
}

module.exports = { brand };
