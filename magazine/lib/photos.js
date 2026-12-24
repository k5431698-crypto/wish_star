// 사진첩. 사진 한 장마다 누가 찍었고 어떤 조건으로 쓰는지 photos.json에 적는다.
// 사진은 공개 저장소에 올리지 않고 비공개 편집실에 보관한다.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PHOTOS = process.env.MAG_PHOTOS || path.join(__dirname, '..', 'photos');

// link 허락 조건을 적어 둔 주소, cover 글자를 얹어도 되는가, ad 광고에 써도 되는가
const CC = 'https://creativecommons.org';
const LICENCES = [
  [/^CC0( 1\.0)?$/, { link: () => `${CC}/publicdomain/zero/1.0/`, cover: true, ad: true }],
  [/^Public domain$/, { link: () => `${CC}/publicdomain/mark/1.0/`, cover: true, ad: true }],
  [/^공공누리 1유형$/, { link: () => 'https://www.kogl.or.kr/info/license.do', cover: true, ad: true }],
  [/^CC BY (\d\.\d)( [a-z]{2})?$/, { link: (m) => `${CC}/licenses/by/${m[1]}/${m[2] ? `${m[2].trim()}/` : ''}`, cover: true, ad: false }],
  [/^CC BY-SA (\d\.\d)( [a-z]{2})?$/, { link: (m) => `${CC}/licenses/by-sa/${m[1]}/${m[2] ? `${m[2].trim()}/` : ''}`, cover: false, ad: false }],
  [/^Adobe Stock$/, { link: () => 'https://stock.adobe.com/license-terms', cover: true, ad: true }],
  [/^직접 찍음$/, { cover: true, ad: true, own: true }],
  [/^광고주 제공$/, { cover: true, ad: true, own: true }],
];

function licence(name) {
  for (const [re, rule] of LICENCES) {
    const m = re.exec(name || '');
    if (m) return { ...rule, link: rule.link ? rule.link(m) : null };
  }
  return null;
}

function album(dir = PHOTOS) {
  const file = path.join(dir, 'photos.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

function save(list, dir = PHOTOS) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'photos.json'), `${JSON.stringify(list, null, 1)}\n`);
}

function find(name, dir = PHOTOS) {
  const photo = album(dir)[name];
  if (!photo) return null;
  const file = path.join(dir, photo.file);
  return fs.existsSync(file) ? { ...photo, path: file } : null;
}

