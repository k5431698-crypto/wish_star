#!/usr/bin/env node
// 일곱시반 편집 도구
//   node bin/mag.js pull   <받은 폴더>     편집실에서 받은 글, 사진첩, 사진을 제자리에 풀기 (글 폴더는 통째로 바뀜. 하루에 한 번만)
//   node bin/mag.js next   [개수]         다음에 채울 날짜와 분야
//   node bin/mag.js reflow <그대로 둘 글...> -- <보류한 글...>   날짜가 지난 글을 다음 칸으로 미루기
//   node bin/mag.js check  [글 이름...]   규칙 검사 (이름이 없으면 전부)
//   node bin/mag.js photo  list           사진첩 보기: 이름, 무엇을 찍었는지, 어느 글에 썼는지
//   node bin/mag.js photo  get  <받은 폴더>     편집실에서 더 받은 사진 파일만 넣기 (글은 그대로 둠)
//   node bin/mag.js photo  find <분류>    위키미디어 공용의 분류에서 쓸 만한 크기의 사진 찾기
//   node bin/mag.js photo  take <파일 이름> <새 이름> <무엇을 찍었나> [보일 자리]   라이선스를 읽어 확인하고 사진첩에 넣기
//   node bin/mag.js photo  add  <사진 파일> <새 이름> <기록.json>   직접 받은 사진 넣기
//   node bin/mag.js render [글 이름...]   카드 그림 만들기 → out/<글 이름>/
//   node bin/mag.js sheet  <글 이름>      앞뒤 글 표지와 카드를 한 장에 모아 보기 → out/<글 이름>/sheet.jpg
//   node bin/mag.js desk   [글 이름...]   편집실에 올릴 묶음 만들기 → out/desk/ (이름을 주면 그 글 그림만, --text는 그림 없이)
//   node bin/mag.js links  <글 이름...>   프로필에 거는 링크 모음 만들기 → out/links/index.html (확인을 마친 글만)
//   node bin/mag.js brand                 프로필 사진과 하이라이트 표지 만들기 → brand/
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { load, setDate, restore } = require('../lib/store');
const { check } = require('../lib/rules');
const photos = require('../lib/photos');
const { nextOpen, reflow, adShare, around, CATEGORIES, EPOCH, HOLIDAYS } = require('../lib/plan');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.MAG_OUT || path.join(ROOT, 'out');
const PULLED = path.join(OUT, 'pulled.json'); // 편집실에서 받은 그대로의 사진첩과 표지 조각. 없으면 아직 안 받은 것
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const readJson = (file, or) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : or);
const writeJson = (file, x) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(x, null, 1)); };

function pick(all, ids) {
  const unknown = ids.filter((id) => !all.some((i) => i.id === id));
  if (unknown.length) throw new Error(`없는 글이에요: ${unknown.join(', ')}`);
  return ids.length ? all.filter((i) => ids.includes(i.id)) : all;
}

function report(issues, all) {
  const album = photos.album();
  let bad = 0;
  for (const i of issues) {
    const { errors, warnings } = check(i, all, album);
    bad += errors.length;
    console.log(`${errors.length ? '✗' : '✓'} ${i.date} ${i.id}`);
    for (const e of errors) console.log(`    고칠 것: ${e}`);
    for (const w of warnings) console.log(`    확인할 것: ${w}`);
  }
  return bad;
}

async function draw(issues, all) {
  if (report(issues, all)) throw new Error('규칙 검사를 통과하지 못해서 그림을 만들지 않았어요');
  const need = [...new Set(issues.flatMap((i) => photos.used(i).map((u) => u.name)))].filter((n) => !photos.find(n));
  if (need.length) throw new Error(`사진 파일을 아직 받지 않았어요. 편집실에서 받은 다음 photo get <받은 폴더>를 하세요: ${need.map((n) => `photo/${photos.album()[n].file}`).join(', ')}`);
  const results = await require('../lib/render').render(issues, OUT);
  for (const r of results) for (const p of r.problems) console.log(`    그림 문제: ${r.id} ${p}`);
  if (results.some((r) => r.problems.length)) throw new Error('고칠 카드가 있어요');
  return results;
}

// 받은 폴더에 든 사진 파일을 사진첩에 넣는다
function acceptFrom(from, list) {
  const dir = path.join(from, 'photo');
  const got = photos.accept(list, fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => path.join(dir, f)) : []);
  if (got.unknown.length) console.log(`사진첩에 없거나 내용이 달라진 파일: ${got.unknown.join(', ')}`);
  return got;
}

