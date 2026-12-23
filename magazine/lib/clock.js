// 매거진의 약속: "저녁 7시에 나와도 되는 곳만 싣는다"를 계산하는 곳.
// 7시 출발, 이동 30분, 7시 30분 도착을 기준으로 삼는다.

const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
const LEAVE = 19 * 60;
const ARRIVE = 19 * 60 + 30;
const MIN_STAY = 60; // 들어가서 최소 1시간은 머물 수 있어야 한다
const SEAT_TIME = 10; // 공연·수업은 도착하고 10분은 있어야 자리에 앉는다

function toMin(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) throw new Error(`시각은 "19:30"처럼 씁니다: ${hhmm}`);
  const min = Number(m[1]) * 60 + Number(m[2]);
  return min < 6 * 60 ? min + 24 * 60 : min; // 새벽은 전날 밤의 연장으로 본다
}

function toClock(min) {
  const m = min % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function say(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const hour = h % 12 || 12;
  return `${h < 6 ? '밤 ' : ''}${hour}시${m ? ` ${m}분` : ''}`;
}

function span(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h && `${h}시간`, m && `${m}분`].filter(Boolean).join(' ');
}

function judge(e) {
  if (e.type === 'show') {
    const start = toMin(e.start);
    const end = e.end ? toMin(e.end) : start + e.minutes;
    if (start < ARRIVE + SEAT_TIME) return { ok: false, why: `${say(e.start)}에 시작해서 7시에 나오면 늦어요` };
    return { ok: true, start, end, stay: end - start };
  }
  const close = toMin(e.close);
  const stay = close - ARRIVE;
  if (e.lastEntry && toMin(e.lastEntry) < ARRIVE) return { ok: false, why: `입장 마감이 ${say(e.lastEntry)}라 늦어요` };
  if (stay < MIN_STAY) return { ok: false, why: stay > 0 ? `도착하면 ${span(stay)}밖에 못 머물러요` : '도착하기 전에 닫아요' };
  return { ok: true, start: ARRIVE, end: close, stay };
}

function best(place) {
  const open = place.evenings.filter((e) => judge(e).ok);
  open.sort((a, b) => judge(b).stay - judge(a).stay);
  return open[0] || null;
}

function week(place) {
  const row = Object.fromEntries(DAYS.map((d) => [d, '']));
  for (const e of place.evenings) {
    if (!judge(e).ok) continue;
    for (const d of e.days) row[d] = say(e.type === 'show' ? e.start : e.close);
  }
  return row;
}

function segments(e) {
  const j = judge(e);
  const out = [{ kind: 'move', from: LEAVE, to: ARRIVE }];
  if (e.type === 'show') {
    if (j.start > ARRIVE) out.push({ kind: 'slack', from: ARRIVE, to: j.start });
    out.push({ kind: 'show', from: j.start, to: j.end });
  } else {
    out.push({ kind: 'stay', from: ARRIVE, to: j.end });
  }
  return out;
}

function dayText(days) {
  const at = days.map((d) => DAYS.indexOf(d)).sort((a, b) => a - b);
  const text = at.map((i) => DAYS[i]).join('');
  if (text === DAYS.join('')) return '매일';
  if (text === '월화수목금') return '평일';
  const run = at.length > 2 && at.every((v, i) => i === 0 || v === at[i - 1] + 1);
  return `${run ? `${DAYS[at[0]]}~${DAYS[at[at.length - 1]]}` : at.map((i) => DAYS[i]).join('·')}요일`;
}

function weekday(date) {
  const [y, m, d] = date.split('-').map(Number);
  return DAYS[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
}

module.exports = { DAYS, LEAVE, ARRIVE, toMin, toClock, say, span, judge, best, week, segments, dayText, weekday };
