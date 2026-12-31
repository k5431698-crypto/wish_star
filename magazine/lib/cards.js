// 카드 그림의 모양. issue.json의 내용을 1080×1350 카드 여러 장의 HTML로 바꾼다.
// 흰 종이, 검은 글자, 글마다 잉크 한 색. 표지의 짜임과 색은 글마다 다르게 고른다.
// 안쪽 카드는 한 가지 틀이다. 제목은 늘 같은 자리, 사진 칸은 늘 같은 높이에서 시작한다. 장마다 옮기면 제멋대로로 보인다.
const clock = require('./clock');
const { NEED } = require('./caption');
const { layoutOf, coverPhotos } = require('./photos');
const { esc, glue, lines, flow } = require('./text');
const { ring, arrow, blanks } = require('./pen');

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
// 카드 오른쪽 아래에 연하게 넣는 서명. 로고 모양과 계정 이름
const SIGN = '<i class="at">@pm_730_seoul</i>';
const adTag = (issue) => (issue.sponsor ? `<b class="ad">광고<i>${esc(issue.sponsor.name)}</i></b>` : '');
const image = (photo, focus) => `<img src="${photo.src}" alt="" style="object-position:${esc(focus || photo.focus || '50% 50%')}">`;
const figure = (photo, focus, name = 'photo') => `<figure class="${name}">${image(photo, focus)}</figure>`;
const heading = (s, min = 88, max) => `<h2 class="fit" data-min="${min}" data-lines="${max || rows(s)}">${lines(s)}</h2>`;
const memo = (issue) => (issue.memo ? `<p class="memo">${flow(issue.memo)}</p>` : ''); // 사용자가 직접 남긴 말만 손글씨로 싣는다

function shell(issue, kind, inner, { h = H } = {}) {
  const { fill, pen } = inkOf(issue);
  return `<section class="card ${kind}" style="--ink:${fill};--pen:${pen};height:${h}px">${inner}${inner.includes(SIGN) ? '' : SIGN}</section>`;
}

// 안쪽 카드의 맨 아래에는 이름만 둔다. 확인일, 출처, 사진 찍은 사람은 캡션과 링크 모음에 적는다
const foot = () => `<footer>${SIGN}</footer>`;
// 사진 칸. 사진첩에 없으면 빈 칸도 만들지 않는다
const picture = (photos, spot) => { const photo = spot && photos[spot.photo]; return photo ? figure(photo, spot.focus, 'shot') : ''; };

/* 표지 */

// 줄마다 폭에 꽉 차게 키우는 제목. fade면 글자가 차례로 어두워진다.
// key는 값이나 숫자처럼 한눈에 들어와야 하는 줄이다. 그 줄은 폭을 다 쓰고 나머지 줄은 좁게 써서 크기 차이를 낸다
const KEY_REST = 0.62;
function poster(tag, text, width, room, fade, key) {
  const list = String(text).split('\n');
  const total = list.join('').replace(/\s/g, '').length;
  let n = 0;
  const dim = (line) => [...line].map((c) => (/\s/.test(c) ? c : `<i style="opacity:${(1 - 0.58 * Math.max(0, (n++ - 1) / (total - 2)) ** 1.15).toFixed(2)}">${esc(c)}</i>`)).join('');
  const big = list.includes(key);
  const span = (l) => `<span${!big ? '' : l === key ? ' class="key"' : ` data-w="${Math.round(width * KEY_REST)}"`}>${fade ? dim(l) : esc(l)}</span>`;
  return `<${tag} class="wide" data-w="${width}" data-room="${room}">${list.map(span).join('')}</${tag}>`;
}

const TITLE = { // 제목이 쓸 수 있는 폭과 높이
  full: [992, 620], page: [992, 560], 'page at-bottom': [580, 430], sheet: [572, 560], word: [992, 1010],
};

// 둘째 장이 답하는 물음. 손글씨로 적고, 화살표는 마지막 낱말과 함께 다닌다
function teaser(issue) {
  const words = flow(issue.cover.next).split(' ');
  const last = words.pop();
  return `<b class="next">${words.map((w) => `${w} `).join('')}<i>${last}${arrow(`${issue.id} next`)}</i></b>`;
}