// 이 자리에 쓰면 안 되는 까닭. 괜찮으면 null
function problem(photo, where, sponsored = false) {
  const rule = licence(photo.licence);
  if (!rule) return `쓸 수 없는 라이선스예요 (${photo.licence || '적혀 있지 않음'})`;
  if (!photo.by) return '찍은 사람이 없어요';
  if (!photo.shows) return '무엇을 찍은 사진인지 적혀 있지 않아요';
  if (!rule.own && !/^https:\/\//.test(photo.source || '')) return '출처 주소가 없어요';
  if (sponsored && !rule.ad) return `광고에는 ${photo.licence} 사진을 쓰지 않아요. 광고주에게 받은 사진을 쓰세요`;
  if (where === 'cover' && !rule.cover) return `${photo.licence} 사진은 글자가 얹히는 표지에 쓰지 않아요`;
  return null;
}

const terms = (p) => ([p.by, '광고주 제공', '직접 찍음'].includes(p.licence) ? '' : `, ${p.licence}`);
const maker = (p) => `${p.by}${p.kind === 'place' && p.taken ? `(${String(p.taken).slice(0, 4)})` : ''}${terms(p)}`;
const credit = (p) => `${p.kind === 'mood' ? '참고 사진' : '사진'} ${maker(p)}`;
// 장소 카드용. 무엇을 찍은 사진인지까지 적어 다른 자리를 그곳으로 오해하지 않게 한다
const label = (p) => (p.kind === 'mood' ? credit(p) : `사진 ${p.shows}, ${maker(p)}`);

// 글에 쓰인 사진 이름과 자리
function used(issue) {
  const take = (where, x, at) => (x && x.photo ? [{ name: x.photo, where, at: at.replace(/\n/g, ' ') }] : []);
  return [...take('cover', issue.cover, '표지'), ...take('why', issue.why, '추천 이유'),
    ...(issue.places || []).flatMap((p) => take('place', p, p.name)), ...(issue.steps || []).flatMap((s) => take('step', s, s.title))];
}

/* 색: 사진 속 불빛과 어둠에서 두 색을 뽑는다. 밝기는 고정해서 글자가 늘 잘 보이게 한다 */
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function toLab([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => linear(v / 255));
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function toHex(L, C, h) {
  for (let c = C; ; c -= 0.004) {
    const [a, b] = [Math.max(c, 0) * Math.cos(h), Math.max(c, 0) * Math.sin(h)];
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c <= 0 || rgb.every((v) => v >= -0.0005 && v <= 1.0005)) return `#${rgb.map((v) => Math.round(gamma(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  }
}

function tones(pixels) {
  const labs = pixels.map(toLab).sort((x, y) => x[0] - y[0]);
  const lean = (some) => { // 색이 짙은 점일수록 크게 치는 평균 색
    let [a, b, w] = [0, 0, 0];
    for (const p of some) { const c = Math.hypot(p[1], p[2]); const k = c ** 1.5 + 1e-6; a += p[1] * k; b += p[2] * k; w += k; }
    return { c: Math.hypot(a, b) / w, h: Math.atan2(b, a) };
  };
  const bright = lean(labs.slice(Math.floor(labs.length * 0.8)));
  const night = lean(labs.slice(0, Math.max(1, Math.ceil(labs.length * 0.35))));
  const WARM = (82 * Math.PI) / 180; // 빛깔이 없는 사진은 백열등 색으로
  const light = bright.c < 0.02 ? toHex(0.9, 0.1, WARM) : toHex(0.88, Math.min(0.14, Math.max(0.1, bright.c * 1.35)), bright.h);
  const dark = night.c < 0.008 ? toHex(0.18, 0.008, WARM) : toHex(0.19, Math.min(0.05, Math.max(0.012, night.c)), night.h);
  return { light, dark };
}

function contrast(one, two) {
  const y = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const [a, b] = [y(one), y(two)].sort((p, q) => q - p);
  return (a + 0.05) / (b + 0.05);
}

// 글에 쓴 사진의 출처. 같은 사진은 한 번만
const credits = (issue, list) => [...new Set(used(issue).map((u) => u.name))].filter((n) => list[n]).map((n) => ({ name: n, ...list[n], text: label(list[n]) }));

const digest = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);

function checkNames(list) {
  for (const [name, p] of Object.entries(list)) if (!/^[a-z0-9-]+$/.test(name) || !/^[a-z0-9-]+\.jpg$/.test(p.file || '')) throw new Error(`사진 이름은 영어 소문자, 숫자, 줄표로만 적어요 (${name}, ${p.file})`);
}

// 편집실에서 받은 사진첩과 사진 파일을 제자리에 넣는다. 받은 파일은 이름이 제각각이라 내용으로 짝을 찾는다
function accept(list, files, dir = PHOTOS) {
  checkNames(list);
  save(list, dir);
  const bySha = new Map(Object.entries(list).map(([name, p]) => [p.sha, name]));
  const got = { put: [], missing: [], unknown: [] };
  for (const f of files) {
    const bytes = fs.readFileSync(f);
    const name = bySha.get(digest(bytes));
    if (!name) { got.unknown.push(path.basename(f)); continue; }
    fs.writeFileSync(path.join(dir, list[name].file), bytes);
    got.put.push(name);
  }
  got.missing = Object.keys(list).filter((n) => !fs.existsSync(path.join(dir, list[n].file)));
  return got;
}

module.exports = { PHOTOS, album, save, find, problem, credit, label, credits, licence, used, tones, contrast, digest, checkNames, accept };
