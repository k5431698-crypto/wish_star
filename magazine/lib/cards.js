// 카드 그림의 모양. issue.json의 내용을 1080×1350 카드 여러 장의 HTML로 바꾼다.
// 흰 종이, 검은 글자, 글마다 잉크 한 색. 짜임은 글의 내용과 사진에 맞춰 고른다. 틀 하나로 찍어 내지 않는다.
const clock = require('./clock');
const { NEED, shortUrl, lastChecked } = require('./caption');
const { layoutOf, coverPhotos } = require('./photos');
const { esc, glue, lines, flow } = require('./text');
const { ring, blanks } = require('./pen');

const W = 1080;
const H = 1350;
const STORY_H = 1920;
const BLACK = '#111111';

// fill은 바탕에 까는 잉크, pen은 흰 종이에 긋는 펜. 검은 글자가 늘 잘 보이는 밝기로만 고른다
const INKS = {
  빨강: { fill: '#FF5A45', pen: '#E8290B' },
  주황: { fill: '#FF9A2E', pen: '#E8500B' },
  노랑: { fill: '#FFD91A', pen: '#1F3FE0' },
  초록: { fill: '#5FD08A', pen: '#0A8F45' },
  하늘: { fill: '#7CC8FF', pen: '#1565FF' },
  보라: { fill: '#B7A1FF', pen: '#6A3DE8' },
  분홍: { fill: '#FF8FBF', pen: '#F0287A' },
};
const USUAL = { intro: '빨강', exhibit: '분홍', hobby: '하늘', space: '초록', ai: '노랑' };

const inkName = (issue) => (INKS[issue.ink] ? issue.ink : USUAL[issue.category]);
const inkOf = (issue) => INKS[inkName(issue)];
const colours = (issue) => ({ light: inkOf(issue).fill, dark: BLACK });

const sentences = (s) => String(s).split(/\n|(?<=[.?!])\s+/).map((x) => `<span class="say">${esc(glue(x))}</span>`).join(' '); // 문장마다 묶어 줄바꿈을 다듬는다
const rows = (s) => Math.max(2, String(s).split('\n').length); // 제목이 차지해도 되는 줄 수
const NAME = '<b class="name">일곱시반</b>';
const adTag = (issue) => (issue.sponsor ? `<b class="ad">광고<i>${esc(issue.sponsor.name)}</i></b>` : '');
const image = (photo, focus) => `<img src="${photo.src}" alt="" style="object-position:${esc(focus || photo.focus || '50% 50%')}">`;
const figure = (photo, focus, name = 'photo') => `<figure class="${name}">${image(photo, focus)}</figure>`;
const heading = (s, min = 72, max) => `<h2 class="fit" data-min="${min}" data-lines="${max || rows(s)}">${lines(s)}</h2>`;
const memo = (issue) => (issue.memo ? `<p class="memo">${flow(issue.memo)}</p>` : ''); // 사용자가 직접 남긴 말만 손글씨로 싣는다

function shell(issue, kind, inner, { h = H, grow = 1 } = {}) {
  const { fill, pen } = inkOf(issue);
  return `<section class="card ${kind}" data-grow="${grow}" style="--ink:${fill};--pen:${pen};height:${h}px">${inner}</section>`;
}

// 안쪽 카드의 맨 아래: 이름과 작은 글씨
const foot = (...notes) => `<footer>${NAME}<p>${notes.filter(Boolean).map((n) => `<span>${esc(glue(n))}</span>`).join('')}</p></footer>`;

/* 표지 */

// 줄마다 폭에 꽉 차게 키우는 제목. fade면 글자가 차례로 어두워진다
function poster(tag, text, width, room, fade) {
  const list = String(text).split('\n');
  const total = list.join('').replace(/\s/g, '').length;
  let n = 0;
  const dim = (line) => [...line].map((c) => (/\s/.test(c) ? c : `<i style="opacity:${(1 - 0.58 * Math.max(0, (n++ - 1) / (total - 2)) ** 1.15).toFixed(2)}">${esc(c)}</i>`)).join('');
  return `<${tag} class="wide" data-w="${width}" data-room="${room}">${list.map((l) => `<span>${fade ? dim(l) : esc(l)}</span>`).join('')}</${tag}>`;
}

