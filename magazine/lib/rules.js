// 발행 전 검사. errors가 하나라도 있으면 내보내지 않는다.
const clock = require('./clock');
const plan = require('./plan');
const { LAYOUTS, coverPhotos, layoutOf, problem, used } = require('./photos');
const { INKS, inkName } = require('./cards');
const { voice } = require('./voice');

const FRESH_DAYS = 14;
const MAX_CARDS = 10;
const MAX_TAGS = 5; // 인스타그램이 2025년 12월부터 게시물당 5개로 제한
const MAX_AD_SHARE = 0.2;
const REPEAT_DAYS = 30;
const FULL_WIDTH = 1080; // 화면을 채우는 표지에 쓸 사진의 가장 작은 폭

const BAIT = [/댓글(에|로|창에)?[^.\n]{0,20}(남기|달아|적어|써)/, /팔로우(하면|하시면|해야|한 분)/, /(DM|디엠)[^.\n]{0,8}(주|보내|문의)/i, /(저장|공유|좋아요)하(면|시면)[^.\n]{0,12}(드려|보내)/];
const HYPE = ['인생', '핫플', '역대급', '무조건', '꼭 가', '미쳤', '미친', '최고의', '유일한', '대박', '강추'];
// 어디서나 보는 홍보 문구. 장면이나 숫자로 바꿔 쓴다
const DULL = [/만나 ?(보세요|볼 수)/, /특별한 (경험|시간|하루|순간)/, /단순한 [^.\n]{1,20} 아니라/, /놓치지 마세요/, /지금 바로/, /[—–]/];
const FEEL = /조용(하|해|한)|분위기(가|도)? ?(좋|있)|아늑|편안|(의자|자리|좌석)[가도] 편|맛있|친절/;
const TITLE_LINE = 7; // 표지 제목 한 줄의 글자 수(띄어쓰기 포함). 넘으면 글자가 작아진다
const TITLE_LINES = 3;
const HOOK = 60;
const PAID = /협찬|제공받|원고료|초대받|유료 ?광고/;

const DAY_MS = 86400000;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

function cardCount(issue) {
  if (['spot', 'intro'].includes(issue.kind)) return 2 + (issue.scenes || []).length; // 표지, 장면, 가는 법
  const body = issue.kind === 'guide' ? (issue.steps || []).length : (issue.places || []).length;
  return 2 + body + (issue.table ? 1 : 0) + 1; // 표지, 추천 이유, 본문, 표, 예약 방법(또는 정리)
}

// 독자가 보게 될 글자만 모은다. 출처 주소처럼 화면에 안 나오는 값은 뺀다.
function readerText(node, key = '') {
  if (typeof node === 'string') return ['url', 'checked', 'id', 'date', 'expires', 'from', 'until', 'closed', 'type', 'kind', 'category', 'photo', 'photos', 'focus', 'focuses', 'tallFocus', 'at', 'light', 'dark', 'ink', 'layout', 'face', 'ground', 'icon'].includes(key) ? [] : [node];
  if (Array.isArray(node)) return node.flatMap((x) => readerText(x, key));
  if (node && typeof node === 'object') return Object.entries(node).flatMap(([k, v]) => (k === 'sponsor' || k === 'sources' ? [] : readerText(v, k)));
  return [];
}