const photo = {
  get([from]) {
    const { put } = acceptFrom(from, photos.album());
    console.log(put.length ? `사진을 넣었어요: ${put.join(', ')}` : '넣을 사진이 없어요. 편집실의 photo/ 아래 파일을 받았는지 보세요');
  },
  list() {
    const all = load();
    for (const [name, p] of Object.entries(photos.album())) {
      const where = all.filter((i) => photos.used(i).some((u) => u.name === name)).map((i) => i.id.slice(0, 3));
      const rule = photos.licence(p.licence) || {};
      console.log(`${name} | ${p.shows} | ${p.kind === 'place' ? '장소' : '참고'} | ${p.licence}${rule.cover ? '' : ' (글자를 얹는 표지에는 못 씀)'} | ${where.length ? `쓴 글 ${where.join(', ')}` : '아직 안 씀'}`);
    }
  },
  async find([category]) {
    const { files, subs } = await require('../lib/commons').find(category);
    for (const f of files) console.log(`${f.width}×${f.height} ${f.name}`);
    console.log(files.length ? '쓸 사진을 골라 photo take로 받으세요. 라이선스는 그때 확인해요' : '쓸 만한 크기의 사진이 없어요');
    if (subs.length) console.log(`아래 분류: ${subs.join(' / ')}`);
  },
  async take([file, name, shows, focus]) {
    if (!shows) throw new Error('무엇을 찍은 사진인지 적어 주세요: photo take <파일 이름> <새 이름> <무엇을 찍었나>');
    const commons = require('../lib/commons');
    const info = await commons.look(file);
    if (!info.licence) throw new Error(`쓸 수 있는 라이선스가 없어요: ${file}`);
    console.log(`${info.licence}, ${info.by}, ${info.taken || '찍은 해 모름'}, ${info.width}×${info.height}\n설명: ${info.about}`);
    const raw = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mag-photo-')), 'raw.jpg');
    fs.writeFileSync(raw, await commons.fetchImage(info));
    await photo.keep(raw, name, { by: info.by, licence: info.licence, source: info.source, shows, kind: 'place', taken: info.taken, ...(focus ? { focus } : {}) });
  },
  async add([file, name, facts]) {
    await photo.keep(file, name, readJson(facts));
  },
  async keep(file, name, facts) {
    const p = await require('../lib/darkroom').develop(file, name, facts);
    console.log(`사진첩에 넣었어요: ${name} ${p.width}×${p.height}\n열어 보고 얼굴이 또렷한 사람이 없는지, 정말 그곳인지 확인하세요: ${path.join(photos.PHOTOS, p.file)}`);
  },
};

