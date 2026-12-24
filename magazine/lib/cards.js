// 카드 그림의 모양. issue.json의 내용을 1080×1350 카드 여러 장의 HTML로 바꾼다.
// 표지 사진이 글 한 편을 이끈다. 사진의 불빛 색(light)과 어둠 색(dark)이 안쪽 카드까지 이어진다.
const clock = require('./clock');
const { icon } = require('./icons');
const { NEED, shortUrl, lastChecked } = require('./caption');

const W = 1080;
const H = 1350;
const STORY_H = 1920;

const INK = '#14151A';
// 표지 사진이 없을 때 쓰는 분야별 두 색
const THEME = {
  exhibit: { light: '#BFD2FF', dark: '#0B1746' },
  hobby: { light: '#FFB08A', dark: '#2A1009' },
  space: { light: '#F4B9DB', dark: '#2C0A20' },
  ai: { light: '#FFD564', dark: '#1F1704' },
  intro: { light: '#FFE3A0', dark: '#17140F' },
};

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 붙여 읽는 말은 줄 끝에서 갈라지지 않게 묶는다 (볼 수 있어요, 8시 30분, 한 번에)
const glue = (s) => String(s ?? '')
  .replace(/ 수 (?=있|없)/g, '\u00a0수\u00a0')
  .replace(/(\d시|\d월|\d번) (?=\d|출구)/g, '$1\u00a0')
  .replace(/(^|[\s\u00a0])(한|두|세|네|첫|몇|약|안|못|더|이|그) (?=\S)/g, '$1$2\u00a0')
  .replace(/([는은을]) (?=곳|날|것|길|때)/g, '$1\u00a0')
  .replace(/(\d[시분]) (?=전에|이후|안쪽)/g, '$1\u00a0')
  .replace(/([가-힣]기) (?=전에)/g, '$1\u00a0')
  .replace(/([\])]) ?(?=[가-힣])/g, (m, b) => (m.length > 1 ? m : `${b}\u2060`)); // [저녁 7시]에
const lines = (s) => esc(glue(s)).replace(/\n/g, '<br>');
const sentences = (s) => esc(glue(s)).split(/\n|(?<=[.?!])\s+/).map((x) => `<span>${x}</span>`).join(''); // 문장마다 줄을 바꾼다
const flow = (s) => esc(glue(s)).replace(/\n/g, ' ');
const rows = (s) => Math.max(2, String(s).split('\n').length); // 제목이 차지해도 되는 줄 수
const tile = (name) => `<span class="tile">${icon(name)}</span>`;
const adTag = (issue) => (issue.sponsor ? `<b class="ad">광고<i>${esc(issue.sponsor.name)}</i></b>` : '');
const NAME = '<b class="name">일곱시반</b>';
const image = (photo, focus) => `<img src="${photo.src}" alt="" style="object-position:${esc(focus || photo.focus || '50% 50%')}">`;
const band = (photo, focus) => (photo ? `<figure class="shot">${image(photo, focus)}</figure>` : ''); // 글이 남긴 자리를 채우는 사진

function colours(issue, photos = {}) {
  const base = photos[issue.cover.photo] || THEME[issue.category];
  return { light: issue.cover.light || base.light, dark: issue.cover.dark || base.dark };
}

// grow: 내용이 적은 카드에서 글자를 키워 볼 최대 배율. 넘치면 그림을 찍을 때 다시 줄인다
function shell(issue, photos, kind, inner, { h = H, grow = 1 } = {}) {
  const { light, dark } = colours(issue, photos);
  return `<section class="card ${kind}" data-grow="${grow}" style="--light:${esc(light)};--dark:${esc(dark)};height:${h}px">${inner}</section>`;
}

// 안쪽 카드의 맨 아래: 이름과 작은 글씨. 한 장만 퍼져도 어디 것인지 보이게 한다
const foot = (issue, ...notes) => `<footer>${NAME}<p>${notes.filter(Boolean).map((n) => `<span>${esc(n)}</span>`).join('')}</p></footer>`;

function front(issue, photos, { h, tall }) {
  const { cover } = issue;
  const photo = photos[cover.photo];
  const at = photo && (cover.at || photo.at); // 제목 자리. 글에 적은 것이 사진에 적어 둔 것보다 먼저다
  const kind = ['cover', ['top', 'below'].includes(at) && at, !photo && 'bare', tall && 'tall'].filter(Boolean).join(' ');
  const art = photo ? `<figure class="photo">${image(photo, cover.focus)}</figure><i class="scrim"></i>` : '';
  const icons = photo ? [] : [...new Set((cover.icons || (issue.places || issue.steps || []).map((x) => x.icon)).filter(Boolean))].slice(0, 3);
  return shell(issue, photos, kind, `${art}<header>${NAME}<p>퇴근 후 3시간을<br>잘 쓰는 사람들</p></header>${adTag(issue)}
    <div class="text"><h1 class="fit" data-min="120" data-lines="${cover.title.split('\n').length}">${lines(cover.title)}</h1><p class="sub">${lines(cover.sub)}</p></div>${icons.length ? `<div class="icons">${icons.map(tile).join('')}</div>` : ''}${photo ? `<small class="credit">${esc(photo.credit)}</small>` : ''}`, { h });
}

