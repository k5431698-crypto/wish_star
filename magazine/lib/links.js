// 프로필에 거는 링크 모음 페이지. 캡션에서는 못 누르는 예약 주소와 못 복사하는 프롬프트를 모은다.
// 사실 확인을 마친 글만 이름으로 받고, 올리는 시각이 지나면 페이지가 스스로 보여 준다.
const fs = require('node:fs');
const path = require('node:path');
const clock = require('./clock');
const { CATEGORIES, HOLIDAYS } = require('./plan');
const { colours, esc, glue } = require('./cards');
const { credits, licence } = require('./photos');
const { MARK } = require('./mark');

const POST_AT = '17:40:00+09:00';
const UNFOLDED = 3; // 펼쳐 두는 새 글 수
// 협찬·광고 문의를 받는 설문지 주소. 비워 두면 단추가 안 보인다. 회사 확인을 받은 뒤에 사용자가 정한다
const INQUIRY = '';
const LOGO = MARK.replace('width="1080" height="1080"', 'class="mark" width="88" height="88" aria-hidden="true"').replace(' style="display:block"', '');
const ASSETS = path.join(__dirname, '..', 'assets');
const flat = (s) => String(s || '').replace(/\n/g, ' ');
// 시간과 가격은 쉼표에서만 줄이 바뀌게 묶는다
const parts = (s) => esc(glue(s)).split(/(?<=,) /).map((x) => `<span>${x}</span>`).join(' ');
const dayText = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${clock.weekday(d)}요일`;

// 요일마다 그날 저녁을 한 문장으로. 7시에 나와서 못 가는 요일은 뺀다
function when(place) {
  const out = {};
  for (const e of place.evenings) {
    const j = clock.judge(e);
    if (!j.ok) continue;
    const end = clock.say(clock.toClock(j.end));
    const enter = e.lastEntry ? `${clock.say(e.lastEntry)}까지 들어가면 돼요. ${end}에 닫아요.` : `${end}까지 열어요.`;
    for (const d of e.days) out[d] ??= e.type === 'show' ? `${clock.say(e.start)}에 시작해서 ${end}에 끝나요.` : enter;
  }
  return out;
}

function stop(p, paid) {
  const shut = (p.closed || []).flatMap((d) => (d === '공휴일' ? Object.keys(HOLIDAYS) : d));
  const dates = { from: p.from, until: p.until, closed: shut.join(' ') };
  const data = Object.entries(dates).filter(([, v]) => v).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  const label = p.booking.need === 'none' ? '안내 페이지 보기' : '예약 페이지 보기';
  return `<li data-when="${esc(JSON.stringify(when(p)))}"${data}>
<h3>${esc(p.name)}</h3><p>${parts(p.what)}</p>
<p class="time">${parts(p.hours)}</p><p>${parts(p.price)}</p><p>${parts(p.where)}</p>${p.caution ? `<p class="care">${esc(glue(flat(p.caution)))}</p>` : ''}
<a href="${esc(p.booking.url)}" target="_blank" rel="noopener${paid ? ' sponsored' : ''}" aria-label="${esc(p.name)} ${label}">${label}</a></li>`;
}

function post(issue, at, today, { list, thumbs }) {
  const t = colours(issue, list);
  const places = (issue.places || []).filter((p) => !p.until || p.until >= today);
  const prompt = (issue.steps || []).map((s) => s.prompt).filter(Boolean).join('\n\n');
  const due = `${issue.date}T${POST_AT}`;
  const paid = issue.sponsor ? `<em>광고 · ${esc(issue.sponsor.name)}</em>` : '';
  return `<details id="${esc(issue.id)}" class="post${issue.sponsor ? ' paid' : ''}" style="--light:${esc(t.light)}" data-at="${due}"${at < UNFOLDED ? ' open' : ''}${issue.date >= today ? ' hidden' : ''}>
