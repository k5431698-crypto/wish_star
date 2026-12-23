#!/usr/bin/env node
// 일곱시반 편집 도구
//   node bin/mag.js pull   <issues.json>  편집실에 보관한 글 묶음을 issues/ 폴더로 풀기 (폴더를 통째로 바꿈)
//   node bin/mag.js check  [글 이름...]   규칙 검사 (이름이 없으면 전부)
//   node bin/mag.js render [글 이름...]   카드 그림 만들기 → out/<글 이름>/
//   node bin/mag.js sheet  <글 이름>      카드를 한 장에 모아 보기 → out/<글 이름>/sheet.png
//   node bin/mag.js next   [개수]         다음에 채울 날짜와 분야
//   node bin/mag.js reflow <그대로 둘 글...> -- <보류한 글...>   날짜가 지난 글을 다음 칸으로 미루기
//   node bin/mag.js desk   [글 이름...]   편집실에 올릴 묶음 만들기 → out/desk/ (이름을 주면 그 글 그림만, --text는 그림 없이)
//   node bin/mag.js links  <글 이름...>   프로필에 거는 링크 모음 만들기 → out/links/index.html (확인을 마친 글만)
//   node bin/mag.js brand                 프로필 사진과 하이라이트 표지 만들기 → brand/
const fs = require('node:fs');
const path = require('node:path');
const { load, setDate, restore } = require('../lib/store');
const { check } = require('../lib/rules');
const { nextOpen, reflow, adShare, CATEGORIES, EPOCH, HOLIDAYS } = require('../lib/plan');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.MAG_OUT || path.join(ROOT, 'out');
const PULLED = path.join(OUT, 'pulled'); // 보관한 글을 받았다는 표시. 없이 올리면 그동안의 글이 덮인다
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());

function pick(all, ids) {
  const unknown = ids.filter((id) => !all.some((i) => i.id === id));
  if (unknown.length) throw new Error(`없는 글이에요: ${unknown.join(', ')}`);
  return ids.length ? all.filter((i) => ids.includes(i.id)) : all;
}

function report(issues, all) {
  let bad = 0;
  for (const i of issues) {
    const { errors, warnings } = check(i, all);
    bad += errors.length;
    console.log(`${errors.length ? '✗' : '✓'} ${i.date} ${i.id}`);
    for (const e of errors) console.log(`    고칠 것: ${e}`);
    for (const w of warnings) console.log(`    확인할 것: ${w}`);
  }
  return bad;
}

async function draw(issues, all) {
  if (report(issues, all)) throw new Error('규칙 검사를 통과하지 못해서 그림을 만들지 않았어요');
  const results = await require('../lib/render').render(issues, OUT);
  for (const r of results) for (const p of r.problems) console.log(`    그림 문제: ${r.id} ${p}`);
  if (results.some((r) => r.problems.length)) throw new Error('글이 칸을 넘친 카드가 있어요');
  return results;
}

const commands = {
  pull([file]) {
    restore(JSON.parse(fs.readFileSync(file, 'utf8')));
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(PULLED, today());
    const all = load();
    console.log(`글 ${all.length}편을 받았어요. 마지막 글은 ${all[all.length - 1].date} ${all[all.length - 1].id}`);
  },
  check(ids) {
    const all = load();
    if (report(pick(all, ids), all)) process.exitCode = 1;
  },
  async render(ids) {
    const all = load();
    for (const r of await draw(pick(all, ids), all)) console.log(`그림 ${r.files.length}장: ${path.relative(process.cwd(), r.dir)}`);
  },
  async sheet([id]) {
    const all = load();
    const [r] = await draw(pick(all, [id]), all);
    console.log(await require('../lib/render').sheet(r));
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
    fs.writeFileSync(file, require('../lib/links').links(all, ids, today()));
    console.log(`링크 모음: ${file}`);
  },
  async desk(ids) {
    if (!fs.existsSync(PULLED)) throw new Error('편집실에 보관한 글(issues.json)을 먼저 받아 주세요: node bin/mag.js pull <issues.json>');
    const all = load();
    const only = ids[0] === '--text' ? [] : pick(all, ids).map((i) => i.id);
    const { data, files, remove } = require('../lib/desk').bundle(all, today(), only);
    const chosen = all.filter((i) => files.some((f) => f.startsWith(`img/${i.id}/`)));
    const dir = path.join(OUT, 'desk');
    fs.rmSync(dir, { recursive: true, force: true });
    for (const r of await draw(chosen, all)) fs.cpSync(r.dir, path.join(dir, 'img', r.id), { recursive: true });
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'posts.json'), JSON.stringify(data, null, 1));
    fs.writeFileSync(path.join(dir, 'issues.json'), `[\n${all.map((i) => JSON.stringify(i)).join(',\n')}\n]\n`); // 글 원본 보관
    // 편집실에 올릴 때 그대로 쓰는 목록
    const list = { files: files.map((as) => ({ as, path: path.join(dir, as) })), remove };
    fs.writeFileSync(path.join(dir, 'publish.json'), JSON.stringify(list, null, 1));
    console.log(`올릴 파일 ${files.length}개, 뺄 그림 ${remove.length}개: ${path.join(dir, 'publish.json')}`);
  },
};

const [name, ...args] = process.argv.slice(2);
if (!commands[name]) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 11).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exitCode = name ? 1 : 0;
} else {
  Promise.resolve().then(() => commands[name](args)).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
