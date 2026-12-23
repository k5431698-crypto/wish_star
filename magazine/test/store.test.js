const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { load, setDate } = require('../lib/store');
const { issue } = require('./helpers');

function folder(...items) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mag-store-'));
  for (const [name, i] of items) { fs.mkdirSync(path.join(dir, name)); fs.writeFileSync(path.join(dir, name, 'issue.json'), typeof i === 'string' ? i : JSON.stringify(i)); }
  return dir;
}

test('날짜가 빠른 글부터 읽는다', () => {
  const dir = folder(['901-b', issue({ id: '901-b', date: '2027-01-04' })], ['900-a', issue({ id: '900-a', date: '2026-12-28' })]);
  assert.deepStrictEqual(load(dir).map((i) => i.id), ['900-a', '901-b']);
});

test('폴더 이름과 글 이름이 다르면 알려 준다', () => {
  assert.throws(() => load(folder(['900-a', issue({ id: '900-b' })])), /900-a.*900-b/s);
});

test('깨진 파일은 어느 글인지 알려 준다', () => {
  assert.throws(() => load(folder(['900-a', '{ "id": '])), /900-a/);
});

test('날짜만 바꾸고 나머지 글자는 건드리지 않는다', () => {
  const text = '{\n  "id": "900-a",\n  "date": "2026-12-28", "expires": "2027-01-31",\n  "places": [{ "from": "2026-12-28" }]\n}\n';
  const dir = folder(['900-a', text]);
  setDate('900-a', '2027-01-04', dir);
  assert.strictEqual(fs.readFileSync(path.join(dir, '900-a', 'issue.json'), 'utf8'), text.replace('"date": "2026-12-28"', '"date": "2027-01-04"'));
});
