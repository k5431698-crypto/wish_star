#!/usr/bin/env node
// 일곱시반 편집 도구
//   node bin/mag.js check  [글 이름...]   규칙 검사 (이름이 없으면 전부)
//   node bin/mag.js render [글 이름...]   카드 그림 만들기 → out/<글 이름>/
//   node bin/mag.js sheet  <글 이름>      카드를 한 장에 모아 보기 → out/<글 이름>/sheet.png
//   node bin/mag.js next   [개수]         다음에 채울 날짜와 분야
//   node bin/mag.js desk   [글 이름...]   편집실에 올릴 묶음 만들기 → out/desk/ (이름을 주면 그 글 그림만)
//   node bin/mag.js brand                 프로필 사진과 하이라이트 표지 만들기 → brand/
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('../lib/store');
const { check } = require('../lib/rules');
const { nextOpen, adShare, CATEGORIES, EPOCH } = require('../lib/plan');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'out');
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
    for (const s of nextOpen(all, from, Number(n) || 5)) console.log(`빈칸 ${s.date} (${s.weekday}) ${s.category} ${CATEGORIES[s.category].label}`);
    const ready = all.filter((i) => i.date >= from && i.category !== 'intro').length;
    console.log(`앞으로 나갈 글 ${ready}편, 최근 20편 중 광고 ${Math.round(adShare(all) * 100)}%`);
    const late = all.filter((i) => i.expires && i.expires < from).map((i) => i.id);
    if (late.length) console.log(`유효 기간이 지난 글: ${late.join(', ')}`);
  },
  async brand() {
    console.log((await require('../lib/brand').brand(path.join(ROOT, 'brand'))).join('\n'));
  },
  async desk(ids) {
    const all = load();
    pick(all, ids);
    const { data, files, remove } = require('../lib/desk').bundle(all, today(), ids);
    const chosen = all.filter((i) => files.some((f) => f.startsWith(`img/${i.id}/`)));
    const dir = path.join(OUT, 'desk');
    fs.rmSync(dir, { recursive: true, force: true });
    for (const r of await draw(chosen, all)) fs.cpSync(r.dir, path.join(dir, 'img', r.id), { recursive: true });
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'posts.json'), JSON.stringify(data, null, 1));
    // 편집실에 올릴 때 그대로 쓰는 목록
    const list = { files: files.map((as) => ({ as, path: path.join(dir, as) })), remove };
    fs.writeFileSync(path.join(dir, 'publish.json'), JSON.stringify(list, null, 1));
    console.log(`올릴 파일 ${files.length}개, 뺄 그림 ${remove.length}개: ${path.join(dir, 'publish.json')}`);
  },
};

const [name, ...args] = process.argv.slice(2);
if (!commands[name]) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 8).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exitCode = name ? 1 : 0;
} else {
  Promise.resolve().then(() => commands[name](args)).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
