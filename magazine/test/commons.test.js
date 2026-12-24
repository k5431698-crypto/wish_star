const test = require('node:test');
const assert = require('node:assert');
const { filePage, categoryPage, bestLicence } = require('../lib/commons');

// 위키미디어 공용 파일 페이지에서 필요한 칸만 옮긴 것
const page = (patch = {}) => {
  const v = { licences: ['CC BY-SA 4.0'], author: '<a href="/wiki/User:Gana"><bdi>가나</bdi></a>', date: 'Taken on&#160;<time datetime="2017-11-14">14 November 2017</time>', desc: '한국어: 밤의 박물관', size: '5,472 × 3,648', ...patch };
  return `<h1 id="firstHeading"><span>File:<span>박물관 야경.jpg</span></span></h1>
  <div class="fullImageLink" id="file"><a href="https://upload.wikimedia.org/wikipedia/commons/9/9c/%EB%B0%95.jpg?utm_source=x&amp;y=1"><img src="https://thumb.wikimedia.org/x.jpg"></a></div>
  <span class="fileInfo">(${v.size} pixels, file size: 1.3 MB)</span>
  <table><tr><td id="fileinfotpl&#95;desc" class="f">Description</td><td class="description">${v.desc}</td></tr>
  <tr><td id="fileinfotpl&#95;date">Date</td><td lang="en">${v.date}</td></tr>
  <tr><td id="fileinfotpl&#95;aut">Author</td><td>${v.author}</td></tr></table>
  ${v.licences.map((l) => `<span class="licensetpl&#95;short" style="display:none;">${l} </span>`).join('')}`;
};

test('파일 페이지에서 라이선스, 찍은 사람, 찍은 해, 원본 주소와 크기를 읽는다', () => {
  assert.deepStrictEqual(filePage(page()), {
    licence: 'CC BY-SA 4.0', by: '가나', taken: '2017', about: '한국어: 밤의 박물관', width: 5472, height: 3648,
    original: 'https://upload.wikimedia.org/wikipedia/commons/9/9c/%EB%B0%95.jpg',
  });
});

test('라이선스가 여러 개면 쓰기 가장 자유로운 것을 고른다', () => {
  assert.strictEqual(bestLicence(['CC BY-SA 3.0', 'CC BY 4.0', 'GFDL']), 'CC BY 4.0');
  assert.strictEqual(bestLicence(['CC BY 4.0', 'CC0']), 'CC0');
  assert.strictEqual(bestLicence(['KOGL Type 1']), '공공누리 1유형');
  assert.strictEqual(bestLicence(['CC BY-SA 2.0 kr']), 'CC BY-SA 2.0 kr');
});

test('쓸 수 있는 라이선스가 없으면 비워 둔다', () => {
  for (const l of [[], ['KOGL Type 4'], ['CC BY-NC 2.0'], ['GFDL']]) assert.strictEqual(bestLicence(l), null, l.join());
  assert.strictEqual(filePage(page({ licences: ['KOGL Type 4'] })).licence, null);
});

test('찍은 사람 칸에 긴 소개가 붙어 있으면 이름만 가져온다', () => {
  const creator = '<table class="creator"><tr><th><bdi><a href="/wiki/X">LERK</a></bdi></th></tr><tr><td>Description</td><td>Japanese amateur photographer</td></tr></table>';
  assert.strictEqual(filePage(page({ author: creator })).by, 'LERK');
  assert.strictEqual(filePage(page({ author: '<a href="https://example.org">문화재청</a>' })).by, '문화재청');
});

test('분류 페이지에서 사진 이름과 크기, 아래 분류를 읽는다', () => {
  const html = `<div class="CategoryTreeItem"><span></span><a href="/wiki/Category:B" title="Category:Night in B">Night in B</a></div>
  <ul class="gallery"><li class="gallerybox" style="width: 215px"><div class="thumb"><a href="/wiki/File:%EB%B0%95_%EC%95%BC%EA%B2%BD.jpg" class="mw-file-description"><img data-file-width="4000" data-file-height="2354"></a></div></li>
  <li class="gallerybox"><a href="/wiki/File:Small.jpg"><img data-file-width="640" data-file-height="480"></a></li>
  <li class="gallerybox"><a href="/wiki/File:Map.svg"><img data-file-width="4000" data-file-height="4000"></a></li></ul>`;
  assert.deepStrictEqual(categoryPage(html), { files: [{ name: '박_야경.jpg', width: 4000, height: 2354 }], subs: ['Night in B'] });
});
