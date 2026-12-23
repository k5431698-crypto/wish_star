// 카드 그림의 모양. issue.json의 내용을 1080×1350 카드 여러 장의 HTML로 바꾼다.
// 노선 하나가 모든 카드를 지나간다. 표지의 시계(7시 30분)가 출발역이고, 소개하는 곳이 정거장이다.
const clock = require('./clock');
const { icon } = require('./icons');
const { CATEGORIES } = require('./plan');
const { NEED, shortUrl, lastChecked } = require('./caption');

const W = 1080;
const H = 1350;
const STORY_H = 1920;
const LINE_Y = 1218; // 선의 높이. 모든 카드가 같아야 옆으로 넘길 때 이어진다
const LINE_W = 22;

const INK = '#14151A';
// ground 바탕, on 바탕 위 글자와 선, tile 그림 타일, fig 타일 속 그림
const THEME = {
  exhibit: { ground: '#1F3FE0', on: '#FFFFFF', tile: '#FFFFFF', fig: '#1F3FE0' },
  hobby: { ground: '#FF6A3D', on: INK, tile: INK, fig: '#FF6A3D' },
  space: { ground: '#8A1C5B', on: '#FFFFFF', tile: '#FFFFFF', fig: '#8A1C5B' },
  ai: { ground: '#FFC21A', on: INK, tile: INK, fig: '#FFC21A' },
  intro: { ground: INK, on: '#FFFFFF', tile: '#FFFFFF', fig: INK },
};

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 붙여 읽는 말은 줄 끝에서 갈라지지 않게 묶는다 (볼 수 있어요, 8시 30분, 한 번에)
const glue = (s) => String(s ?? '')
  .replace(/ 수 (?=있|없)/g, '\u00a0수\u00a0')
  .replace(/(\d시|\d월|\d번) (?=\d|출구)/g, '$1\u00a0')
  .replace(/(^|[\s\u00a0])(한|두|세|네|첫|몇|약|안|못|더|이|그) (?=\S)/g, '$1$2\u00a0')
  .replace(/([는은을]) (?=곳|날|것|길|때)/g, '$1\u00a0')
  .replace(/(\d[시분]) (?=전에|이후|안쪽)/g, '$1\u00a0');
const lines = (s) => esc(glue(s)).replace(/\n/g, '<br>');
const sentences = (s) => esc(glue(s)).split(/\n|(?<=[.?!])\s+/).map((x) => `<span>${x}</span>`).join(''); // 문장마다 줄을 바꾼다
const tile = (name, size) => `<span class="tile"${size ? ` style="width:${size}px;height:${size}px"` : ''}>${icon(name)}</span>`;
const adTag = (issue) => (issue.sponsor ? `<b class="ad">광고<i>${esc(issue.sponsor.name)}</i></b>` : '');
const NAME = '<b class="name">일곱시반</b>';
const mark = (issue) => adTag(issue) || NAME; // 안쪽 카드의 이름 자리. 광고면 광고 표시가 대신 들어간다
const svg = (h, inner) => `<svg class="under" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" fill="none">${inner}</svg>`;

const whyLabel = (issue) => issue.why.label || '추천 이유';

// grow: 내용이 적은 카드에서 글자를 키워 볼 최대 배율. 넘치면 그림을 찍을 때 다시 줄인다
function shell(issue, kind, inner, { h = H, grow = 1 } = {}) {
  const t = THEME[issue.category];
  return `<section class="card ${kind}" data-grow="${grow}" style="--ground:${t.ground};--on:${t.on};--tile:${t.tile};--fig:${t.fig};height:${h}px">${inner}</section>`;
}

// 표지와 스토리: 오른쪽에 시계에서 내려오는 세로 노선
function coverArt(issue, { h, top, lineY }) {
  const t = THEME[issue.category];
  const icons = (issue.cover.icons || (issue.places || issue.steps || []).map((x) => x.icon)).filter(Boolean).slice(0, 5);
  const n = icons.length;
  const x = 906;
  const r = 102;
  const cy = top + r;
  const size = [0, 300, 214, 184, 158, 128][n];
  const first = n === 1 ? lineY - 130 - size : cy + r + 64;
  const step = n > 1 ? (lineY - 104 - size - first) / (n - 1) : 0;
  const quarter = [0, 90, 270].map((a) => `<path d="M${x} ${cy - 70}v15" stroke="${INK}" stroke-width="9" transform="rotate(${a} ${x} ${cy})"/>`).join('');
  const art = `<path d="M${x} ${cy}V${lineY - 90}Q${x} ${lineY} ${x + 90} ${lineY}H${W + 20}" stroke="${t.on}" stroke-width="${LINE_W}"/>
    <circle cx="${x}" cy="${cy}" r="${r - LINE_W / 2}" fill="#fff" stroke="${t.on}" stroke-width="${LINE_W}"/>${quarter}
    <path d="M${x} ${cy}v60M${x} ${cy}l-32 32" stroke="${INK}" stroke-width="19" stroke-linecap="round"/>`;
  const right = n === 1 ? W - 72 : x + size / 2;
  return svg(h, art) + icons.map((name, i) => `<div class="stop" style="left:${right - size}px;top:${Math.round(first + i * step)}px">${tile(name, size)}</div>`).join('');
}