function front(issue, photos, { h, tall }) {
  const { cover } = issue;
  const layout = layoutOf(cover);
  const main = photos[cover.photo];
  const shots = (layout === 'word' ? [] : layout === 'sheet' ? coverPhotos(issue).map((n) => photos[n]) : [main]).filter(Boolean);
  const at = { full: cover.at || (main && main.at) || 'top', page: cover.at || 'bottom', sheet: cover.at || 'right', word: 'top' }[layout];
  const side = layout !== 'sheet' && ['left', 'right'].includes(at);
  const ground = cover.ground || (cover.fade ? 'black' : layout === 'word' ? 'ink' : layout === 'full' ? 'photo' : 'paper');
  const kind = ['cover', layout, `at-${at}`, `on-${ground}`, side && 'side', cover.face, shots.length && `with-${shots.length}`, tall && 'tall', cover.next && !tall && 'has-next'].filter(Boolean).join(' ');
  const [width, room] = TITLE[`${layout} at-${at}`] || TITLE[layout];
  const size = (cover.size || 100) / 100; // 제목이 사진의 주인공을 가리면 줄인다
  const title = side ? `<h1 class="down"${cover.size ? ` style="height:${Math.round(H * size)}px"` : ''}>${lines(cover.title)}</h1>` : poster('h1', cover.title, Math.round(width * size), cover.form ? 620 : room, cover.fade, cover.key);
  return shell(issue, kind, `${shots.map((s, i) => figure(s, (cover.focuses || [])[i] || (i === 0 && cover.focus), `photo p${i + 1}`)).join('')}
    <div class="words"${cover.dim ? ` style="--dim:${cover.dim / 100}"` : ''}>${issue.sponsor ? `<header>${adTag(issue)}</header>` : ''}${title}${cover.form ? `<div class="form">${blanks(cover.form)}</div>` : ''}<p class="sub"><span>${lines(cover.sub)}</span>${cover.next && !tall ? teaser(issue) : ''}</p></div>`, { h });
}

const cover = (issue, photos) => front(issue, photos, { h: H });
// 스토리는 위아래 250px을 비우고, 아래에 링크 스티커 자리를 남긴다
const isOpening = (issue) => issue.kind === 'spot' || (issue.kind === 'intro' && issue.cover.layout === 'full');
const story = (issue, photos = {}) => (isOpening(issue) ? opening(issue, photos, { h: STORY_H, tall: true }) : front(issue, photos, { h: STORY_H, tall: true }));

/* 저녁 시간표 */

