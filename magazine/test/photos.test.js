const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { album, find, problem, credit, label, tones, contrast, accept, used } = require('../lib/photos');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mag-photos-'));
const rec = (patch = {}) => ({ file: 'a.jpg', by: '문화재청', licence: '공공누리 1유형', source: 'https://example.org/a', kind: 'place', shows: '밤의 온실', taken: '2013', light: '#FFD98A', dark: '#071633', ...patch });
function room(records, files = ['a.jpg']) {
  const dir = temp();
  fs.writeFileSync(path.join(dir, 'photos.json'), JSON.stringify(records));
  for (const f of files) fs.writeFileSync(path.join(dir, f), 'x');
  return dir;
}

test('사진첩이 아직 없으면 빈 것으로 본다', () => {
  assert.deepStrictEqual(album(path.join(temp(), 'none')), {});
});

test('사진첩에 적혀 있고 파일도 있을 때만 사진을 내준다', () => {
  const dir = room({ night: rec(), lost: rec({ file: 'gone.jpg' }) });
  assert.strictEqual(find('night', dir).path, path.join(dir, 'a.jpg'));
  assert.strictEqual(find('lost', dir), null);
  assert.strictEqual(find('typo', dir), null);
});

test('고치거나 돈 받고 쓰는 것을 막는 라이선스는 받지 않는다', () => {
  for (const licence of ['CC BY-NC 2.0', 'CC BY-ND 4.0', '공공누리 4유형', '', 'All rights reserved']) assert.match(problem(rec({ licence }), 'place'), /쓸 수 없는/, licence);
  for (const licence of ['CC0', 'Public domain', '공공누리 1유형', 'CC BY 2.0', 'CC BY-SA 4.0', 'Adobe Stock', '직접 찍음']) assert.strictEqual(problem(rec({ licence }), 'place'), null, licence);
});

test('같은 조건으로 공개해야 하는 사진(CC BY-SA)은 글자가 얹히는 표지와 광고에 쓰지 않는다', () => {
  const sa = rec({ licence: 'CC BY-SA 4.0' });
  assert.match(problem(sa, 'cover'), /표지/);
  assert.match(problem(sa, 'place', true), /광고/);
  assert.strictEqual(problem(rec(), 'cover'), null);
});

test('광고에는 이름을 밝히고 빌려 쓰는 사진 대신 광고주 사진을 쓴다', () => {
  assert.match(problem(rec({ licence: 'CC BY 4.0' }), 'place', true), /광고/);
  assert.strictEqual(problem(rec({ licence: '광고주 제공' }), 'place', true), null);
});

test('찍은 사람과 출처 주소, 무엇을 찍었는지가 없으면 쓰지 않는다', () => {
  assert.match(problem(rec({ by: '' }), 'place'), /찍은 사람/);
  assert.match(problem(rec({ source: '' }), 'place'), /출처/);
  assert.match(problem(rec({ shows: '' }), 'place'), /무엇을/);
  assert.strictEqual(problem(rec({ licence: '직접 찍음', source: undefined }), 'place'), null); // 내가 찍은 사진은 주소가 없다
});

test('사진 설명에는 찍은 사람, 해, 라이선스를 적고 분위기 사진은 참고 사진이라고 밝힌다', () => {
  assert.strictEqual(credit(rec()), '사진 문화재청(2013), 공공누리 1유형');
  assert.strictEqual(credit(rec({ by: 'Novusordo2020', licence: 'CC BY-SA 4.0', taken: '2017-11-14' })), '사진 Novusordo2020(2017), CC BY-SA 4.0');
  assert.strictEqual(credit(rec({ kind: 'mood', by: 'Adobe Stock', licence: 'Adobe Stock', taken: undefined })), '참고 사진 Adobe Stock');
});

test('장소 카드에는 사진이 무엇을 찍은 것인지도 적는다', () => {
  assert.strictEqual(label(rec({ shows: '창경궁 대온실 야경' })), '사진 창경궁 대온실 야경, 문화재청(2013), 공공누리 1유형');
  assert.strictEqual(label(rec({ kind: 'mood', by: 'Adobe Stock', licence: 'Adobe Stock' })), '참고 사진 Adobe Stock');
});

test('사진의 불빛과 어둠에서 두 색을 뽑고, 두 색은 늘 또렷이 갈린다', () => {
  const night = [...Array(80).fill([8, 14, 40]), ...Array(20).fill([255, 190, 90])]; // 남색 밤, 주황 불빛
  const { light, dark } = tones(night);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, , b] = rgb(light);
  assert.ok(r > b + 40, `불빛은 따뜻해야 한다 ${light}`);
  assert.ok(rgb(dark)[2] > rgb(dark)[0], `어둠은 푸르러야 한다 ${dark}`);
  for (const px of [night, Array(50).fill([128, 128, 128]), Array(50).fill([250, 250, 250]), Array(50).fill([0, 0, 0])]) {
    const t = tones(px);
    assert.ok(contrast(t.light, t.dark) >= 9, JSON.stringify(t));
  }
});

test('편집실에서 받은 사진 파일은 내용으로 짝을 찾아 제자리에 넣는다', () => {
  const dir = temp();
  const from = temp();
  fs.writeFileSync(path.join(from, 'blob-1.jpg'), 'hello');
  fs.writeFileSync(path.join(from, 'blob-2.jpg'), 'stranger');
  const sha = require('node:crypto').createHash('sha256').update('hello').digest('hex').slice(0, 16);
  const list = { night: rec({ file: 'night.jpg', sha }), later: rec({ file: 'later.jpg', sha: 'ffff' }) };
  const got = accept(list, [path.join(from, 'blob-1.jpg'), path.join(from, 'blob-2.jpg')], dir);
  assert.deepStrictEqual(got, { put: ['night'], missing: ['later'], unknown: ['blob-2.jpg'] });
  assert.strictEqual(fs.readFileSync(path.join(dir, 'night.jpg'), 'utf8'), 'hello');
  assert.deepStrictEqual(album(dir), list);
});

test('이미 받아 둔 사진은 다시 받지 않아도 된다', () => {
  const dir = temp();
  fs.writeFileSync(path.join(dir, 'night.jpg'), 'hello');
  const sha = require('node:crypto').createHash('sha256').update('hello').digest('hex').slice(0, 16);
  assert.deepStrictEqual(accept({ night: rec({ file: 'night.jpg', sha }) }, [], dir), { put: [], missing: [], unknown: [] });
});

test('사진첩의 파일 이름은 폴더 밖을 가리킬 수 없다', () => {
  assert.throws(() => accept({ x: rec({ file: '../../x.jpg', sha: 'a' }) }, [], temp()), /이름/);
  assert.throws(() => accept({ 'x/y': rec({ sha: 'a' }) }, [], temp()), /이름/);
});

test('표지, 추천 이유, 장소, 단계에 쓴 사진을 모두 찾는다', () => {
  const issue = { cover: { photo: 'a' }, why: { photo: 'b' }, places: [{ name: '가나 미술관', photo: 'c' }, { name: '다라' }], steps: [{ title: '시간을\n적어요', photo: 'd' }] };
  assert.deepStrictEqual(used(issue), [{ name: 'a', where: 'cover', at: '표지' }, { name: 'b', where: 'why', at: '추천 이유' }, { name: 'c', where: 'place', at: '가나 미술관' }, { name: 'd', where: 'step', at: '시간을 적어요' }]);
  assert.deepStrictEqual(used({ cover: {} }), []);
});
