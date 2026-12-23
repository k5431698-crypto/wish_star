const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { load, setDate, restore } = require('../lib/store');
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

test('편집실에서 받은 글 묶음으로 글 폴더를 통째로 맞춘다', () => {
  const dir = folder(['900-a', issue({ id: '900-a' })], ['901-gone', issue({ id: '901-gone' })]);
  const list = [issue({ id: '900-a', date: '2027-01-04' }), issue({ id: '902-new', date: '2027-01-06' })];
  restore(list, dir);
  assert.deepStrictEqual(load(dir), list);
});

test('받은 묶음이 비었거나 이름이 이상하면 폴더를 건드리지 않는다', () => {
  const dir = folder(['900-a', issue({ id: '900-a' })]);
  for (const bad of [[], {}, [{ id: '../../x', date: '2027-01-04' }], [{ date: '2027-01-04' }]]) assert.throws(() => restore(bad, dir), /글 묶음/);
  assert.deepStrictEqual(load(dir).map((i) => i.id), ['900-a']);
});