const cover = (issue, photos) => front(issue, photos, { h: H });
// 스토리는 위아래 250px을 비우고, 아래에 링크 스티커 자리를 남긴다
const story = (issue, photos = {}) => front(issue, photos, { h: STORY_H, tall: true });

function weekGrid(places) {
  const kinds = new Set(places.flatMap((p) => p.evenings.filter((e) => clock.judge(e).ok).map((e) => e.type)));
  const note = { open: '문 닫는 시각', show: '시작하는 시각' };
  const row = (p) => {
    const w = {};
    for (const e of p.evenings) if (clock.judge(e).ok) for (const d of e.days) w[d] = clock.toClock(clock.toMin(e.type === 'show' ? e.start : e.close));
    return `<tr>${places.length > 1 ? `<th>${esc(p.short)}</th>` : ''}${clock.DAYS.map((d) => (w[d] ? `<td class="yes">${w[d]}</td>` : '<td class="no"></td>')).join('')}</tr>`;
  };
  const name = Math.min(250, Math.max(120, Math.max(...places.map((p) => p.short.length)) * 34 + 12));
  return `<table class="week"><thead><tr>${places.length > 1 ? `<th style="width:${name}px"></th>` : ''}${clock.DAYS.map((d) => `<th>${d}</th>`).join('')}</tr></thead><tbody>${places.map(row).join('')}</tbody></table>
    <p class="note">칠한 날은 7시에 나와도 갈 수 있어요. 숫자는 ${[...kinds].map((k) => note[k]).join(' 또는 ')}입니다.</p>`;
}

function why(issue, photos) {
  const photo = photos[issue.why.photo];
  return shell(issue, photos, 'why', `<div class="body">${adTag(issue)}<div><h2 class="fit" data-min="84" data-lines="${rows(issue.why.title)}">${lines(issue.why.title)}</h2>
      ${issue.why.body.map((b) => `<p class="lead">${sentences(b)}</p>`).join('')}</div>
      ${issue.places ? `<div>${weekGrid(issue.places)}</div>` : ''}${band(photo, issue.why.focus)}${foot(issue, photo && photo.label)}</div>`, { grow: issue.places || photo ? 1.2 : 1.4 });
}

// 저녁 시간 막대: 19시부터, 이동 30분과 머물 수 있는 시간을 한 줄에 그린다
function evening(place) {
  const e = clock.best(place);
  const j = clock.judge(e);
  const end = Math.max(23 * 60, Math.ceil(j.end / 60) * 60);
  const x = (min) => ((min - clock.LEAVE) / (end - clock.LEAVE)) * 100;
  const parts = clock.segments(e).map((s) => {
    const wide = x(s.to) - x(s.from);
    const label = { move: '이동', slack: '여유', stay: `${clock.toClock(j.end)}까지`, show: clock.span(j.stay) }[s.kind];
    return `<span class="${s.kind}" style="left:${x(s.from)}%;width:${wide}%">${label && wide > 10 ? label : ''}</span>`;
  });
  const hours = [];
  for (let m = clock.LEAVE; m <= end; m += 60) hours.push(`<i style="left:${x(m)}%">${m > 24 * 60 ? m / 60 - 24 : m / 60}시</i>`);
  const say = e.type === 'show' ? `<b>${clock.say(e.start)} 시작</b>에 늦지 않아요` : `<b>${clock.span(j.stay)}</b> 머물 수 있어요`;
  return `<div class="evening"><p><b>${clock.dayText(e.days)}</b> 7시에 출발하면 ${say}</p><div class="bar">${parts.join('')}</div><div class="axis">${hours.join('')}</div></div>`;
}

const checkedOn = (place) => place.sources.map((s) => s.checked).sort()[0].replaceAll('-', '.');

