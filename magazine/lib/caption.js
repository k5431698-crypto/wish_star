// 카드와 같은 정보로 캡션과 대체 텍스트를 만든다. 사실은 issue.json 한 곳에만 적는다.
const clock = require('./clock');
const { credits, maker } = require('./photos');

const NEED = { none: '예약 없이', optional: '예약 권장', required: '예약 필수' };
const shortUrl = (u) => u.replace(/^https:\/\/(www\.|m\.)?/, '').replace(/\/$/, '');

function lastChecked(issue) {
  const dates = (issue.places || []).flatMap((p) => p.sources.map((s) => s.checked)).sort();
  return dates.length ? dates[0].replaceAll('-', '.') : null; // 가장 오래된 확인일을 밝힌다
}

function caption(issue, shots = {}) {
  const out = [];
  if (issue.sponsor) out.push(`[광고] ${issue.sponsor.name}의 유료 광고입니다.`, '');
  out.push(issue.caption.hook, '');
  if (issue.caption.body) out.push(issue.caption.body, '');

  (issue.places || []).forEach((p, i) => {
    out.push(`${i + 1}. ${p.name} | ${p.what}`, `가격 ${p.price}`, `시간 ${p.hours}`, `위치 ${p.where}`, ...(p.caution ? [`주의 ${p.caution.replace(/\n/g, ' ')}`] : []), `${NEED[p.booking.need]} · ${p.booking.how}`, shortUrl(p.booking.url), '');
  });
  for (const s of issue.steps || []) if (s.prompt) out.push(`[${s.title}]`, s.prompt, '');

  // 캡션의 주소는 눌리지 않고 글은 복사되지 않아서 링크 모음(lib/links.js)으로 안내한다
  // 예약할 곳이 하나도 없으면 링크 모음과 같은 말(안내 페이지)을 쓴다
  if ((issue.places || []).length) out.push(`${issue.places.every((p) => p.booking.need === 'none') ? '안내' : '예약'} 페이지는 프로필 링크에서 바로 열 수 있어요.`, '');
  if ((issue.steps || []).some((s) => s.prompt)) out.push('붙여 넣을 글은 프로필 링크에서 복사할 수 있어요.', '');

  const checked = lastChecked(issue);
  if (checked) out.push(`저녁 7시 출발, 이동 30분으로 계산했어요. ${checked}에 확인한 정보라 가기 전에 공식 페이지를 한 번 더 봐 주세요.`, '');
  // 사진 찍은 사람과 이용 조건은 한 줄로. 무엇을 찍었는지와 원본 주소는 링크 모음이 보여 준다
  const shown = credits(issue, shots);
  const line = (label, list) => (list.length ? `${label} ${list.map(maker).join(' · ')}` : '');
  const own = [line('사진', shown.filter((c) => c.kind !== 'mood')), line('참고 사진', shown.filter((c) => c.kind === 'mood'))].filter(Boolean).join(' / ');
  if (own) out.push(own, '');
  out.push((issue.caption.tags || []).map((t) => `#${t}`).join(' '));
  return out.join('\n').trim();
}

function altTexts(issue, shots = {}) {
  const flat = (s) => String(s).replace(/\s*\n\s*/g, ' ');
  const ad = issue.sponsor ? '광고. ' : '';
  const seen = (x) => (shots[x.photo] ? ` 사진: ${shots[x.photo].shows}.` : '');
  const out = [`${ad}표지. ${flat(issue.cover.title)}. ${flat(issue.cover.sub || '')}.${issue.cover.next ? ` ${flat(issue.cover.next)}` : ''}${seen(issue.cover)}`, `${flat(issue.why.title)}. ${issue.why.body.map(flat).join(' ')}${seen(issue.why)}`];
  for (const p of issue.places || []) {
    const e = clock.best(p);
    const j = e && clock.judge(e);
    out.push(`${p.name}, ${p.what}. ${p.reason} 가격 ${p.price}. 시간 ${p.hours}. 위치 ${p.where}.${j ? ` 7시에 출발하면 ${clock.span(j.stay)} 이용할 수 있어요.` : ''}${seen(p)}`);
  }
  for (const s of issue.steps || []) out.push(`${s.title}. ${(s.body || []).map(flat).join(' ')}${s.prompt ? ` 프롬프트: ${flat(s.prompt)}` : ''}${seen(s)}`);
  if (issue.table) out.push(`${issue.table.title}. ${issue.table.rows.map((r) => r.join(' ')).join('. ')}`);
  if (issue.kind === 'guide') out.push(`${flat(issue.wrap.title)}. ${issue.wrap.body.map(flat).join(' ')}`);
  else out.push(`예약 방법. ${issue.places.map((p) => `${p.name}: ${NEED[p.booking.need]}, ${p.booking.how}`).join(' ')}`);
  return out;
}

module.exports = { caption, altTexts, shortUrl, lastChecked, NEED };
