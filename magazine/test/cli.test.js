const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { issue } = require('./helpers');
const { digest } = require('../lib/photos');

const BIN = path.join(__dirname, '..', 'bin', 'mag.js');
function room() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mag-cli-'));
  const env = { ...process.env, MAG_ISSUES: path.join(dir, 'issues'), MAG_OUT: path.join(dir, 'out'), MAG_PHOTOS: path.join(dir, 'photos') };
  fs.mkdirSync(path.join(env.MAG_ISSUES, '900-a'), { recursive: true });
  fs.writeFileSync(path.join(env.MAG_ISSUES, '900-a', 'issue.json'), JSON.stringify(issue({ id: '900-a' })));
  return { dir, run: (...args) => spawnSync('node', [BIN, ...args], { env, encoding: 'utf8' }) };
}

// 편집실에서 받은 파일이 모인 폴더
function kept(dir, list, photos = {}, files = {}) {
  const from = path.join(dir, 'kept');
  fs.mkdirSync(path.join(from, 'photo'), { recursive: true });
  fs.writeFileSync(path.join(from, 'issues.json'), JSON.stringify(list));
  if (Object.keys(photos).length) fs.writeFileSync(path.join(from, 'photos.json'), JSON.stringify(photos));
  for (const [name, bytes] of Object.entries(files)) fs.writeFileSync(path.join(from, 'photo', name), bytes);
  return from;
}
const record = (file, bytes) => ({ file, by: 'Adobe Stock', licence: 'Adobe Stock', source: 'https://example.org/c', shows: '전구', kind: 'mood', light: '#FFE3A0', dark: '#17140F', sha: digest(Buffer.from(bytes)) });

test('사진첩과 받은 사진도 제자리에 풀고, 아직 안 받은 사진을 알려 준다', () => {
  const { dir, run } = room();
  const photos = { night: record('night.jpg', '밤'), lamp: record('lamp.jpg', '등') };
  const r = run('pull', kept(dir, [issue({ id: '900-a' })], photos, { 'night.jpg': '밤' }));
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'photos', 'night.jpg'), 'utf8'), '밤');
  assert.match(r.stdout, /사진첩 2장, 받은 사진 1장/);
  assert.match(run('photo', 'list').stdout, /lamp.*전구/);
});

test('받지 않은 사진이 필요하면 무엇을 받아야 하는지 알려 준다', () => {
  const { dir, run } = room();
  const list = [issue({ id: '900-a', cover: { title: '가', sub: '나', photo: 'lamp' } })];
  run('pull', kept(dir, list, { lamp: record('lamp.jpg', '등') }));
  const r = run('render', '900-a');
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout + r.stderr, /photo\/lamp\.jpg/);
});

test('새로 넣은 사진은 편집실에 올릴 묶음에 사진첩과 함께 들어간다', () => {
  const { dir, run } = room();
  run('pull', kept(dir, [issue({ id: '900-a' })], { night: record('night.jpg', '밤') }));
  const album = path.join(dir, 'photos', 'photos.json');
  fs.writeFileSync(album, JSON.stringify({ night: record('night.jpg', '밤'), lamp: record('lamp.jpg', '등') }));
  fs.writeFileSync(path.join(dir, 'photos', 'lamp.jpg'), '등');
  const r = run('desk', '--text');
  assert.strictEqual(r.status, 0, r.stderr);
  const { files } = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'desk', 'publish.json'), 'utf8'));
  assert.deepStrictEqual(files.map((f) => f.as), ['posts.json', 'issues.json', 'photos.json', 'photo/lamp.jpg']);
  for (const f of files) assert.ok(fs.existsSync(f.path), f.as);
});

test('보관한 글을 받지 않은 채로는 편집실 묶음을 만들지 않는다', () => {
  const { dir, run } = room();
  const r = run('desk', '--text');
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /pull/);
  assert.ok(!fs.existsSync(path.join(dir, 'out', 'desk')));
});

test('보관한 글을 받은 뒤에 만든 묶음에는 그 글이 모두 들어 있다', () => {
  const { dir, run } = room();
  const list = [issue({ id: '900-a' }), issue({ id: '901-b', date: '2027-01-04' })];
  assert.strictEqual(run('pull', kept(dir, list)).status, 0);
  const r = run('desk', '--text');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'out', 'desk', 'issues.json'), 'utf8')), list);
});

test('글을 고친 뒤에 사진을 더 받아도 고친 글은 그대로 남는다', () => {
  const { dir, run } = room();
  const photos = { night: record('night.jpg', '밤'), lamp: record('lamp.jpg', '등') };
  const from = kept(dir, [issue({ id: '900-a' })], photos);
  run('pull', from);
  const file = path.join(dir, 'issues', '900-a', 'issue.json');
  const edited = JSON.stringify(issue({ id: '900-a', cover: { title: '고친\n제목', sub: '나', photo: 'lamp' } }));
  fs.writeFileSync(file, edited);
  fs.writeFileSync(path.join(from, 'photo', 'lamp.jpg'), '등');
  const r = run('photo', 'get', from);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /lamp/);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'photos', 'lamp.jpg'), 'utf8'), '등');
  assert.strictEqual(fs.readFileSync(file, 'utf8'), edited);
});

test('이미 받은 뒤에 다시 받아서 고친 글을 덮지 않는다', () => {
  const { dir, run } = room();
  const from = kept(dir, [issue({ id: '900-a' })]);
  run('pull', from);
  const file = path.join(dir, 'issues', '900-a', 'issue.json');
  const before = JSON.stringify(issue({ id: '900-a', caption: { hook: '고친 첫 줄이에요.', body: '', tags: [] } }));
  fs.writeFileSync(file, before);
  const r = run('pull', from);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /photo get/);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), before);
});

test('필요한 사진이 없다는 말은 글을 덮지 않는 방법으로 안내한다', () => {
  const { dir, run } = room();
  run('pull', kept(dir, [issue({ id: '900-a', cover: { title: '가', sub: '나', photo: 'lamp' } })], { lamp: record('lamp.jpg', '등') }));
  assert.match(run('render', '900-a').stderr, /photo get/);
});