function placeCard(issue, photos, p) {
  const photo = photos[p.photo];
  const facts = [['가격', p.price], ['시간', p.hours], ['위치', p.where], ...(p.caution ? [['주의', p.caution]] : [])];
  const name = `<h2 class="fit" data-min="${photo ? 60 : 104}" data-lines="${photo ? 1 : 3}">${lines(p.name)}</h2>`;
  // 사진 위에는 글자를 얹지 않는다. 사진이 없으면 이름을 포스터처럼 크게 쓴다
  const top = photo ? `<figure class="photo">${image(photo, p.focus)}</figure>` : `<div class="poster">${name}${tile(p.icon)}</div>`;
  return shell(issue, photos, 'place', `${top}<div class="body">${adTag(issue)}<div>${photo ? name : ''}<p class="what">${lines(p.what)}</p></div>
      <p class="reason">${sentences(p.reason)}</p>${evening(p)}
      <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${flow(v)}</dd></div>`).join('')}</dl>
      ${foot(issue, `${checkedOn(p)} 확인, ${p.sources[0].label}`, photo && photo.label)}</div>`);
}

function stepCard(issue, photos, s, i) {
  const photo = photos[s.photo];
  return shell(issue, photos, 'step', `<div class="body">${adTag(issue)}<div class="head">${issue.category === 'intro' ? '' : `<b class="no">${i + 1}</b>`}<h2 class="fit" data-min="66" data-lines="${rows(s.title)}">${lines(s.title)}</h2></div>
      <div>${(s.body || []).map((b) => `<p class="lead">${sentences(b)}</p>`).join('')}</div>
      ${s.evening ? evening({ evenings: [s.evening] }) : ''}${s.prompt ? `<div class="prompt">${glue(s.prompt).split('\n').map((l) => `<span>${esc(l)}</span>`).join('')}</div>` : ''}${band(photo, s.focus)}${foot(issue, photo && photo.label)}</div>`, { grow: photo ? 1.15 : 1.3 });
}

function tableCard(issue, photos) {
  const t = issue.table;
  return shell(issue, photos, 'sheet', `<div class="body">${adTag(issue)}<div><h2 class="fit" data-min="76" data-lines="2">${lines(t.title)}</h2>${t.note ? `<p class="lead">${sentences(t.note)}</p>` : ''}</div>
    <table class="rows"><thead><tr>${t.head.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${t.rows.map((r, i) => `<tr class="${(t.mark || []).includes(i) ? 'mark' : ''}">${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>${foot(issue)}</div>`, { grow: 1.35 });
}

// 예약이 필요한지를 제목에서 바로 말한다
function bookingTitle(places) {
  const needs = new Set(places.map((p) => p.booking.need));
  if (needs.size > 1) return '예약 방법';
  return { none: '예약 없이\n그냥 가면 돼요', required: '예매하고\n가세요', optional: '예약하면\n더 편해요' }[[...needs][0]];
}

function booking(issue, photos) {
  const front = photos[issue.cover.photo];
  // 한 곳만 소개하면 사진을 크게 싣는다. 바로 앞 카드와 같은 사진이 이어지지 않게 표지 사진을 먼저 쓴다
  const one = issue.places.length === 1 && (front && front.kind === 'place' ? [front, issue.cover.focus] : photos[issue.places[0].photo] && [photos[issue.places[0].photo], issue.places[0].focus]);
  const thumb = (p) => (one || photos[p.photo] ? `<span class="thumb">${one ? image(...one) : image(photos[p.photo], p.focus)}</span>` : tile(p.icon));
  return shell(issue, photos, 'booking', `<div class="body">${adTag(issue)}<h2 class="fit" data-min="90" data-lines="2">${lines(bookingTitle(issue.places))}</h2>
    <ul${one ? ' class="one"' : ''}>${issue.places.map((p) => `<li>${thumb(p)}<div><h3>${esc(p.name)}</h3><p><b>${NEED[p.booking.need]}</b> ${flow(p.booking.how)}</p><p class="url">${esc(shortUrl(p.booking.url))}</p></div></li>`).join('')}</ul>
    <p class="save">저장해 두면 나오는 길에 바로 꺼내 볼 수 있어요.</p>${foot(issue, `${lastChecked(issue)}에 확인했어요.`, '가기 전에 공식 페이지를 한 번 더 봐 주세요.')}</div>`, { grow: 1.45 });
}

function wrap(issue, photos) {
  const photo = photos[issue.cover.photo];
  return shell(issue, photos, 'wrap', `${photo ? `<figure class="photo">${image(photo, issue.cover.focus)}</figure><i class="scrim"></i>` : ''}<div class="body">${adTag(issue)}<h2 class="fit" data-min="90" data-lines="${rows(issue.wrap.title)}">${lines(issue.wrap.title)}</h2><div>${issue.wrap.body.map((b) => `<p class="lead">${sentences(b)}</p>`).join('')}</div>${foot(issue)}</div>`);
}

function cards(issue, photos = {}) {
  const out = [['cover', cover(issue, photos)], ['why', why(issue, photos)]];
  for (const p of issue.places || []) out.push(['place', placeCard(issue, photos, p)]);
  (issue.steps || []).forEach((s, i) => out.push(['step', stepCard(issue, photos, s, i)]));
  if (issue.table) out.push(['table', tableCard(issue, photos)]);
  out.push(issue.kind === 'guide' ? ['wrap', wrap(issue, photos)] : ['booking', booking(issue, photos)]);
  return out.map(([name, html], i) => ({ name: `${String(i + 1).padStart(2, '0')}-${name}`, html }));
}

module.exports = { cards, story, colours, glue, esc, THEME, W, H, STORY_H, INK };