const TITLE = { // 제목이 쓸 수 있는 폭과 높이
  full: [992, 620], page: [992, 560], 'page at-bottom': [580, 430], sheet: [572, 560], word: [992, 1010],
};

function front(issue, photos, { h, tall }) {
  const { cover } = issue;
  const layout = layoutOf(cover);
  const main = photos[cover.photo];
  const shots = (layout === 'word' ? [] : layout === 'sheet' ? coverPhotos(issue).map((n) => photos[n]) : [main]).filter(Boolean);
  const at = { full: cover.at || (main && main.at) || 'top', page: cover.at || 'bottom', sheet: cover.at || 'right', word: 'top' }[layout];
  const side = layout !== 'sheet' && ['left', 'right'].includes(at);
  const ground = cover.ground || (cover.fade ? 'black' : layout === 'word' ? 'ink' : layout === 'full' ? 'photo' : 'paper');
  const kind = ['cover', layout, `at-${at}`, `on-${ground}`, side && 'side', cover.face, shots.length && `with-${shots.length}`, tall && 'tall'].filter(Boolean).join(' ');
  const [width, room] = TITLE[`${layout} at-${at}`] || TITLE[layout];
  const size = (cover.size || 100) / 100; // 제목이 사진의 주인공을 가리면 줄인다
  const title = side ? `<h1 class="down"${cover.size ? ` style="height:${Math.round(H * size)}px"` : ''}>${lines(cover.title)}</h1>` : poster('h1', cover.title, Math.round(width * size), cover.form ? 620 : room, cover.fade);
  const credit = shots.length ? `<small class="credit">${shots.length === 1 ? esc(glue(shots[0].credit)) : `사진 ${shots.map((s) => esc(glue(s.credit).replace(/^(참고 )?사진 /, ''))).join(' / ')}`}</small>` : '';
  return shell(issue, kind, `${shots.map((s, i) => figure(s, (cover.focuses || [])[i] || (i === 0 && cover.focus), `photo p${i + 1}`)).join('')}
    <div class="words"><header>${NAME}${adTag(issue)}</header>${title}${cover.form ? `<div class="form">${blanks(cover.form)}</div>` : ''}<p class="sub"><span>${lines(cover.sub)}</span></p>${credit}</div>`, { h });
}

const cover = (issue, photos) => front(issue, photos, { h: H });
// 스토리는 위아래 250px을 비우고, 아래에 링크 스티커 자리를 남긴다
const story = (issue, photos = {}) => front(issue, photos, { h: STORY_H, tall: true });

/* 저녁 시간표 */

