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
  if (['cover', 'scene'].includes(where) && !rule.cover) return `${photo.licence} 사진은 글자가 얹히는 ${where === 'cover' ? '표지' : '장면'}에 쓰지 않아요`;
  return null;
}

const terms = (p) => ([p.by, '광고주 제공', '직접 찍음'].includes(p.licence) ? '' : `, ${p.licence}`);
const maker = (p) => `${p.by}${p.kind === 'place' && p.taken ? `(${String(p.taken).slice(0, 4)})` : ''}${terms(p)}`;
const credit = (p) => `${p.kind === 'mood' ? '참고 사진' : '사진'} ${maker(p)}`;
// 장소 카드용. 무엇을 찍은 사진인지까지 적어 다른 자리를 그곳으로 오해하지 않게 한다
const label = (p) => (p.kind === 'mood' ? credit(p) : `사진 ${p.shows}, ${maker(p)}`);

// 표지의 짜임. full은 사진을 가득 채우고 그 위에 제목을 얹는다. page와 sheet는 사진과 글자를 따로 둔다. word는 글자만 쓴다
const LAYOUTS = ['full', 'page', 'sheet', 'word'];
const layoutOf = (cover) => cover.layout || (cover.photo ? 'page' : 'word');
// 사진 묶음 표지에 놓을 사진 두세 장. 따로 고르지 않으면 장소 사진을 차례로 쓴다
function coverPhotos(issue) {
  const c = issue.cover || {};
  const kind = layoutOf(c);
  if (kind === 'sheet') return (c.photos || (issue.places || []).map((p) => p.photo).filter(Boolean)).slice(0, 3);
  return kind === 'word' || !c.photo ? [] : [c.photo];
}

// 글에 쓰인 사진 이름과 자리. cover는 글자가 얹히는 표지, page는 글자와 떨어진 표지
function used(issue) {
  const take = (where, x, at) => (x && x.photo ? [{ name: x.photo, where, at: at.replace(/\n/g, ' ') }] : []);
  const front = { full: () => take('cover', issue.cover, '표지'), page: () => take('page', issue.cover, '표지'), sheet: () => coverPhotos(issue).map((name) => ({ name, where: 'page', at: '표지' })), word: () => [] };
  return [...(front[layoutOf(issue.cover)] || front.page)(), ...take('why', issue.why, '추천 이유'), ...(issue.scenes || []).flatMap((s) => take('scene', s, s.title)), ...take('scene', issue.visit, '가는 법'),
    ...(issue.places || []).flatMap((p) => take('place', p, p.name)), ...(issue.steps || []).flatMap((s) => take('step', s, s.title)),
    ...take('table', issue.table, '표'), ...take('booking', issue.booking, '예약 방법'), ...take('wrap', issue.wrap, '마무리')];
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

module.exports = { maker, PHOTOS, LAYOUTS, layoutOf, coverPhotos, album, save, find, problem, credit, label, credits, licence, used, digest, checkNames, accept };
