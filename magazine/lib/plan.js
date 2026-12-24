// 요일마다 다루는 분야를 정해 둔 편성표.
// 4주(20편)를 채우면 전시·공연·팝업 40%, 취미·체험 25%, 공간·문화 20%, 생활·AI 15%가 된다.
const { DAYS, weekday } = require('./clock');

const EPOCH = '2026-12-28'; // 1주 차 월요일

const CATEGORIES = {
  exhibit: { label: '전시·공연·팝업', share: 0.4 },
  hobby: { label: '취미·체험', share: 0.25 },
  space: { label: '공간·문화', share: 0.2 },
  ai: { label: '생활·AI', share: 0.15 },
  intro: { label: '소개', share: 0 },
};

// 우주항공청이 발표한 2027년 공휴일. 다음 해 날짜는 해마다 6월 말에 나온다
const HOLIDAYS = {
  '2027-01-01': '새해 첫날',
  '2027-02-06': '설 연휴', '2027-02-07': '설날', '2027-02-08': '설 연휴', '2027-02-09': '설 연휴 대체공휴일',
  '2027-03-01': '삼일절',
  '2027-05-01': '노동절', '2027-05-03': '노동절 대체공휴일',
  '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일',
  '2027-07-17': '제헌절', '2027-07-19': '제헌절 대체공휴일',
  '2027-08-15': '광복절', '2027-08-16': '광복절 대체공휴일',
  '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴',
  '2027-10-03': '개천절', '2027-10-04': '개천절 대체공휴일',
  '2027-10-09': '한글날', '2027-10-11': '한글날 대체공휴일',
  '2027-12-25': '크리스마스', '2027-12-27': '크리스마스 대체공휴일',
};

const DAY_MS = 86400000;
const ms = (date) => Date.parse(`${date}T00:00:00Z`);
const addDays = (date, n) => new Date(ms(date) + n * DAY_MS).toISOString().slice(0, 10);

function categoryFor(date) {
  const day = weekday(date);
  if (day === '토' || day === '일') return null;
  if (day === '월' || day === '수') return 'exhibit';
  if (day === '화') return 'hobby';
  if (day === '목') return 'space';
  const weekNo = Math.floor((ms(date) - ms(EPOCH)) / DAY_MS / 7);
  return ((weekNo % 4) + 4) % 4 === 3 ? 'hobby' : 'ai'; // 넷째 주 금요일은 취미·체험
}

function slots(from, n) {
  const out = [];
  for (let d = from; out.length < n; d = addDays(d, 1)) {
    const category = categoryFor(d);
    if (category) out.push({ date: d, weekday: weekday(d), category });
  }
  return out;
}

function nextOpen(issues, from, n) {
  const taken = new Set(issues.filter((i) => i.category !== 'intro').map((i) => i.date));
  const out = [];
  for (let d = from; out.length < n; d = addDays(d, 1)) {
    const category = categoryFor(d);
    if (category && !taken.has(d)) out.push({ date: d, weekday: weekday(d), category, holiday: HOLIDAYS[d] });
  }
  return out;
}

// 날짜가 지난 글을 앞으로 미룬다. 순서는 지키고, 날짜가 안 지난 글은 되도록 그대로 둔다.
// done 그대로 둘 글(올렸거나 확인을 마친 글), held 보류한 글(같은 분야의 맨 뒤로). late는 새 날짜 전에 유효 기간이 끝나는 글
function reflow(issues, { today, done = [], held = [] }) {
  const start = today < EPOCH ? EPOCH : today;
  const taken = new Set(issues.filter((i) => done.includes(i.id) && i.category !== 'intro').map((i) => i.date));
  const last = {};
  const moves = [];
  const late = [];
  const put = (i, from) => {
    if (!CATEGORIES[i.category]) throw new Error(`없는 분야예요: ${i.id} (${i.category})`);
    const intro = i.category === 'intro';
    let d = i.date >= from ? i.date : from;
    while (intro ? !categoryFor(d) : taken.has(d) || categoryFor(d) !== i.category) d = addDays(d, 1);
    if (i.expires && i.expires < d) { late.push(i.id); return; }
    if (!intro) { taken.add(d); last[i.category] = d; }
    if (d !== i.date) moves.push({ id: i.id, from: i.date, to: d });
  };
  const waiting = issues.filter((i) => !done.includes(i.id)).sort((a, b) => (a.date + a.id < b.date + b.id ? -1 : 1));
  for (const i of waiting.filter((x) => !held.includes(x.id))) put(i, start);
  for (const i of waiting.filter((x) => held.includes(x.id))) put(i, last[i.category] ? addDays(last[i.category], 1) : start);
  return { moves, late };
}

// 최근 20편 가운데 광고가 차지하는 비중. until을 주면 그날까지의 20편만 본다.
function adShare(issues, until) {
  const recent = issues
    .filter((i) => i.category !== 'intro' && (!until || i.date <= until))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 20);
  return recent.length ? recent.filter((i) => i.sponsor).length / recent.length : 0;
}

// 피드에서 나란히 보이는 글. 앞의 세 편, 이 글, 뒤의 두 편
function around(issue, issues) {
  const line = issues.filter((i) => i.id === issue.id || !i.hold).sort((a, b) => (a.date + a.id < b.date + b.id ? -1 : 1));
  const at = line.findIndex((i) => i.id === issue.id);
  return line.slice(Math.max(0, at - 3), at + 3);
}

module.exports = { DAYS, EPOCH, CATEGORIES, HOLIDAYS, addDays, categoryFor, slots, nextOpen, reflow, adShare, around };
