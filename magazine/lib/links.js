// 프로필에 거는 링크 모음 페이지. 캡션에서는 못 누르는 예약 주소와 못 복사하는 프롬프트를 모은다.
// 사실 확인을 마친 글만 이름으로 받고, 올리는 시각이 지나면 페이지가 스스로 보여 준다.
const fs = require('node:fs');
const path = require('node:path');
const clock = require('./clock');
const { icon, clock: dial } = require('./icons');
const { CATEGORIES, HOLIDAYS } = require('./plan');
const { THEME, INK, esc, glue } = require('./cards');

const POST_AT = '17:40:00+09:00';
const UNFOLDED = 3; // 펼쳐 두는 새 글 수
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
  return `<li data-when="${esc(JSON.stringify(when(p)))}"${data}><span class="tile">${icon(p.icon)}</span><div>
<h3>${esc(p.name)}</h3><p>${parts(p.what)}</p>
<p class="time">${parts(p.hours)}</p><p>${parts(p.price)}</p><p>${parts(p.where)}</p>${p.caution ? `<p class="care">${esc(glue(flat(p.caution)))}</p>` : ''}
<a href="${esc(p.booking.url)}" target="_blank" rel="noopener${paid ? ' sponsored' : ''}" aria-label="${esc(p.name)} ${label}">${label}</a></div></li>`;
}

function post(issue, at, today) {
  const t = THEME[issue.category];
  const places = (issue.places || []).filter((p) => !p.until || p.until >= today);
  const prompt = (issue.steps || []).map((s) => s.prompt).filter(Boolean).join('\n\n');
  const due = `${issue.date}T${POST_AT}`;
  const paid = issue.sponsor ? `<em>광고 · ${esc(issue.sponsor.name)}</em>` : '';
  return `<details id="${esc(issue.id)}" class="post" style="--c:${t.ground};--on:${t.on}" data-at="${due}"${at < UNFOLDED ? ' open' : ''}${issue.date >= today ? ' hidden' : ''}>
<summary><small>${dayText(issue.date)} · ${CATEGORIES[issue.category].label}${paid}</small><b>${esc(flat(issue.cover.title))}</b></summary>
${places.length ? `<ol class="stops">${places.map((p) => stop(p, paid)).join('')}</ol>` : ''}${prompt ? `<div class="ask"><p>${esc(flat(issue.cover.sub))}</p><pre id="p-${esc(issue.id)}">${esc(prompt)}</pre><button type="button" data-copy="p-${esc(issue.id)}">프롬프트 복사</button></div>` : ''}
</details>`;
}

function links(all, ids, today) {
  const live = all
    .filter((i) => ids.includes(i.id) && !(i.expires && i.expires < today))
    .filter((i) => (i.places || []).some((p) => !p.until || p.until >= today) || (i.steps || []).some((s) => s.prompt))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const off = Object.fromEntries(Object.entries(HOLIDAYS).filter(([d]) => d >= today));
  const css = fs.readFileSync(path.join(ASSETS, 'links.css'), 'utf8');
  const js = fs.readFileSync(path.join(ASSETS, 'links.js'), 'utf8');
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>일곱시반 링크 모음</title>
<meta name="claude:search" content="퇴근 후 매거진 '일곱시반'의 링크 모음. 인스타그램에 올린 전시, 공연, 체험, 공간 글의 예약 페이지를 열고 AI 프롬프트를 복사한다. 날짜를 누르면 그날 저녁 7시에 나와도 갈 수 있는 곳만 남는다. 지하철 노선처럼 생긴 프로필 링크 페이지.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/wanted-sans@1.0.3/fonts/webfonts/variable/split/WantedSansVariable.css">
<style>
${css}</style>
</head>
<body>
<header class="top"><div class="rail">
<span class="dial">${dial({ ring: '#fff', face: '#fff', hand: INK })}</span>
<p class="name">일곱시반</p>
<h1>저녁 7시에 나와도 되는 곳</h1>
<p class="sub">인스타그램에 올린 글의 예약 페이지와 프롬프트를 모았어요. 날짜를 누르면 그날 저녁에 갈 수 있는 곳만 남아요.</p>
<div id="days" role="group" aria-label="갈 날짜 고르기"></div>
</div></header>
<main>
<p id="holiday" hidden></p>
${live.map((i, at) => post(i, at, today)).join('\n')}
<p id="none"${live.length ? ' hidden' : ''}>첫 글이 올라오면 여기에 모아 둘게요.</p>
</main>
<footer>저녁 7시에 나와 30분 이동하는 것으로 계산했어요. 공휴일에는 쉬거나 일찍 닫는 곳이 많으니 가기 전에 공식 페이지를 한 번 더 봐 주세요.</footer>
<script>
const HOLIDAYS = ${JSON.stringify(off)};
${js}</script>
</body>
</html>
`;
}

module.exports = { links, when };
