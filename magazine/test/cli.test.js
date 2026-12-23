const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { issue } = require('./helpers');

const BIN = path.join(__dirname, '..', 'bin', 'mag.js');
function room() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mag-cli-'));
  const env = { ...process.env, MAG_ISSUES: path.join(dir, 'issues'), MAG_OUT: path.join(dir, 'out') };
  fs.mkdirSync(path.join(env.MAG_ISSUES, '900-a'), { recursive: true });
  fs.writeFileSync(path.join(env.MAG_ISSUES, '900-a', 'issue.json'), JSON.stringify(issue({ id: '900-a' })));
  return { dir, run: (...args) => spawnSync('node', [BIN, ...args], { env, encoding: 'utf8' }) };
}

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
  fs.writeFileSync(path.join(dir, 'kept.json'), JSON.stringify(list));
  assert.strictEqual(run('pull', path.join(dir, 'kept.json')).status, 0);
  const r = run('desk', '--text');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, 'out', 'desk', 'issues.json'), 'utf8')), list);
});
