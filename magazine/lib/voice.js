// 말투 검사. 기계가 찍어 낸 글에서 자주 보이는 버릇을 찾는다.
// errors는 언제나 다른 말로 바꿀 수 있는 것, warnings는 읽어 보고 판단할 것.
const DAY_MS = 86400000;
const NEAR_DAYS = 60;

const STOCK = [
  /다양한|다채로운|색다른|완벽한|매력적|매력을|풍부한|풍성한|감성적|힐링|소중한|잊지 못할|여유로운|알찬/, // 어디에나 붙는 꾸밈말
  /선사(해|합|하)|자리매김|만끽|어우러|거듭나|한껏|물씬/,
  /여러분|함께(해요|하세요|해 보세요)|응원(해|합)|되(셨|었)?길 바라|도움이 되/, // 인사와 맺음말
  /(소개|정리|준비|안내)(할게요|해 ?드|했어요|했습니다|해 ?봤)|알아(볼게요|보겠|봅시다)|살펴(볼게요|보겠|봅시다)|하나씩 볼/, // 하겠다는 말
];
const STIFF = [/[을를] 통해/, /에 의해/, /의 경우/, /에 대한|에 대해/, /가지고 있(어요|습니다|는)/, /에 있어서/, /(또한|따라서|더불어|나아가|뿐만 아니라)/, /것(입니다|이에요|이죠)/];
const CAN = 4; // "수 있어요"가 이보다 많으면 글이 늘어진다
const COMMAS = 4;

const plain = (s) => String(s || '').replace(/〈[^〉]*〉/g, '〈〉').replace(/\n/g, ' ');
const sentences = (s) => plain(s).split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter(Boolean);
const flat = (s) => plain(s).replace(/\s+/g, ' ').trim();

// 편집자가 쓴 문단만 모은다. 가격, 시간, 예약 방법 같은 사실과 프롬프트는 뺀다
function prose(issue) {
  const c = issue.caption || {};
  return [
    ...((issue.why || {}).body || []), ...(issue.places || []).flatMap((p) => [p.what, p.reason]),
    ...(issue.steps || []).flatMap((s) => s.body || []), (issue.table || {}).note, ...((issue.wrap || {}).body || []),
    ...(issue.scenes || []).flatMap((s) => [...(s.body || []), ...(s.list || []).map((l) => l[1])]), ...((issue.visit || {}).body || []), (issue.booking || {}).pick, (issue.cover || {}).sub, c.hook, ...String(c.body || '').split(/\n\s*\n/),
  ].filter(Boolean).map(flat);
}
const titles = (issue) => [(issue.cover || {}).title, (issue.why || {}).title, (issue.booking || {}).title, (issue.table || {}).title, ...(issue.steps || []).map((s) => s.title), ...(issue.scenes || []).map((s) => s.title), (issue.visit || {}).title].filter(Boolean).map(flat);

const dayName = (d) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
const ending = (s) => (s.replace(/[^가-힣]+$/, '').match(/[가-힣]{2,3}$/) || [''])[0];

function rhythm(blocks) {
  for (const b of blocks) {
    const ends = sentences(b).map(ending);
    const at = ends.findIndex((e, i) => i > 1 && e && e === ends[i - 1] && e === ends[i - 2]);
    if (at > 0) return `"${ends[at]}"로 끝나는 문장이 세 번 이어져요. 하나는 다르게 끝내세요: "${b.slice(0, 30)}"`;
  }
  return null;
}

function voice(issue, others = []) {
  const [errors, warnings] = [[], []];
  const blocks = prose(issue);
  const text = [...blocks, ...titles(issue)].join('\n');
  for (const re of STOCK) {
    const m = re.exec(text);
    if (m) errors.push(`기계가 쓴 티가 나는 말이 있어요: "${m[0]}". 빼거나 그곳에만 맞는 사실로 바꾸세요`);
  }
  const emoji = /\p{Extended_Pictographic}/u.exec(text);
  if (emoji) errors.push(`이모지는 쓰지 않아요: ${emoji[0]}`);
  for (const re of STIFF) {
    const m = re.exec(text);
    if (m) warnings.push(`번역한 말투가 있어요: "${m[0]}". 말하듯이 바꾸세요`);
  }
  const same = rhythm(blocks);
  if (same) warnings.push(same);
  const can = (text.match(/수 있/g) || []).length;
  if (can > CAN) warnings.push(`"수 있"이 ${can}번 나와요. 그냥 "~해요"로 끝내도 되는 문장을 고르세요`);
  const commas = (text.match(/(고|며|지만|면서|아서|어서|워서|라서|니까|는데|면),/g) || []).length;
  if (commas > COMMAS) warnings.push(`이어 주는 말 뒤에 쉼표가 ${commas}번 나와요. 쉼표를 빼거나 문장을 나누세요`);

  const close = others.filter((o) => o.id !== issue.id && Math.abs(Date.parse(o.date) - Date.parse(issue.date)) <= NEAR_DAYS * DAY_MS);
  for (const [mine, theirs, what] of [[blocks.flatMap(sentences), (o) => prose(o).flatMap(sentences), '문장'], [titles(issue), titles, '제목']]) {
    const long = mine.filter((s) => s.length >= (what === '문장' ? 14 : 5));
    for (const o of close) {
      const hit = long.find((s) => theirs(o).includes(s));
      if (hit) { warnings.push(`${dayName(o.date)} 글과 같은 ${what}이 있어요: "${hit}"`); break; }
    }
  }
  if ((issue.places || []).length > 1) {
    const own = issue.booking || {};
    if (!own.title) warnings.push('예약 카드 제목이 없어요. 이 글에만 맞는 말로 booking.title을 적으세요');
    if (!own.pick) warnings.push('하나만 간다면 어디인지 고르지 않았어요. booking.pick에 고른 곳과 까닭을 적으세요');
  }
  return { errors, warnings };
}

module.exports = { voice };
