// 편집실 페이지가 읽을 글 묶음. 카드 그림 주소, 캡션, 사실 확인 목록을 한 번에 담는다.
const { caption, altTexts, NEED } = require('./caption');
const { CATEGORIES } = require('./plan');
const { weekday } = require('./clock');
const { check } = require('./rules');

function deskPost(issue, files, all = [issue]) {
  const at = (f) => `img/${issue.id}/${f}`;
  const flat = (s) => String(s || '').replace(/\n/g, ' ');
  return {
    id: issue.id,
    date: issue.date,
    weekday: weekday(issue.date),
    category: issue.category,
    label: CATEGORIES[issue.category].label,
    title: flat(issue.cover.title),
    sub: flat(issue.cover.sub),
    expires: issue.expires || null,
    sponsor: issue.sponsor ? issue.sponsor.name : null,
    images: files.filter((f) => f !== 'story.png').map(at),
    story: at('story.png'),
    alts: altTexts(issue),
    caption: caption(issue),
    facts: (issue.places || []).map((p) => ({
      name: p.name,
      lines: [['가격', p.price], ['시간', p.hours], ['위치', p.where], ['예약', `${NEED[p.booking.need]}. ${flat(p.booking.how)}`], ...(p.caution ? [['주의', flat(p.caution)]] : [])],
      sources: p.sources.map((s) => ({ label: s.label, url: s.url })),
      checked: p.sources.map((s) => s.checked).sort()[0],
      official: p.sources.some((s) => s.how === 'page'),
    })),
    prompts: (issue.steps || []).filter((s) => s.prompt).map((s) => ({ title: flat(s.title), text: s.prompt })),
    warnings: check(issue, all).warnings,
  };
}

module.exports = { deskPost };