<summary>${thumbs[issue.id] ? `<img src="${esc(thumbs[issue.id])}" alt="" width="72" height="90">` : ''}<small>${dayText(issue.date)}, ${CATEGORIES[issue.category].label}${paid}</small><b>${esc(flat(issue.cover.title))}</b></summary>
${places.length ? `<ol class="stops">${places.map((p) => stop(p, paid)).join('')}</ol>` : ''}${prompt ? `<div class="ask"><p>${esc(flat(issue.cover.sub))}</p><pre id="p-${esc(issue.id)}">${esc(prompt)}</pre><button type="button" data-copy="p-${esc(issue.id)}">프롬프트 복사</button></div>` : ''}
</details>`;
}

// 사진을 쓴 조건에 맞게 원본 주소와 이용 조건을 밝힌다
function sources(live, list) {
  const seen = new Map(live.flatMap((i) => credits(i, list)).map((c) => [c.name, c]));
  if (!seen.size) return '';
  const row = (c) => `<li>${c.source ? `<a href="${esc(c.source)}" target="_blank" rel="noopener">${esc(c.text)}</a>` : esc(c.text)}${licence(c.licence).link ? ` <a href="${esc(licence(c.licence).link)}" target="_blank" rel="noopener">이용 조건</a>` : ''}</li>`;
  return `<details class="credits"><summary>사진 출처</summary><ul>${[...seen.values()].map(row).join('')}</ul><p>카드에 맞게 자르고 크기를 줄였어요.</p></details>`;
}

// list는 사진첩, thumbs는 글마다 작은 표지 그림
function links(all, ids, today, { list = {}, thumbs = {}, inquiry = INQUIRY } = {}) {
  const askUs = /^https:\/\//.test(inquiry) ? `<a class="ask-us" href="${esc(inquiry)}" target="_blank" rel="noopener">협찬·광고 문의</a>` : '';
  const live = all
    .filter((i) => ids.includes(i.id) && !(i.expires && i.expires < today))
    .filter((i) => (i.places || []).some((p) => !p.until || p.until >= today) || (i.steps || []).some((s) => s.prompt))
    .sort((a, b) => !!b.sponsor - !!a.sponsor || (a.date < b.date ? 1 : -1)); // 광고 글을 맨 위에, 그다음은 새 글부터
  const off = Object.fromEntries(Object.entries(HOLIDAYS).filter(([d]) => d >= today));
  const css = fs.readFileSync(path.join(ASSETS, 'links.css'), 'utf8');
  const js = fs.readFileSync(path.join(ASSETS, 'links.js'), 'utf8');
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>일곱시반 링크 모음</title>
<meta name="claude:search" content="저녁 매거진 '일곱시반'의 링크 모음. 인스타그램에 올린 전시, 공연, 체험, 공간 글의 예약 페이지를 열고 붙여 넣을 질문을 복사한다. 날짜를 누르면 그날 저녁 7시에 나와도 갈 수 있는 곳만 남는다. 표지 사진이 붙은 프로필 링크 페이지.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/wanted-sans@1.0.3/fonts/webfonts/variable/split/WantedSansVariable.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gothic+A1:wght@900&amp;family=Nanum+Myeongjo:wght@700;800&amp;display=swap">
<style>
${css}</style>
</head>
<body>
<header class="top">
${LOGO}
<h1>일곱시반</h1>
<p>퇴근 이후의 시간을 큐레이션합니다</p>
<p class="how">날짜를 누르면 그날 저녁 7시에 출발해도 갈 수 있는 곳이 남아요.</p>
${askUs}
<div id="days" role="group" aria-label="갈 날짜 고르기"></div>
</header>
<main>
<p id="holiday" hidden></p>
${live.map((i, at) => post(i, at, today, { list, thumbs })).join('\n')}
<p id="none"${live.length ? ' hidden' : ''}>첫 글이 올라오면 여기에 모아 둘게요.</p>
</main>
<footer><p>저녁 7시에 출발해 30분 이동하는 것으로 계산했어요. 공휴일에는 쉬거나 일찍 닫는 곳이 많으니 가기 전에 공식 페이지를 한 번 더 봐 주세요.</p>${sources(all.filter((i) => ids.includes(i.id)), list)}</footer>
<script>
const HOLIDAYS = ${JSON.stringify(off)};
${js}</script>
</body>
</html>
`;
}

module.exports = { links, when };