const face = (min) => { const m = min % (24 * 60); return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`; };

// 7시에 나온 사람이 언제 무엇을 하는지
function stops(e) {
  const j = clock.judge(e);
  const out = [[clock.LEAVE, '퇴근'], [clock.ARRIVE, '도착']];
  if (e.type === 'show') out.push([j.start, '시작'], [j.end, '끝']);
  else out.push(...(e.lastEntry ? [[clock.toMin(e.lastEntry), '입장 마감']] : []), [j.end, '문 닫음']);
  return out.map(([m, what]) => [face(m), what]);
}

// 퇴근과 도착은 어디나 같다. first가 아니면 빼고 그곳만의 시각을 더 크게 적는다
function times(evenings, { first = true, name = 'times' } = {}) {
  const e = clock.best({ evenings });
  const list = stops(e).slice(first ? 0 : 2);
  return `<div class="${name}${first ? '' : ' brief'}"><p>${clock.dayText(e.days)}</p><ol>${list.map(([t, what]) => `<li><b>${t}</b><span>${what}</span></li>`).join('')}</ol></div>`;
}

/* 안쪽 카드 */

const openDays = (p) => new Set(p.evenings.filter((e) => clock.judge(e).ok).flatMap((e) => e.days));

const COUNT = ['', '', '둘', '셋', '넷', '다섯', '여섯'];

// 달력에 펜으로 표시하듯, 7시에 나와도 갈 수 있는 요일에 동그라미를 친다. 이어진 요일은 한 번에 두르고,
// 모든 장소의 요일이 같으면 같은 줄을 되풀이하지 않고 한 줄만 크게 그린다
function days(issue) {
  const { places } = issue;
  const open = places.map(openDays);
  if (open.every((s) => s.size === 7)) return '';
  const one = new Set(open.map((s) => [...s].sort().join())).size === 1;
  const [cell, tall] = one ? [139, 124] : [106, 94]; // 요일 한 칸의 폭과 동그라미 높이
  const row = (on, seed) => clock.DAYS.map((d, i) => {
    if (!on.has(d)) return `<td class="no">${d}</td>`;
    if (on.has(clock.DAYS[i - 1])) return `<td>${d}</td>`;
    let n = 1;
    while (on.has(clock.DAYS[i + n])) n++;
    return `<td>${d}${ring(`${seed} ${d}`, cell * n + (n > 1 ? 4 : 8), tall).replace('<svg ', `<svg style="left:${n * 50}%" `)}</td>`;
  }).join('');
  return `<div class="days"><p>${one && places.length > 1 ? `${COUNT[places.length]} 다 ` : ''}7시에 나와서 갈 수 있는 요일</p><table${one ? ' class="one"' : ''}>${(one ? places.slice(0, 1) : places).map((p, i) => `<tr>${one ? '' : `<th>${esc(p.short)}</th>`}${row(open[i], `${issue.id} ${i}`)}</tr>`).join('')}</table></div>`;
}

function why(issue, photos) {
  const photo = photos[issue.why.photo];
  const week = issue.places ? days(issue) : '';
  const title = photo || (week && !week.includes('class="one"')) ? heading(issue.why.title) : poster('h2', issue.why.title, 976, 520);
  return shell(issue, 'why', `<div class="body">${adTag(issue)}${title}<div class="lead">${issue.why.body.map((b) => `<p>${sentences(b)}</p>`).join('')}</div>${week}</div>
    ${photo ? figure(photo, issue.why.focus, 'shot') : ''}${foot(photo && photo.label)}`, { grow: week || photo ? 1.15 : 1.35 });
}

// 가격, 시간, 위치. 첫 쉼표 앞을 크게, 나머지는 작게 적는다
const fact = (v) => { const [head, ...rest] = String(v).replace(/\n/g, ' ').split(', '); return `<b>${esc(glue(head))}</b>${rest.length ? ` ${esc(glue(rest.join(', ')))}` : ''}`; };
const facts = (p, brief) => `<dl>${[['가격', p.price], ...(brief ? [] : [['시간', p.hours]]), ['위치', p.where]].map(([k, v]) => `<div><dt>${k}</dt><dd>${fact(v)}</dd></div>`).join('')}</dl>`;
const checkedOn = (place) => { const [, m, d] = place.sources.map((s) => s.checked).sort()[0].split('-').map(Number); return `${m}월 ${d}일`; };

const SHAPES = ['top', 'side', 'low']; // 사진이 위, 옆, 아래
// 바로 앞 장과 겹치지 않게 돌려 쓴다. 글마다 시작하는 자리도 다르다
const shapeOf = (issue, i) => SHAPES[(Number.parseInt(issue.id, 10) + i) % SHAPES.length];
const splitName = (name) => (name.length > 5 && name.split(' ').length <= 3 ? name.replaceAll(' ', '\n') : name);

function placeCard(issue, photos, p, i) {
  const photo = photos[p.photo];
  const shape = photo ? (SHAPES.includes(p.layout) ? p.layout : shapeOf(issue, i)) : 'poster';
  const name = photo ? heading(p.name, 60, shape === 'side' || [...p.name].length > 14 ? 2 : 1) : poster('h2', splitName(p.name), 976, 470);
  const text = `<div class="body">${adTag(issue)}${name}<p class="what">${flow(p.what)}</p><p class="reason">${sentences(p.reason)}</p>${facts(p, shape === 'side')}${p.caution ? `<p class="care">${sentences(p.caution)}</p>` : ''}</div>`;
  const shot = photo ? figure(photo, p.focus) : '';
  const note = foot(`${checkedOn(p)} 확인, ${p.sources[0].label}`, photo && photo.label);
  const first = i === 0;
  if (shape === 'side') return shell(issue, 'place side', `<div class="left">${text}${times(p.evenings, { first, name: 'times tower' })}${note}</div>${shot}`, { grow: 1.1 });
  return shell(issue, `place ${shape}`, `${shape === 'top' ? shot : ''}${text}${shape === 'low' ? shot : ''}${times(p.evenings, { first })}${note}`, { grow: photo ? 1.08 : 1.3 });
}

function stepCard(issue, photos, s) {
  const photo = photos[s.photo];
  const title = photo || s.prompt || s.evening ? heading(s.title) : poster('h2', s.title, 976, 520);
  const text = `${adTag(issue)}${title}<div class="lead">${(s.body || []).map((b) => `<p>${sentences(b)}</p>`).join('')}</div>`;
  if (s.prompt) return shell(issue, 'step form-card', `<div class="body">${text}</div><div class="paper">${blanks(s.prompt)}</div>${foot()}`, { grow: 1.2 });
  return shell(issue, 'step', `<div class="body">${text}</div>${photo ? figure(photo, s.focus, 'shot') : ''}${s.evening ? times([s.evening]) : ''}${foot(photo && photo.label)}`, { grow: photo ? 1.15 : 1.3 });
}

// big번째 칸을 크게 적는다. 시각이나 요일처럼 먼저 찾게 되는 칸이다
function tableCard(issue) {
  const t = issue.table;
  const cell = (c, i) => (i === (t.big || 0) ? `<td class="big">${esc(c)}</td>` : `<td>${esc(c)}</td>`);
  return shell(issue, 'sheet', `<div class="body">${adTag(issue)}${heading(t.title)}${t.note ? `<div class="lead"><p>${sentences(t.note)}</p></div>` : ''}</div>
    <table class="rows"><thead><tr>${t.head.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r, i) => `<tr${(t.mark || []).includes(i) ? ' class="mark"' : ''}>${r.map(cell).join('')}</tr>`).join('')}</tbody></table>${foot()}`, { grow: 1.2 });
}

// 글에 적은 제목이 없을 때 쓰는 말
function bookingTitle(places) {
  const needs = new Set(places.map((p) => p.booking.need));
  if (needs.size > 1) return '예약 방법';
  return { none: '예약 없이\n가면 돼요', required: '미리\n예매해요', optional: '예약하면\n편해요' }[[...needs][0]];
}

function booking(issue) {
  const { places } = issue;
  const own = issue.booking || {};
  const mixed = new Set(places.map((p) => p.booking.need)).size > 1;
  // 하는 법이 모두 같으면 한 번만 적는다
  const same = places.length > 1 && new Set(places.map((p) => p.booking.how)).size === 1;
  const title = own.title || bookingTitle(places);
  const list = same ? [{ name: places.map((p) => p.short).join(', '), p: places[0] }] : places.map((p) => ({ name: p.name, p }));
  return shell(issue, 'booking', `<div class="body">${adTag(issue)}${list.length > 1 ? heading(title) : poster('h2', title, 976, 520)}
    <ul>${list.map(({ name, p }) => `<li>${places.length > 1 ? `<h3>${esc(name)}</h3>` : ''}<p>${mixed ? `<b>${NEED[p.booking.need]}</b> ` : ''}${sentences(p.booking.how)}</p>${same ? '' : `<p class="url">${esc(shortUrl(p.booking.url))}</p>`}</li>`).join('')}</ul>
    ${own.pick ? `<p class="pick">${lines(own.pick)}</p>` : ''}${memo(issue)}</div>${foot(`${lastChecked(issue)}에 확인한 정보예요.`, '바뀌기도 하니 나서기 전에 공식 페이지를 보세요.')}`, { grow: 1.35 });
}

const wrap = (issue) => shell(issue, 'wrap', `<div class="body">${adTag(issue)}${poster('h2', issue.wrap.title, 976, 620)}<div class="lead">${issue.wrap.body.map((b) => `<p>${sentences(b)}</p>`).join('')}</div>${memo(issue)}</div>${foot()}`, { grow: 1.3 });

function cards(issue, photos = {}) {
  const out = [['cover', cover(issue, photos)], ['why', why(issue, photos)]];
  (issue.places || []).forEach((p, i) => out.push(['place', placeCard(issue, photos, p, i)]));
  for (const s of issue.steps || []) out.push(['step', stepCard(issue, photos, s)]);
  if (issue.table) out.push(['table', tableCard(issue)]);
  out.push(issue.kind === 'guide' ? ['wrap', wrap(issue)] : ['booking', booking(issue)]);
  return out.map(([name, html], i) => ({ name: `${String(i + 1).padStart(2, '0')}-${name}`, html }));
}

module.exports = { cards, story, colours, inkName, stops, INKS, glue, esc, W, H, STORY_H };
