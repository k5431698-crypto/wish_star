// 위키미디어 공용에서 사진을 찾는다. 검색용 API는 자주 막혀서 사람이 보는 페이지를 한 번에 하나씩 천천히 연다.
// 찍은 사람과 라이선스는 여기서 읽은 것만 쓰고 손으로 지어내지 않는다.
const { execFileSync } = require('node:child_process');
const { licence } = require('./photos');

const SITE = 'https://commons.wikimedia.org/wiki/';
const GAP = 2500;
const PATIENCE = 6 * 60 * 1000; // 막히면 이만큼까지 기다려 본다

const text = (s) => String(s || '')
  .replace(/<style.*?<\/style>/gs, '').replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/[\s\u00a0]+/g, ' ').trim();
const plain = (html) => html.replaceAll('&#95;', '_');

function bestLicence(names) {
  const rank = (n) => { const r = licence(n); return (r.cover ? 0 : 2) + (r.ad ? 0 : 1); };
  const usable = names.map((n) => n.replace(/^KOGL Type 1$/, '공공누리 1유형')).filter((n) => licence(n));
  return usable.sort((a, b) => rank(a) - rank(b))[0] || null;
}

function filePage(html) {
  const t = plain(html);
  const cell = (key) => (new RegExp(`id="fileinfotpl_${key}"[^>]*>.*?</td>\\s*<td[^>]*>(.*)`, 's').exec(t) || ['', ''])[1];
  const upTo = (s) => (/<table/.test(s.split('</td>')[0]) ? s : s.split('</td>')[0]);
  const author = upTo(cell('aut'));
  const by = text((/<bdi[^>]*>(.*?)<\/bdi>/s.exec(author) || [])[1]) || text(author.split('</td>')[0]).slice(0, 90);
  const size = /class="fileInfo">\(([\d,]+) × ([\d,]+) pixels/.exec(t);
  const original = /class="fullImageLink".*?href="(https:\/\/upload\.wikimedia\.org\/[^"?]+)/s.exec(t);
  const num = (s) => Number(s.replaceAll(',', ''));
  return {
    licence: bestLicence([...t.matchAll(/class="licensetpl_short"[^>]*>(.*?)<\/span>/gs)].map((m) => text(m[1]))),
    by,
    taken: (/\b(?:19|20)\d\d\b/.exec(text(upTo(cell('date')))) || [null])[0],
    about: text(upTo(cell('desc'))).slice(0, 200),
    width: size ? num(size[1]) : null,
    height: size ? num(size[2]) : null,
    original: original ? original[1] : null,
  };
}

function categoryPage(html) {
  const t = plain(html);
  const files = [...t.matchAll(/<li class="gallerybox".*?<\/li>/gs)].map(([b]) => ({
    name: decodeURIComponent((/href="\/wiki\/File:([^"]+)"/.exec(b) || ['', ''])[1]),
    width: Number((/data-file-width="(\d+)"/.exec(b) || [0, 0])[1]),
    height: Number((/data-file-height="(\d+)"/.exec(b) || [0, 0])[1]),
  }));
  return {
    files: files.filter((f) => /\.jpe?g$/i.test(f.name) && f.width >= 1080 && f.height >= 700),
    subs: [...t.matchAll(/<div class="CategoryTreeItem">.*?title="Category:([^"]+)"/gs)].map((m) => text(m[1])),
  };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let last = 0;

// 주소를 하나씩 열어 본다. 막혔다고 하면(429) 알려 준 시간만큼 쉬고, 여러 주소를 주면 되는 것 하나만 받는다
async function open(urls) {
  const until = Date.now() + PATIENCE;
  let code;
  for (let turn = 0; ; turn++) {
    await sleep(Math.max(0, last + GAP - Date.now()));
    const out = execFileSync('curl', ['-sS', '-m', '90', '-A', 'magazine-photo-tool/1.0 (low volume)', '-w', '\n%{http_code} %header{retry-after}', urls[turn % urls.length]], { maxBuffer: 1 << 27 });
    last = Date.now();
    const cut = out.lastIndexOf('\n');
    const [status, wait] = out.subarray(cut + 1).toString().split(' ');
    code = status;
    if (status === '200') return out.subarray(0, cut);
    if (status !== '429') break;
    const rest = Math.min(Number(wait) || 15, 60) * 1000;
    if (Date.now() + rest > until) break;
    if (urls.length === 1 || turn % urls.length === urls.length - 1) await sleep(rest);
  }
  throw new Error(code === '429' ? '위키미디어가 잠시 막았어요. 10분 뒤에 다시 해 보거나 다른 사진을 고르세요' : `열지 못했어요 (${code}): ${decodeURI(urls[0])}`);
}

const slug = (name) => encodeURIComponent(name.trim().replace(/^File:/, '').replaceAll(' ', '_'));
const find = async (category) => categoryPage((await open([`${SITE}Category:${slug(category.replace(/^Category:/, ''))}`])).toString());

async function look(name) {
  const info = filePage((await open([`${SITE}File:${slug(name)}`])).toString());
  return { ...info, source: `${SITE}File:${slug(name)}` };
}

// 원본은 자주 막혀서 폭 1920, 1280 사본부터 받아 본다
function fetchImage({ original, width }) {
  const [base, tail] = original.split('/commons/');
  const small = (w) => `${base}/commons/thumb/${tail}/${w}px-${tail.split('/').pop()}`;
  return open([...[1920, 1280].filter((w) => width > w).map(small), original]);
}

module.exports = { filePage, categoryPage, bestLicence, find, look, fetchImage };
