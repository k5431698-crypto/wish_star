const test = require('node:test');
const assert = require('node:assert');
const { links, when } = require('../lib/links');
const { issue, place } = require('./helpers');

const guide = (patch = {}) => issue({
  id: '901-guide', kind: 'guide', category: 'ai', date: '2027-01-01', expires: null, places: undefined,
  cover: { title: '저녁을 짜 주는\n프롬프트', sub: '그대로 붙여요' },
  steps: [
    { title: '상황을 적어요', icon: 'pencil', body: ['가'], prompt: '나는 [시청역]에서 퇴근해.' },
    { title: '세 가지로 받아요', icon: 'plan', body: ['나'], prompt: '돈 < 시간 순서로 "세 가지" 짜 줘.' },
  ],
  wrap: { title: '끝', body: ['다'] },
  ...patch,
});

test('이름을 준 글만 싣는다', () => {
  const html = links([issue(), guide()], ['900-sample'], '2027-01-04');
  assert.ok(html.includes('가나 미술관'));
  assert.ok(!html.includes('상황을 적어요') && !html.includes('901-guide'));
});

test('유효 기간이 지난 글과 끝난 장소는 뺀다', () => {
  const late = place({ name: '끝난 전시', until: '2027-01-03' });
  const html = links([issue({ places: [place(), late] }), issue({ id: '902-old', expires: '2027-01-02', cover: { title: '지난 글', sub: '' } })], ['900-sample', '902-old'], '2027-01-04');
  assert.ok(html.includes('가나 미술관'));
  assert.ok(!html.includes('끝난 전시'));
  assert.ok(!html.includes('지난 글'));
});

test('아직 올리지 않은 글은 올리는 날 저녁 5시 40분까지 숨긴다', () => {
  const html = links([issue({ id: '903-today', date: '2027-01-04' }), issue()], ['903-today', '900-sample'], '2027-01-04');
  assert.match(html, /<details id="903-today"[^>]*data-at="2027-01-04T17:40:00\+09:00"[^>]* hidden/);
  assert.doesNotMatch(html.match(/<details id="900-sample"[^>]*>/)[0], /hidden/);
});

test('새 글이 위에 오고 가장 새 글 세 편만 펼쳐 둔다', () => {
  const all = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map((date, i) => issue({ id: `91${i}-x`, date }));
  const html = links(all, all.map((i) => i.id), '2027-01-04');
  const tags = [...html.matchAll(/<details id="(91\d)-x"[^>]*>/g)];
  assert.deepStrictEqual(tags.map((m) => m[1]), ['913', '912', '911', '910']);
  assert.deepStrictEqual(tags.map((m) => / open/.test(m[0])), [true, true, true, false]);
});

test('요일마다 7시에 나와서 갈 수 있는 시간만 적는다', () => {
  const p = place({
    evenings: [
      { days: ['수', '토'], type: 'open', lastEntry: '20:30', close: '21:00' },
      { days: ['월', '화'], type: 'open', lastEntry: '17:00', close: '18:00' },
      { days: ['금'], type: 'show', start: '20:00', minutes: 110 },
      { days: ['일'], type: 'open', lastEntry: null, close: '22:00' },
    ],
  });
  assert.deepStrictEqual(when(p), {
    수: '8시 30분까지 들어가면 돼요. 9시에 닫아요.',
    토: '8시 30분까지 들어가면 돼요. 9시에 닫아요.',
    금: '8시에 시작해서 9시 50분에 끝나요.',
    일: '10시까지 열어요.',
  });
});

test('시작일, 종료일, 쉬는 날을 함께 넣어서 고른 날짜에 맞게 거른다', () => {
  const html = links([issue({ places: [place({ from: '2027-01-14', until: '2027-04-04', closed: ['2027-02-07'] })] })], ['900-sample'], '2027-01-04');
  assert.match(html, /data-from="2027-01-14"/);
  assert.match(html, /data-until="2027-04-04"/);
  assert.match(html, /data-closed="2027-02-07"/);
});

test('공휴일에 쉬는 곳은 날짜를 일일이 적지 않고 공휴일이라고만 적는다', () => {
  const html = links([issue({ places: [place({ closed: ['공휴일', '2027-01-20'] })] })], ['900-sample'], '2027-01-04');
  const shut = html.match(/data-closed="([^"]*)"/)[1].split(' ');
  assert.ok(shut.includes('2027-01-20') && shut.includes('2027-05-05') && shut.includes('2027-02-09'));
  assert.ok(!shut.includes('공휴일'));
});

test('활용법 글은 프롬프트를 차례대로 이어서 한 번에 복사하게 한다', () => {
  const html = links([guide()], ['901-guide'], '2027-01-04');
  assert.match(html, /<pre id="p-901-guide">나는 \[시청역\]에서 퇴근해\.\n\n돈 &lt; 시간 순서로 &quot;세 가지&quot; 짜 줘\.<\/pre>/);
  assert.match(html, /data-copy="p-901-guide"/);
});

test('광고 글은 제목 옆에 광고라고 적고 링크에도 표시한다', () => {
  const html = links([issue({ sponsor: { name: '가나 공방' } })], ['900-sample'], '2027-01-04');
  assert.match(html, /<summary>.*광고 · 가나 공방.*<\/summary>/s);
  assert.match(html, /<a [^>]*rel="noopener sponsored"/);
});

