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
    if (category && !taken.has(d)) out.push({ date: d, weekday: weekday(d), category });
  }
  return out;
}

// 최근 20편 가운데 광고가 차지하는 비중. until을 주면 그날까지의 20편만 본다.
function adShare(issues, until) {
  const recent = issues
    .filter((i) => i.category !== 'intro' && (!until || i.date <= until))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 20);
  return recent.length ? recent.filter((i) => i.sponsor).length / recent.length : 0;
}

module.exports = { DAYS, EPOCH, CATEGORIES, addDays, categoryFor, slots, nextOpen, adShare };