const face = (min) => { const m = min % (24 * 60); return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`; };

// 7시에 출발한 사람이 언제 무엇을 하는지
function stops(e) {
  const j = clock.judge(e);
  const out = [[clock.LEAVE, '출발'], [clock.ARRIVE, '도착']];
  if (e.type === 'show') out.push([j.start, '시작'], [j.end, '끝']);
  else out.push(...(e.lastEntry ? [[clock.toMin(e.lastEntry), '입장 마감']] : []), [j.end, '문 닫음']);
  return out.map(([m, what]) => [face(m), what]);
}

// 어느 장소든 네 칸이다. 입장 마감이 없어도 문 닫는 시각은 마지막 칸에 둬서 장을 넘겨도 자리가 같다
function times(evenings) {
  const e = clock.best({ evenings });
  const list = stops(e);
  return `<div class="times"><p>${clock.dayText(e.days)}</p><ol>${list.map(([t, what], i) => `<li${i === list.length - 1 ? ' class="last"' : ''}><b>${t}</b><span>${what}</span></li>`).join('')}</ol></div>`;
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
  const [cell, tall] = one ? [139, 96] : [106, 62]; // 요일 한 칸의 폭과 동그라미 높이
  const row = (on, seed) => clock.DAYS.map((d, i) => {
    if (!on.has(d)) return `<td class="no">${d}</td>`;
    if (on.has(clock.DAYS[i - 1])) return `<td>${d}</td>`;
    let n = 1;
    while (on.has(clock.DAYS[i + n])) n++;
    return `<td>${d}${ring(`${seed} ${d}`, cell * n + (n > 1 ? 4 : 8), tall).replace('<svg ', `<svg style="left:${n * 50}%" `)}</td>`;
  }).join('');
  return `<div class="days"><p>${one && places.length > 1 ? `${COUNT[places.length]} 다 ` : ''}7시에 출발해도 갈 수 있는 요일</p><table${one ? ' class="one"' : ''}>${(one ? places.slice(0, 1) : places).map((p, i) => `<tr>${one ? '' : `<th>${esc(p.short)}</th>`}${row(open[i], `${issue.id} ${i}`)}</tr>`).join('')}</table></div>`;
}

// 글자를 얹어도 되는 사진(over)은 화면을 꽉 채운다(bleed). 안 되는 사진은 글 아래 제 칸에 둔다(framed)
const framed = (kind, photo) => (!photo ? kind : `${kind} ${photo.over ? 'bleed' : 'framed'}`);
const paragraphs = (list) => `<div class="lead">${list.map((b) => `<p>${sentences(b)}</p>`).join('')}</div>`;

function why(issue, photos) {
  const shot = picture(photos, issue.why);
  return shell(issue, framed('why', photos[issue.why.photo]), `<div class="body">${adTag(issue)}${heading(issue.why.title)}${paragraphs(issue.why.body)}${issue.places ? days(issue) : ''}</div>${shot}${foot()}`);
}

// 가격, 시간, 위치. 첫 쉼표 앞을 크게, 나머지는 작게 적는다
// 카드에는 가격과 위치만 한 줄씩 싣는다. 길면 card에 짧게 적는다(rules.js가 막는다). 시간은 아래 시간표에, 주의할 점은 캡션과 링크 모음에 있다
const facts = (p) => `<dl>${[['가격', 'price'], ['위치', 'where']].map(([k, f]) => `<div><dt>${k}</dt><dd><b>${flow((p.card && p.card[f]) || p[f])}</b></dd></div>`).join('')}</dl>`;

// 마지막 장의 한 줄. 같이 갈 사람에게 보내 달라는 말이고, 글마다 share에 적어 바꾼다
const SHARE = '같이 가고 싶은 사람에게 보내 주세요';
const shareLine = (issue) => `<p class="share">${flow(issue.share || SHARE)}</p>`;

// 장소는 모두 같은 틀이다. 사진이 없으면 사진 칸에 잉크를 깔고 추천 이유를 크게 적는다
function placeCard(issue, photos, p) {
  const photo = photos[p.photo];
  const reason = sentences(p.reason);
  const text = `<div class="body">${adTag(issue)}${heading(p.name, 68, 1)}<p class="what">${flow(p.what)}</p>${photo ? `<p class="reason">${reason}</p>` : ''}${facts(p)}</div>`;
  const shot = photo ? figure(photo, p.focus, 'shot') : `<div class="shot plate"><p>${reason}</p></div>`;
  return shell(issue, photo ? framed('place', photo) : 'place framed', `${text}${shot}${times(p.evenings)}${foot()}`);
}

function stepCard(issue, photos, s) {
  const text = `${adTag(issue)}${heading(s.title)}${paragraphs(s.body || [])}`;
  if (s.prompt) return shell(issue, 'step form-card', `<div class="body">${text}</div><div class="paper">${blanks(s.prompt)}</div>${foot()}`);
  const shot = picture(photos, s);
  return shell(issue, framed('step', photos[s.photo]), `<div class="body">${text}</div>${shot}${s.evening ? times([s.evening]) : ''}${foot()}`);
}

// big번째 칸을 크게 적는다. 시각이나 요일처럼 먼저 찾게 되는 칸이다
function tableCard(issue, photos) {
  const t = issue.table;
  const cell = (c, i) => (i === (t.big || 0) ? `<td class="big">${esc(c)}</td>` : `<td>${esc(c)}</td>`);
  const shot = picture(photos, t);
  return shell(issue, framed('sheet', photos[t.photo]), `<div class="body">${adTag(issue)}${heading(t.title)}${t.note ? paragraphs([t.note]) : ''}<table class="rows"><thead><tr>${t.head.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r, i) => `<tr${(t.mark || []).includes(i) ? ' class="mark"' : ''}>${r.map(cell).join('')}</tr>`).join('')}</tbody></table></div>${shot}${foot()}`);
}

// 글에 적은 제목이 없을 때 쓰는 말
function bookingTitle(places) {
  const needs = new Set(places.map((p) => p.booking.need));
  if (needs.size > 1) return '예약 방법';
  return { none: '예약 없이\n가면 돼요', required: '미리\n예매해요', optional: '예약하면\n편해요' }[[...needs][0]];
}

function booking(issue, photos) {
  const { places } = issue;
  const own = issue.booking || {};
  const mixed = new Set(places.map((p) => p.booking.need)).size > 1;
  // 하는 법이 모두 같으면 한 번만 적는다
  const same = places.length > 1 && new Set(places.map((p) => p.booking.how)).size === 1;
  const title = own.title || bookingTitle(places);
  const list = same ? [{ name: places.map((p) => p.short).join(', '), p: places[0] }] : places.map((p) => ({ name: p.name, p }));
  const shot = picture(photos, own);
  return shell(issue, framed('booking', photos[own.photo]), `<div class="body">${adTag(issue)}${heading(title)}
    <ul>${list.map(({ name, p }) => `<li>${places.length > 1 ? `<h3>${esc(name)}</h3>` : ''}<p>${mixed ? `<b>${NEED[p.booking.need]}</b> ` : ''}${sentences(p.booking.how)}</p></li>`).join('')}</ul>
    ${own.pick ? `<p class="pick">${lines(own.pick)}</p>` : ''}${memo(issue)}${shareLine(issue)}</div>${shot}${foot()}`);
}

function wrap(issue, photos) {
  const shot = picture(photos, issue.wrap);
  return shell(issue, framed('wrap', photos[issue.wrap.photo]), `<div class="body">${adTag(issue)}${heading(issue.wrap.title)}${paragraphs(issue.wrap.body)}${memo(issue)}${shareLine(issue)}</div>${shot}${foot()}`);
}

/* 한 곳을 깊게 보여 주는 글(kind: spot). 어느 장이든 사진이 화면을 꽉 채우고 글은 아래 같은 자리에 놓인다 */

const scene = (issue, name, photo, focus, inner, size) => shell(issue, `spot ${name}`, `${photo ? figure(photo, focus) : ''}<div class="telling">${adTag(issue)}${inner}</div>`, size);

// 값이나 시간처럼 한눈에 꽂혀야 하는 줄(cover.key)은 잉크 색으로 훨씬 크게 쓴다
function bigTitle(c) {
  if (!c.key) return `<h1 class="fit" data-min="100" data-lines="${rows(c.title)}">${lines(c.title)}</h1>`;
  return `<h1 class="keyed">${String(c.title).split('\n').map((l) => (l === c.key ? `<b class="key">${esc(l)}</b>` : `<span>${esc(l)}</span>`)).join('')}</h1>`;
}

function opening(issue, photos, { h = H, tall } = {}) {
  const c = issue.cover;
  return scene(issue, `opening${tall ? ' tall' : ''}${c.at === 'top' ? ' top' : ''}`, photos[c.photo], (tall && c.tallFocus) || c.focus, `${bigTitle(c)}${c.sub ? `<p class="sub">${lines(c.sub)}</p>` : ''}`, { h });
}

const roll = (list) => (list ? `<dl class="roll">${list.map(([name, text]) => `<dt>${esc(name)}</dt><dd>${lines(text)}</dd>`).join('')}</dl>` : '');
// 소개 글은 문단이 길어서 글자를 줄이고 사진을 더 어둡게 덮는다
const sceneCard = (issue, photos, s, name = 'scene') => scene(issue, issue.kind === 'intro' || s.long ? `${name} essay` : name, photos[s.photo], s.focus, `${heading(s.title)}${paragraphs(s.body || [])}${roll(s.list)}${name === 'last' ? memo(issue) : ''}${s.end ? shareLine(issue) : ''}`); // end: true는 글을 맺는 장. 보내 달라는 한 줄을 붙인다

// 가격, 시간, 위치는 마지막 장에만 작게 적는다
function visit(issue, photos) {
  const v = issue.visit;
  const p = issue.places[0];
  const of = (f) => (p.card && p.card[f]) || p[f];
  return scene(issue, 'visit', photos[v.photo], v.focus, `${heading(v.title)}${v.key ? `<p class="sum"><b class="key">${esc(v.key)}</b><span>${lines(of('price'))}</span></p>` : ''}<dl>${(v.key ? ['hours', 'where'] : ['price', 'hours', 'where']).map((f) => `<dd>${lines(of(f))}</dd>`).join('')}</dl>${memo(issue)}${v.teaser ? `<p class="share">${lines(v.teaser)}</p>` : issue.share ? shareLine(issue) : ''}`);
}

function spotCards(issue, photos) {
  const [first, last] = issue.kind === 'intro' ? [isOpening(issue) ? opening : cover, ['last', sceneCard(issue, photos, issue.visit, 'last')]] : [opening, ['visit', visit(issue, photos)]];
  const scenes = issue.scenes.map((s) => ['scene', sceneCard(issue, photos, s)]);
  // visit.early면 가는 법을 둘째 장에 먼저 보여 준다
  const rest = issue.visit.early ? [last, ...scenes] : [...scenes, last];
  const list = [['cover', first(issue, photos)], ...rest];
  return list.map(([name, html], i) => ({ name: `${String(i + 1).padStart(2, '0')}-${name}`, html }));
}

function cards(issue, photos = {}) {
  if (['spot', 'intro'].includes(issue.kind)) return spotCards(issue, photos);
  const out = [['cover', cover(issue, photos)], ['why', why(issue, photos)]];
  for (const p of issue.places || []) out.push(['place', placeCard(issue, photos, p)]);
  for (const s of issue.steps || []) out.push(['step', stepCard(issue, photos, s)]);
  if (issue.table) out.push(['table', tableCard(issue, photos)]);
  out.push(issue.kind === 'guide' ? ['wrap', wrap(issue, photos)] : ['booking', booking(issue, photos)]);
  return out.map(([name, html], i) => ({ name: `${String(i + 1).padStart(2, '0')}-${name}`, html }));
}

module.exports = { cards, story, colours, inkName, stops, INKS, glue, esc, W, H, STORY_H };