const commands = {
  pull([from]) {
    if (fs.existsSync(PULLED)) throw new Error(`이미 받았어요. 다시 받으면 고친 글이 사라져요. 사진만 더 받았으면 photo get <받은 폴더>를 쓰세요. 처음부터 다시 하려면 ${path.relative(process.cwd(), PULLED)}을 지우세요`);
    restore(readJson(path.join(from, 'issues.json')));
    const known = readJson(path.join(from, 'photos.json'), {});
    const got = acceptFrom(from, known);
    writeJson(PULLED, { photos: known, thumbs: readJson(path.join(from, 'thumbs.json'), {}) });
    const all = load();
    console.log(`글 ${all.length}편을 받았어요. 마지막 글은 ${all[all.length - 1].date} ${all[all.length - 1].id}`);
    console.log(`사진첩 ${Object.keys(known).length}장, 받은 사진 ${Object.keys(known).length - got.missing.length}장`);
  },
  check(ids) {
    const all = load();
    if (report(pick(all, ids), all)) process.exitCode = 1;
  },
  async photo([what, ...args]) {
    if (!['list', 'get', 'find', 'take', 'add'].includes(what)) throw new Error('photo 뒤에는 list, get, find, take, add 가운데 하나를 적어요');
    await photo[what](args);
  },
  async render(ids) {
    const all = load();
    for (const r of await draw(pick(all, ids), all)) console.log(`그림 ${r.files.length}장: ${path.relative(process.cwd(), r.dir)}`);
  },
  async sheet([id]) {
    const all = load();
    const [issue] = pick(all, [id]);
    const [r] = await draw([issue], all);
    const thumbs = { ...readJson(PULLED, {}).thumbs, [id]: r.thumb };
    console.log(await require('../lib/render').sheet(r, around(issue, all).map((i) => thumbs[i.id]).filter(Boolean)));
  },
  next([n]) {
    const all = load();
    const from = today() < EPOCH ? EPOCH : today(); // 첫 발행일 전에는 첫 발행일부터 센다
    console.log(`오늘 ${today()}`);
    const open = nextOpen(all, from, Number(n) || 5);
    for (const s of open) console.log(`빈칸 ${s.date} (${s.weekday}) ${s.category} ${CATEGORIES[s.category].label}${s.holiday ? ` · 공휴일(${s.holiday})` : ''}`);
    const year = open[open.length - 1].date.slice(0, 4);
    if (!Object.keys(HOLIDAYS).some((d) => d.startsWith(year))) console.log(`${year}년 공휴일이 lib/plan.js에 아직 없어요. 월력요항을 찾아 채워 주세요`);
    const ready = all.filter((i) => i.date >= from && i.category !== 'intro').length;
    console.log(`앞으로 나갈 글 ${ready}편, 최근 20편 중 광고 ${Math.round(adShare(all) * 100)}%`);
    const late = all.filter((i) => i.expires && i.expires < from).map((i) => i.id);
    if (late.length) console.log(`유효 기간이 지난 글: ${late.join(', ')}`);
  },
  reflow(args) {
    const all = load();
    const cut = args.includes('--') ? args.indexOf('--') : args.length;
    const [done, held] = [args.slice(0, cut), args.slice(cut + 1)];
    pick(all, [...done, ...held]);
    const { moves, late } = reflow(all, { today: today(), done, held });
    for (const m of moves) { setDate(m.id, m.to); console.log(`${m.id}: ${m.from} → ${m.to}`); }
    for (const id of late) console.log(`${id}: 새 날짜 전에 유효 기간이 끝나요. 내용을 고치거나 폴더를 지우세요`);
    if (!moves.length && !late.length) console.log('밀린 글이 없어요');
  },
  async brand() {
    console.log((await require('../lib/brand').brand(path.join(ROOT, 'brand'))).join('\n'));
  },
  links(ids) {
    const all = load();
    const chosen = ids.length ? pick(all, ids) : [];
    if (report(chosen, all)) throw new Error('규칙 검사를 통과하지 못한 글이 있어요');
    const file = path.join(OUT, 'links', 'index.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const thumbs = readJson(path.join(OUT, 'desk', 'thumbs.json'), readJson(PULLED, {}).thumbs);
    fs.writeFileSync(file, require('../lib/links').links(all, ids, today(), { list: photos.album(), thumbs }));
    console.log(`링크 모음: ${file}`);
  },
  async desk(ids) {
    const pulled = readJson(PULLED);
    if (!pulled) throw new Error('편집실에 보관한 글을 먼저 받아 주세요: node bin/mag.js pull <받은 폴더>');
    const all = load();
    const only = ids[0] === '--text' ? [] : pick(all, ids).map((i) => i.id);
    const { data, files, remove } = require('../lib/desk').bundle(all, today(), only, { list: photos.album(), known: pulled.photos });
    const chosen = all.filter((i) => files.some((f) => f.startsWith(`img/${i.id}/`)));
    const dir = path.join(OUT, 'desk');
    fs.rmSync(dir, { recursive: true, force: true });
    const thumbs = { ...pulled.thumbs };
    for (const r of await draw(chosen, all)) {
      fs.cpSync(r.dir, path.join(dir, 'img', r.id), { recursive: true });
      thumbs[r.id] = r.thumb;
    }
    for (const id of Object.keys(thumbs)) if (!all.some((i) => i.id === id)) delete thumbs[id];
    if (chosen.length) files.push('thumbs.json');
    writeJson(path.join(dir, 'thumbs.json'), thumbs);
    writeJson(path.join(dir, 'posts.json'), data);
    writeJson(path.join(dir, 'photos.json'), photos.album());
    for (const f of files.filter((x) => x.startsWith('photo/'))) fs.cpSync(path.join(photos.PHOTOS, path.basename(f)), path.join(dir, f));
    fs.writeFileSync(path.join(dir, 'issues.json'), `[\n${all.map((i) => JSON.stringify(i)).join(',\n')}\n]\n`); // 글 원본 보관
    // 편집실에 올릴 때 그대로 쓰는 목록
    writeJson(path.join(dir, 'publish.json'), { files: files.map((as) => ({ as, path: path.join(dir, as) })), remove });
    console.log(`올릴 파일 ${files.length}개, 뺄 그림 ${remove.length}개: ${path.join(dir, 'publish.json')}`);
  },
};

const [name, ...args] = process.argv.slice(2);
if (!commands[name]) {
  const help = fs.readFileSync(__filename, 'utf8').split('\n').slice(1);
  console.log(help.slice(0, help.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exitCode = name ? 1 : 0;
} else {
  Promise.resolve().then(() => commands[name](args)).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