function coverText(issue) {
  return `<p class="brand"><b>일곱시반</b>${esc(CATEGORIES[issue.category].label)}</p>${adTag(issue)}
    <h1 class="fit" data-min="96" data-lines="${issue.cover.title.split('\n').length}">${lines(issue.cover.title)}</h1>`;
}

function cover(issue) {
  return shell(issue, 'full cover', `${coverArt(issue, { h: H, top: 72, lineY: LINE_Y })}<div class="text">${coverText(issue)}<p class="sub">${lines(issue.cover.sub)}</p></div>`);
}

// 스토리는 위아래 250px을 비우고, 왼쪽 아래에 링크 스티커 자리를 남긴다
function story(issue) {
  return shell(issue, 'full cover tall', `${coverArt(issue, { h: STORY_H, top: 262, lineY: 1640 })}<div class="text">${coverText(issue)}<p class="sub">${lines(issue.cover.sub)}</p></div>`, { h: STORY_H });
}

// 아래 띠: 지금 어디쯤인지 보여 주는 노선도
function strip(issue, at) {
  const t = THEME[issue.category];
  const names = [whyLabel(issue), ...(issue.places || []).map((p) => p.short), ...(issue.steps || []).map((s) => s.short || s.title)];
  if (issue.table) names.push(issue.table.short || issue.table.title);
  names.push(issue.kind === 'guide' ? '정리' : '예약');
  const x0 = 132;
  const gap = (W - 2 * x0) / (names.length - 1);
  const last = at === names.length - 1;
  const y = 68;
  const stops = names.map((_, i) => {
    const cx = x0 + i * gap;
    return i === at
      ? `<circle cx="${cx}" cy="${y}" r="27" fill="${t.on}"/><circle cx="${cx}" cy="${y}" r="12" fill="${t.ground}"/>`
      : `<circle cx="${cx}" cy="${y}" r="15" fill="${t.ground}" stroke="${t.on}" stroke-width="8"/>`;
  });
  return `<footer class="strip"><svg width="${W}" height="${H - LINE_Y + y}" viewBox="0 0 ${W} ${H - LINE_Y + y}" fill="none"><path d="M-20 ${y}H${last ? x0 + at * gap : W + 20}" stroke="${t.on}" stroke-width="${LINE_W}"/>${stops.join('')}</svg>
    ${names.map((name, i) => `<span class="${i === at ? 'here' : ''}" style="left:${x0 + i * gap}px;width:${Math.min(gap - 8, 220)}px">${esc(name)}</span>`).join('')}</footer>`;
}

function weekGrid(places) {
  const kinds = new Set(places.flatMap((p) => p.evenings.filter((e) => clock.judge(e).ok).map((e) => e.type)));
  const note = { open: '문 닫는 시각', show: '시작 시각' };
  const row = (p) => {
    const w = {};
    for (const e of p.evenings) if (clock.judge(e).ok) for (const d of e.days) w[d] = clock.toClock(clock.toMin(e.type === 'show' ? e.start : e.close));
    return `<tr><th>${esc(p.short)}</th>${clock.DAYS.map((d) => (w[d] ? `<td class="yes">${w[d]}</td>` : '<td class="no"></td>')).join('')}</tr>`;
  };
  return `<table class="week"><thead><tr><th></th>${clock.DAYS.map((d) => `<th>${d}</th>`).join('')}</tr></thead><tbody>${places.map(row).join('')}</tbody></table>
    <p class="note">색칠한 칸이 7시에 나와도 되는 요일이에요. 숫자는 ${[...kinds].map((k) => note[k]).join(' 또는 ')}입니다.</p>`;
}

function why(issue) {
  return shell(issue, 'why', `<div class="body"><div><p class="label">${esc(whyLabel(issue))}${mark(issue)}</p>
      <h2 class="fit" data-min="60" data-lines="3">${lines(issue.why.title)}</h2>
      ${issue.why.body.map((b) => `<p class="lead">${sentences(b)}</p>`).join('')}</div>
      ${issue.places ? `<div>${weekGrid(issue.places)}</div>` : ''}</div>${strip(issue, 0)}`, { grow: issue.places ? 1.25 : 1.5 });
}