function wrongWeekdays(text, issueDate) {
  const out = [];
  const year = Number(issueDate.slice(0, 4));
  for (const m of text.matchAll(/(\d{1,2})월 ?(\d{1,2})일 ?\(([월화수목금토일])\)/g)) {
    const iso = (y) => `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    // 발행일에 가장 가까운 해로 본다 (12월 글에 나온 1월은 다음 해)
    const date = [year - 1, year, year + 1].map(iso).sort((a, b) => Math.abs(daysBetween(issueDate, a)) - Math.abs(daysBetween(issueDate, b)))[0];
    const real = clock.weekday(date);
    if (real !== m[3]) out.push(`"${m[0]}": ${m[1]}월 ${m[2]}일은 ${real}요일이에요`);
  }
  return out;
}

const CARD_LINE = 24; // 장소 카드의 가격·위치 한 줄에 들어가는 글자 수
const NEXT_MAX = 18; // 표지의 둘째 장 물음

function checkPlace(p, issue, errors, warnings) {
  const at = p.name || '이름 없는 곳';
  for (const f of ['name', 'short', 'what', 'reason', 'price', 'hours', 'where']) if (!String(p[f] || '').trim()) errors.push(`${at}: ${f} 정보가 비었어요`);
  for (const [f, label] of [['price', '가격'], ['where', '위치']]) {
    if ([...String((p.card && p.card[f]) || p[f] || '')].length > CARD_LINE) errors.push(`${at}: 장소 카드에 싣기엔 ${label} 말이 길어요. card.${f}에 핵심만 ${CARD_LINE}자 안으로 적으세요`);
  }
  if (!p.booking || !String(p.booking.how || '').trim() || !/^https:\/\//.test(p.booking.url || '')) errors.push(`${at}: 예약 방법과 https 주소가 필요해요`);
  else if (!['none', 'optional', 'required'].includes(p.booking.need)) errors.push(`${at}: 예약 구분은 none, optional, required 중 하나예요`);

  const evenings = p.evenings || [];
  const badDay = evenings.flatMap((e) => e.days || []).find((d) => !clock.DAYS.includes(d));
  if (badDay) errors.push(`${at}: 요일은 월·화·수·목·금·토·일로 적어요 (${badDay})`);
  else if (!evenings.some((e) => clock.judge(e).ok)) {
    const why = evenings.length ? clock.judge(evenings[0]).why : '저녁 운영 시간이 없어요';
    errors.push(`${at}: 7시에 출발하면 갈 수 없어요. ${why}`);
  }

  const dates = [p.from, p.until, ...(p.closed || [])].filter((d) => d != null && d !== '공휴일');
  if (dates.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d))) errors.push(`${at}: from, until, closed의 날짜는 2027-01-14처럼 적어요`);
  else if (p.from && p.until && p.from > p.until) errors.push(`${at}: 시작일이 종료일보다 늦어요`);
  else if (p.until && p.until < issue.date) errors.push(`${at}: 발행일 전에 끝나요 (${p.until})`);

  const sources = p.sources || [];
  if (!sources.length) errors.push(`${at}: 출처가 없어요`);
  for (const s of sources) {
    if (!/^https:\/\//.test(s.url || '')) errors.push(`${at}: 출처 주소는 https로 시작해야 해요`);
    const age = daysBetween(s.checked, issue.date);
    if (!(age <= FRESH_DAYS)) errors.push(`${at}: 확인한 지 ${FRESH_DAYS}일이 넘었어요 (${s.checked})`);
  }
  if (sources.length && !sources.some((s) => s.how === 'page')) warnings.push(`${at}: 검색으로만 확인했어요. 공식 페이지를 직접 열어 보세요`);
}

// 한 곳을 장면으로 보여 주는 글
function checkSpot(issue, errors) {
  if (issue.kind === 'spot' && (issue.places || []).length !== 1) errors.push('장면으로 보여 주는 글(spot)에는 한 곳만 실어요');
  if ((issue.scenes || []).length < 2) errors.push('장면이 두 장은 있어야 해요 (scenes)');
  for (const [i, s] of (issue.scenes || []).entries()) if (!s.title || !s.photo) errors.push(`${i + 1}번째 장면에 제목이나 사진이 없어요. 그 안을 찍은 사진이 있는 것만 장면으로 만드세요`);
  if (!issue.visit || !issue.visit.title || !issue.visit.photo) errors.push('가는 법 카드에 제목과 사진이 필요해요 (visit)');
}

// 피드에서 바로 옆에 놓이는 앞뒤 글
function neighbours(issue, others) {
  const line = others.filter((o) => o.id !== issue.id && !o.hold);
  const before = line.filter((o) => o.date < issue.date).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const after = line.filter((o) => o.date >= issue.date).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  return [before, after].filter(Boolean);
}

// 같은 틀로 찍어 낸 것처럼 보이지 않게, 옆 글과 표지 짜임과 색을 다르게 한다
function checkLook(issue, others, errors, warnings) {
  const c = issue.cover || {};
  if (c.layout && !LAYOUTS.includes(c.layout)) { errors.push(`없는 짜임이에요 (${c.layout}). ${LAYOUTS.join(', ')} 가운데 하나를 고르세요`); return; }
  if (c.at && !['top', 'bottom', 'left', 'right'].includes(c.at)) errors.push(`cover.at은 top, bottom, left, right 가운데 하나예요 (${c.at})`);
  if (issue.ink && !INKS[issue.ink]) errors.push(`없는 색이에요 (${issue.ink}). ${Object.keys(INKS).join(', ')} 가운데 하나를 고르세요`);
  if (c.layout === 'sheet' && ![2, 3].includes(coverPhotos(issue).length)) errors.push('사진을 나눠 싣는 표지(sheet)에는 사진이 두세 장 필요해요');
  // full은 가로 제목과 세로 제목이, page는 글자 자리가 다르면 다른 짜임으로 본다
  const look = (i) => { const [l, { at = 'bottom' }] = [layoutOf(i.cover), i.cover || {}]; return l === 'page' ? `page ${at}` : l === 'full' && /left|right/.test(at) ? 'full 세로' : l; };
  const [mine, near] = [look(issue), neighbours(issue, others)];
  const twin = near.find((o) => look(o) === mine);
  if (twin) warnings.push(`옆 글과 표지 짜임이 같아요 (${mine}, ${twin.date}). cover.layout이나 cover.at을 바꾸세요`);
  const tint = near.find((o) => inkName(o) === inkName(issue));
  if (tint) warnings.push(`옆 글과 색이 같아요 (${inkName(issue)}, ${tint.date}). ink를 바꾸세요`);
  const words = others.filter((o) => o.date < issue.date).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 4).filter((o) => layoutOf(o.cover) === 'word');
  if (mine === 'word' && words.length > 1) warnings.push('글자만 있는 표지가 잦아요. 이번에는 사진을 쓰세요');
}

function checkPhotos(issue, others, shots, errors, warnings) {
  for (const { name, where, at } of used(issue)) {
    const p = shots[name];
    const spot = where === 'cover' ? '표지' : at;
    if (!p) { errors.push(`${spot}: 사진첩에 없는 사진이에요 (${name})`); continue; }
    const bad = problem(p, where, Boolean(issue.sponsor));
    if (bad) errors.push(`${spot}: ${bad}`);
    if ((where === 'place' || (where === 'scene' && issue.kind !== 'intro')) && p.kind !== 'place') errors.push(`${spot}: 장소 칸에는 그곳을 찍은 사진만 써요 (${name}). 없으면 빼면 이름이 크게 나와요`);
  }
  const cover = coverPhotos(issue);
  if (layoutOf(issue.cover) === 'full' && cover.some((n) => shots[n] && shots[n].width < FULL_WIDTH)) errors.push(`표지: 화면을 채우기엔 사진이 작아요 (${cover[0]}). cover.layout을 page로 바꾸거나 다른 사진을 고르세요`);
  const again = others.find((o) => Math.abs(daysBetween(o.date, issue.date)) <= REPEAT_DAYS && coverPhotos(o).some((n) => cover.includes(n)));
  if (again) warnings.push(`표지 사진을 ${again.date} 글에서도 썼어요 (${cover.join(', ')})`);
  const mood = (i) => layoutOf(i.cover) !== 'word' && coverPhotos(i).some((n) => shots[n] && shots[n].kind === 'mood');
  const beside = neighbours(issue, others).find(mood);
  if (beside && mood(issue)) warnings.push(`참고 사진 표지가 이어져요 (${beside.date}). 하나는 실제로 그곳을 찍은 사진이나 글자만 있는 표지로 바꾸세요`);
}

// shots는 사진첩(photos.json). 주지 않으면 사진은 검사하지 않는다
function check(issue, all = [], shots = null) {
  const errors = [];
  const warnings = [];
  const others = all.filter((i) => i.id !== issue.id);

  if (!['spot', 'intro', 'places', 'guide'].includes(issue.kind)) errors.push(`kind는 spot, intro, places, guide 가운데 하나예요 (${issue.kind})`);
  if (!plan.CATEGORIES[issue.category]) errors.push(`없는 분야예요 (${issue.category})`);
  if (!issue.cover || !issue.cover.title) errors.push('표지 제목이 없어요');
  if (!['spot', 'intro'].includes(issue.kind) && (!issue.why || !issue.why.title || !(issue.why.body || []).length)) errors.push('추천 이유가 없어요');
  if (!issue.caption || !issue.caption.hook) errors.push('캡션 첫 줄이 없어요');

  if (issue.category !== 'intro') {
    const should = plan.categoryFor(issue.date);
    if (should !== issue.category) errors.push(`${issue.date}은 ${clock.weekday(issue.date)}요일이라 ${should ? plan.CATEGORIES[should].label : '발행이 없는 날'} 칸이에요`);
  }
  if (issue.expires && issue.expires < issue.date) errors.push(`발행일에 이미 유효 기간이 지났어요 (${issue.expires})`);

  if (['spot', 'intro'].includes(issue.kind)) checkSpot(issue, errors);
  if (issue.kind === 'guide') {
    if (!(issue.steps || []).length) errors.push('활용법 글에는 단계가 필요해요');
    if (!issue.wrap || !issue.wrap.title) errors.push('활용법 글에는 정리 카드가 필요해요');
  } else if (issue.kind !== 'intro') {
    if (!(issue.places || []).length) errors.push('소개할 곳이 없어요');
    for (const p of issue.places || []) checkPlace(p, issue, errors, warnings);
  }

  if (!['guide', 'intro'].includes(issue.kind) && plan.HOLIDAYS[issue.date]) warnings.push(`발행일이 공휴일이에요 (${plan.HOLIDAYS[issue.date]}). 그날 문을 여는지 확인하세요`);

  checkLook(issue, others, errors, warnings);
  if (shots) checkPhotos(issue, others, shots, errors, warnings);
  const said = voice(issue, others);
  errors.push(...said.errors);
  warnings.push(...said.warnings);

  const n = cardCount(issue);
  if (n > MAX_CARDS) errors.push(`카드가 ${n}장이에요. ${MAX_CARDS}장까지만 만들어요`);
  if (((issue.caption && issue.caption.tags) || []).length > MAX_TAGS) errors.push(`해시태그는 ${MAX_TAGS}개까지예요`);

  const { title: headline = '', key: bigLine } = issue.cover || {};
  if (bigLine && !String(headline).split('\n').includes(bigLine)) errors.push(`cover.key "${bigLine}"는 표지 제목의 한 줄과 똑같아야 해요`);

  const teaser = (issue.cover || {}).next;
  if (!teaser && ['spot', 'intro'].includes(issue.kind)) { /* 표지 사진과 제목이 다음 장을 부른다 */ } else if (!teaser) warnings.push('표지에 둘째 장이 궁금해지는 한 줄이 없어요 (cover.next)');
  else if ([...teaser].length > NEXT_MAX) errors.push(`cover.next는 ${NEXT_MAX}자 안으로 적어요`);

  const text = readerText(issue).join('\n');
  for (const re of BAIT) {
    const m = re.exec(text);
    if (m) errors.push(`댓글·팔로우 유도 문구가 있어요: "${m[0]}"`);
  }
  for (const w of HYPE) if (text.includes(w)) errors.push(`부풀린 말이 있어요: "${w}"`);
  if (/AI/.test(text)) errors.push('"AI"라는 글자를 아직 쓰지 않아요. 챗GPT처럼 이름으로 쓰거나 다른 말로 바꾸세요');
  for (const re of DULL) {
    const m = re.exec(text);
    if (m) errors.push(`흔한 문구가 있어요: "${m[0]}". 장면이나 숫자로 바꿔 쓰세요`);
  }
  const feel = FEEL.exec(text);
  if (feel) warnings.push(`가 보지 않으면 알 수 없는 말이 있어요: "${feel[0]}". 공식 안내에 적힌 사실이 아니면 빼세요`);
  const title = ((issue.cover && issue.cover.title) || '').split('\n');
  if (title.length > TITLE_LINES || title.some((l) => l.length > TITLE_LINE)) warnings.push(`표지 제목은 두세 줄, 한 줄에 ${TITLE_LINE}글자 안쪽일 때 가장 눈에 띄어요`);
  if (((issue.caption && issue.caption.hook) || '').length > HOOK) warnings.push(`캡션 첫 줄이 ${HOOK}글자를 넘어요. 피드에서 잘리니 결론부터 짧게 적으세요`);
  if (!issue.sponsor && PAID.test(text)) errors.push(`대가를 받았다는 말이 있는데 광고로 표시하지 않았어요: "${PAID.exec(text)[0]}"`);
  if (issue.sponsor) {
    const share = plan.adShare([...others, issue], issue.date);
    if (share > MAX_AD_SHARE) errors.push(`최근 20편 중 광고가 ${Math.round(share * 100)}%예요. 20%까지만 실어요`);
  }
  errors.push(...wrongWeekdays(text, issue.date));

  for (const p of issue.places || []) {
    const again = others.find((o) => (o.places || []).some((q) => q.name === p.name) && Math.abs(daysBetween(o.date, issue.date)) <= REPEAT_DAYS);
    if (again) warnings.push(`${p.name}: ${again.date} 글에서 이미 소개했어요`);
  }
  return { errors, warnings };
}

module.exports = { check, cardCount, MAX_CARDS };
