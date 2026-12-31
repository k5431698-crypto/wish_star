// 편집실 페이지가 읽을 글 묶음. 카드 그림 주소, 캡션, 사실 확인 목록을 한 번에 담는다.
const { caption, altTexts, NEED } = require('./caption');
const { cards, colours } = require('./cards');
const { CATEGORIES, EPOCH, addDays, slots } = require('./plan');
const { weekday } = require('./clock');
const { check } = require('./rules');
const { used, label, licence } = require('./photos');

const KEEP = 30; // 이 날 수가 지난 글은 편집실에서 그림을 빼고 제목만 남긴다
const flat = (s) => String(s || '').replace(/\n/g, ' ');

function deskPost(issue, files, all = [issue], shots = {}) {
  const at = (f) => `img/${issue.id}/${f}`;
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
    tone: colours(issue, shots),
    images: files.filter((f) => f !== 'story.jpg').map(at),
    story: issue.story === false ? null : at('story.jpg'), // story: false면 스토리 그림을 편집실에 올리지 않는다
    alts: altTexts(issue, shots),
    caption: caption(issue, shots),
    facts: (issue.places || []).map((p) => ({
      name: p.name,
      lines: [['가격', p.price], ['시간', p.hours], ['위치', p.where], ['예약', `${NEED[p.booking.need]}. ${flat(p.booking.how)}`], ...(p.caution ? [['주의', flat(p.caution)]] : [])],
      sources: p.sources.map((s) => ({ label: s.label, url: s.url })),
      checked: p.sources.map((s) => s.checked).sort()[0],
      official: p.sources.some((s) => s.how === 'page'),
    })),
    prompts: (issue.steps || []).filter((s) => s.prompt).map((s) => ({ title: flat(s.title), text: s.prompt })),
    photos: [...new Set(used(issue).map((u) => u.name))].filter((name) => shots[name]).map((name) => { // 한 사진을 두 자리에 써도 확인은 한 번만 한다
      const p = shots[name], spots = used(issue).filter((u) => u.name === name).map((u) => u.at);
      return { where: [...new Set(spots)].join(', '), text: label(p), shows: p.shows, place: p.kind === 'place', url: p.source || null, terms: licence(p.licence).link };
    }),
    warnings: check(issue, all, shots).warnings,
  };
}

// 편집실에 올릴 묶음. ids를 주면 그 글의 그림만, 빈 목록이면 글자만 새로 올린다.
// photos는 { list 지금 사진첩, known 편집실에서 받은 사진첩 }. 달라진 것만 올린다.
function bundle(all, today, ids = all.map((i) => i.id), { list = {}, known = list } = {}) {
  const edge = addDays(today, -KEEP);
  const names = (i) => [...cards(i).map((c) => `${c.name}.jpg`), ...(i.story === false ? [] : ['story.jpg'])];
  const paths = (i) => names(i).map((f) => `img/${i.id}/${f}`);
  const fresh = all.filter((i) => i.date >= edge);
  const past = all.filter((i) => i.date < edge);
  const kept = new Set(Object.values(known).map((p) => p.sha));
  const album = JSON.stringify(list) === JSON.stringify(known) ? [] : ['photos.json', ...Object.values(list).filter((p) => !kept.has(p.sha)).map((p) => `photo/${p.file}`)];
  return {
    data: {
      made: today,
      slots: slots(today < EPOCH ? EPOCH : today, 20),
      posts: fresh.map((i) => deskPost(i, names(i), all, list)),
      old: past.map((i) => ({ id: i.id, date: i.date, weekday: weekday(i.date), category: i.category, title: flat(i.cover.title) })),
    },
    files: ['posts.json', 'issues.json', ...album, ...fresh.filter((i) => ids.includes(i.id)).flatMap(paths)],
    remove: past.filter((i) => i.date >= addDays(edge, -14)).flatMap(paths),
  };
}

module.exports = { deskPost, bundle };