// 저녁 시간 막대: 19시부터, 이동 30분과 머물 수 있는 시간을 한 줄에 그린다
function evening(place) {
  const e = clock.best(place);
  const j = clock.judge(e);
  const end = Math.max(23 * 60, Math.ceil(j.end / 60) * 60);
  const x = (min) => ((min - clock.LEAVE) / (end - clock.LEAVE)) * 100;
  const parts = clock.segments(e).map((s) => {
    const wide = x(s.to) - x(s.from);
    const label = { move: '이동', slack: '여유', show: clock.span(j.stay) }[s.kind];
    return `<span class="${s.kind}" style="left:${x(s.from)}%;width:${wide}%">${label && wide > 8 ? label : ''}</span>`;
  });
  // 막대 오른쪽에 자리가 있으면 끝나는 시각을 바로 적는다
  if (x(j.end) < 74) parts.push(`<span class="end" style="left:${x(j.end)}%">${clock.toClock(j.end)}에 ${e.type === 'show' ? '끝나요' : '닫아요'}</span>`);
  const hours = [];
  for (let m = clock.LEAVE; m <= end; m += 60) hours.push(`<i style="left:${x(m)}%">${m > 24 * 60 ? m / 60 - 24 : m / 60}시</i>`);
  const gate = e.type === 'open' && e.lastEntry ? `<em style="left:${x(clock.toMin(e.lastEntry))}%"><b>입장 마감 ${e.lastEntry}</b></em>` : '';
  const say = e.type === 'show' ? `${clock.say(e.start)} 시작` : `${clock.span(j.stay)} 머물 수 있어요`;
  return `<div class="evening${gate ? ' gated' : ''}"><p><b>${clock.dayText(e.days)}</b> 7시에 출발하면 <b>${say}</b></p><div class="bar">${parts.join('')}${gate}</div><div class="axis">${hours.join('')}</div></div>`;
}

const checkedOn = (place) => place.sources.map((s) => s.checked).sort()[0].replaceAll('-', '.');

function placeCard(issue, p, at) {
  const facts = [['가격', p.price], ['시간', p.hours], ['위치', p.where], ...(p.caution ? [['주의', p.caution]] : [])];
  return shell(issue, 'place', `<header class="band"><div><h2 class="fit" data-min="54" data-lines="2">${lines(p.name)}</h2><p>${lines(p.what)}</p></div>${tile(p.icon, 176)}</header>
    <div class="body"><p class="reason">${sentences(p.reason)}</p>${evening(p)}
      <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${sentences(v)}</dd></div>`).join('')}</dl>
      <p class="meta">${checkedOn(p)} 확인 · ${esc(p.sources[0].label)}${mark(issue)}</p></div>${strip(issue, at)}`);
}

function stepCard(issue, s, i) {
  return shell(issue, 'step', `<header class="band"><div>${issue.category === 'intro' ? '' : `<p class="no">${i + 1}단계</p>`}<h2 class="fit" data-min="54" data-lines="2">${lines(s.title)}</h2></div>${s.icon ? tile(s.icon, 176) : ''}</header>
    <div class="body">${adTag(issue)}<div>${(s.body || []).map((b) => `<p class="lead">${sentences(b)}</p>`).join('')}</div>
      ${s.evening ? evening({ evenings: [s.evening] }) : ''}${s.prompt ? `<div class="prompt">${glue(s.prompt).split('\n').map((l) => `<span>${esc(l)}</span>`).join('')}</div>` : ''}</div>${strip(issue, 1 + i)}`, { grow: 1.3 });
}

function tableCard(issue, at) {
  const t = issue.table;
  return shell(issue, 'sheet', `<div class="body"><div>${adTag(issue)}<h2 class="fit" data-min="60" data-lines="2">${lines(t.title)}</h2>${t.note ? `<p class="lead">${sentences(t.note)}</p>` : ''}</div>
    <table class="rows"><thead><tr>${t.head.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${t.rows.map((r, i) => `<tr class="${(t.mark || []).includes(i) ? 'mark' : ''}">${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${strip(issue, at)}`, { grow: 1.3 });
}

function booking(issue, at) {
  const checked = lastChecked(issue);
  return shell(issue, 'full booking', `<div class="body"><div class="head"><h2>예약 방법</h2>${adTag(issue)}</div>
    <ul>${issue.places.map((p) => `<li>${tile(p.icon)}<div><h3>${esc(p.name)}<b>${NEED[p.booking.need]}</b></h3><p>${sentences(p.booking.how)}</p><p class="url">${esc(shortUrl(p.booking.url))}</p></div></li>`).join('')}</ul>
    <p class="meta">${checked}에 확인한 정보예요. 가기 전에 공식 페이지를 한 번 더 봐 주세요.</p></div>${strip(issue, at)}`, { grow: 1.45 });
}

function wrap(issue, at) {
  return shell(issue, 'full wrap', `<div class="body"><div>${adTag(issue)}<h2 class="fit" data-min="64" data-lines="3">${lines(issue.wrap.title)}</h2></div><div>${issue.wrap.body.map((b) => `<p class="lead">${sentences(b)}</p>`).join('')}</div></div>${strip(issue, at)}`);
}

function cards(issue) {
  const out = [['cover', cover(issue)], ['why', why(issue)]];
  let at = 1; // 노선도에서 추천 이유가 0번 정거장
  for (const p of issue.places || []) out.push(['place', placeCard(issue, p, at++)]);
  (issue.steps || []).forEach((s, i) => { out.push(['step', stepCard(issue, s, i)]); at++; });
  if (issue.table) out.push(['table', tableCard(issue, at++)]);
  out.push(issue.kind === 'guide' ? ['wrap', wrap(issue, at)] : ['booking', booking(issue, at)]);
  return out.map(([name, html], i) => ({ name: `${String(i + 1).padStart(2, '0')}-${name}`, html }));
}

module.exports = { cards, story, glue, esc, THEME, W, H, STORY_H, INK };