test('예약이 필요 없는 곳은 안내 페이지로, 필요한 곳은 예약 페이지로 부른다', () => {
  const html = links([issue({ places: [place(), place({ name: '다라 극장', booking: { need: 'required', how: '예매해요', url: 'https://example.org/book' } })] })], ['900-sample'], '2027-01-04');
  assert.match(html, /href="https:\/\/example\.org\/visit"[^>]*>[^<]*안내 페이지/);
  assert.match(html, /href="https:\/\/example\.org\/book"[^>]*>[^<]*예약 페이지/);
});

test('글에 섞인 기호가 페이지를 깨뜨리지 않는다', () => {
  const html = links([issue({ places: [place({ name: '<b>가</b> & "나"' })] })], ['900-sample'], '2027-01-04');
  assert.ok(html.includes('&lt;b&gt;가&lt;/b&gt; &amp; &quot;나&quot;'));
  assert.ok(!html.includes('<b>가</b>'));
});

test('실을 글이 없으면 비어 있다고 알린다', () => {
  const html = links([issue()], [], '2027-01-04');
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.match(html, /<p id="none">/);
  assert.ok(!html.includes('<details'));
});

test('앞으로 올 공휴일 이름을 넣어 그날을 고르면 미리 알린다', () => {
  const html = links([issue()], ['900-sample'], '2027-01-04');
  assert.match(html, /<p id="holiday" hidden>/);
  assert.match(html, /"2027-02-08":"설 연휴"/);
  assert.ok(!html.includes('2027-01-01'), '지난 공휴일은 뺀다');
});

const shots = {
  night: { file: 'night.jpg', by: '문화재청', licence: '공공누리 1유형', source: 'https://example.org/a', shows: '밤의 온실', kind: 'place', taken: '2013', light: '#B6DDFD', dark: '#0D1517' },
  other: { file: 'other.jpg', by: '다라', licence: 'CC BY 4.0', source: 'https://example.org/other', shows: '다른 곳', kind: 'place', light: '#FFFFFF', dark: '#000000' },
};
const pictured = () => issue({ cover: { title: '천 원짜리\n밤 산책', sub: '나', photo: 'night' } });

test('글마다 인스타그램에서 본 표지와 그 색을 붙인다', () => {
  const html = links([pictured()], ['900-sample'], '2027-01-04', { list: shots, thumbs: { '900-sample': 'data:image/jpeg;base64,THUMB' } });
  assert.match(html, /<summary><img src="data:image\/jpeg;base64,THUMB" alt=""/);
  assert.match(html, /--light:#FF8FBF"/);
  assert.match(links([issue({ ink: '하늘' })], ['900-sample'], '2027-01-04', { list: shots }), /--light:#7CC8FF"/);
  assert.doesNotMatch(links([pictured()], ['900-sample'], '2027-01-04'), /<summary><img/); // 조각이 없어도 열린다
  assert.doesNotMatch(html, /<summary>(?:(?!<\/summary>).)*<svg/s); // 글 줄에는 그림 칸을 세우지 않는다. 글로 충분하다
});

test('실은 글에 쓴 사진만 출처와 이용 조건을 링크로 밝힌다', () => {
  const html = links([pictured(), issue({ id: '901-b', cover: { title: '가', sub: '나', photo: 'other' } })], ['900-sample'], '2027-01-04', { list: shots });
  assert.match(html, /<a href="https:\/\/example\.org\/a"[^>]*>사진 밤의 온실, 문화재청\(2013\), 공공누리 1유형<\/a>/);
  assert.match(html, /<a href="https:\/\/www\.kogl\.or\.kr\/info\/license\.do"[^>]*>이용 조건<\/a>/);
  assert.doesNotMatch(html, /example\.org\/other/);
});

test('광고 글은 날짜가 지난 뒤에도 맨 위에 색을 칠해 둔다', () => {
  const ad = issue({ id: '920-ad', date: '2026-12-28', sponsor: { name: '가게 이름' } });
  const newer = issue({ id: '921-new', date: '2026-12-31' });
  const html = links([newer, ad], ['920-ad', '921-new'], '2027-01-04');
  const tags = [...html.matchAll(/<details id="(92\d)-[a-z]+" class="([^"]*)"/g)];
  assert.deepStrictEqual(tags.map((m) => [m[1], m[2]]), [['920', 'post paid'], ['921', 'post']]);
  assert.match(html, /\.post\.paid\{/);
});

test('맨 위에는 로고와 소개가 있고, 협찬 문의 단추는 주소를 정했을 때만 나온다', () => {
  const page = (inquiry) => links([issue()], ['900-sample'], '2027-01-04', { inquiry });
  const off = page();
  assert.match(off, /<svg[^>]*class="mark"/);
  assert.match(off, /퇴근 이후의 시간을 큐레이션합니다/);
  assert.doesNotMatch(off, /협찬·광고 문의/);
  assert.match(page('https://forms.gle/abc'), /<a class="ask-us" href="https:\/\/forms\.gle\/abc"[^>]*>협찬·광고 문의<\/a>/);
  assert.doesNotMatch(page('javascript:alert(1)'), /협찬·광고 문의/);
});

test('소개 글처럼 목록에 안 나오는 글도 사진 출처는 링크 모음에서 밝힌다', () => {
  const intro = issue({ kind: 'guide', category: 'intro', places: undefined, cover: { title: '가', sub: '나', photo: 'night' }, steps: [{ title: '다', body: ['라'] }], wrap: { title: '끝', body: ['가'] } });
  assert.match(links([intro], ['900-sample'], '2027-01-04', { list: shots }), /class="credits".*문화재청/s);
});
