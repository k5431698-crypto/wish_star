// issues/ 폴더의 글을 읽는다. 글 하나가 폴더 하나이고, 사실은 issue.json에만 적는다.
const fs = require('node:fs');
const path = require('node:path');

const ISSUES = process.env.MAG_ISSUES || path.join(__dirname, '..', 'issues');

function load(dir = ISSUES) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      let issue;
      try {
        issue = JSON.parse(fs.readFileSync(path.join(dir, d.name, 'issue.json'), 'utf8'));
      } catch (e) {
        throw new Error(`${d.name}/issue.json을 읽지 못했어요: ${e.message}`);
      }
      if (issue.id !== d.name) throw new Error(`폴더 이름과 글 이름이 달라요: ${d.name} / ${issue.id}`);
      return issue;
    })
    .sort((a, b) => (a.date + a.id < b.date + b.id ? -1 : 1));
}

function setDate(id, date, dir = ISSUES) {
  const file = path.join(dir, id, 'issue.json');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/("date":\s*")\d{4}-\d{2}-\d{2}"/, `$1${date}"`));
}

// 편집실에 보관한 글 묶음으로 폴더를 통째로 맞춘다. 묶음에 없는 글은 지운다
function restore(list, dir = ISSUES) {
  if (!Array.isArray(list) || !list.length || list.some((i) => !/^\d{3}-[a-z0-9-]+$/.test(i.id))) throw new Error('글 묶음이 비었거나 이름이 이상해서 글 폴더를 그대로 두었어요');
  fs.rmSync(dir, { recursive: true, force: true });
  for (const i of list) {
    fs.mkdirSync(path.join(dir, i.id), { recursive: true });
    fs.writeFileSync(path.join(dir, i.id, 'issue.json'), `${JSON.stringify(i, null, 2)}\n`);
  }
}

module.exports = { load, setDate, restore, ISSUES };
