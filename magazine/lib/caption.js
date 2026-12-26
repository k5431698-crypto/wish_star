// 카드와 같은 정보로 캡션과 대체 텍스트를 만든다. 사실은 issue.json 한 곳에만 적는다.
const clock = require('./clock');
const { credits } = require('./photos');

const NEED = { none: '예약 없이', optional: '예약 권장', required: '예약 필수' };
const first = (s) => s.replace(/\n/g, ' ').match(/^.*?[.!?](?= |$)|^.*$/)[0];

function lastChecked(issue) {
  const dates = (issue.places || []).flatMap((p) => p.sources.map((s) => s.checked)).sort();
  return dates.length ? dates[0] : null; // 가장 오래된 확인일을 밝힌다
}

function caption(issue, shots = {}) {
  const out = [];
  if (issue.sponsor) out.push(`[광고] ${issue.sponsor.name}의 유료 광고입니다.`, '');
  out.push(issue.caption.hook, '');
  if (issue.caption.body) out.push(issue.caption.body, '');

  // 핵심만 적는다. 주소는 눌리지 않고 글은 복사되지 않아서 링크 모음(lib/links.js)으로 안내한다
  (issue.places || []).forEach((p, i) => {
    const { need, how } = p.booking;
    out.push(`${issue.kind === 'spot' ? '' : `${i + 1}. `}${p.name}, ${p.what}`, (issue.kind !== 'spot' && p.card && p.card.price) || p.price, p.hours, p.where, ...(need === 'none' ? [] : [`${NEED[need]}. ${how}`]), ...(p.caution ? [first(p.caution)] : []), '');
  });
  for (const s of issue.steps || []) if (s.prompt) out.push(`[${s.title}]`, s.prompt, '');

  // 사진 찍은 사람은 링크 모음이 모두 밝힌다. 이용 조건을 지키려면 어디에 있는지는 알려야 한다
  const owed = credits(issue, shots).some((c) => !['Adobe Stock', '직접 찍음'].includes(c.licence));
  const there = [(issue.places || []).length && '안내 페이지', (issue.steps || []).some((s) => s.prompt) && '붙여 넣을 글', owed && '사진 출처'].filter(Boolean);
  const checked = lastChecked(issue);
  const tail = [checked && `${+checked.slice(5, 7)}월 ${+checked.slice(8)}일에 확인했어요.`, there.length && `${there.join('와 ').replace('글와', '글과')}${there.at(-1).endsWith('글') ? '은' : '는'} 프로필 링크에 있어요.`].filter(Boolean).join(' ');
  if (tail) out.push(tail, '');
  out.push((issue.caption.tags || []).map((t) => `#${t}`).join(' '));
  return out.join('\n').trim();
}

function spotAlts(issue, shots) {
  const flat = (s) => String(s || '').replace(/\s*\n\s*/g, ' ');
  const seen = (x) => (shots[x.photo] ? ` 사진: ${shots[x.photo].shows}.` : '');
  const [c, p, ad] = [issue.cover, (issue.places || [])[0], issue.sponsor ? '광고. ' : ''];
  return [`${ad}표지. ${flat(c.title)}. ${flat(c.sub)}.${seen(c)}`,
    ...issue.scenes.map((s) => `${flat(s.title)}. ${[...(s.body || []), ...(s.list || []).map((l) => l.join(': '))].map(flat).join(' ')}${seen(s)}`),
    `${flat(issue.visit.title)}. ${p ? `가격 ${flat(p.price)}. 시간 ${flat(p.hours)}. 위치 ${flat(p.where)}.` : (issue.visit.body || []).map(flat).join(' ')}${seen(issue.visit)}`];
}

function altTexts(issue, shots = {}) {
  if (['spot', 'intro'].includes(issue.kind)) return spotAlts(issue, shots);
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

module.exports = { caption, altTexts, lastChecked, NEED };
