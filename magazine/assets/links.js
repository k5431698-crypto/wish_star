{
const posts = [...document.querySelectorAll('.post')];
const folded = new Map(posts.map((p) => [p, !p.open]));
const none = document.getElementById('none');
const holiday = document.getElementById('holiday');
const kst = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(ms);
const letter = (date) => '일월화수목금토'[new Date(`${date}T00:00:00Z`).getUTCDay()];
const week = [0, 1, 2, 3, 4, 5, 6].map((n) => kst(Date.now() + n * 864e5));
let pick = ''; // 고른 날짜. 비어 있으면 전체

const hours = new Map([...document.querySelectorAll('.time')].map((t) => [t, t.innerHTML]));

// 고른 날 저녁에 갈 수 있으면 그날 시간을 알려 주는 문장, 없으면 빈 값
function evening(li) {
  const { from, until, closed = '' } = li.dataset;
  if (from > pick || until < pick || closed.split(' ').includes(pick)) return '';
  return JSON.parse(li.dataset.when)[letter(pick)] || '';
}

function show() {
  for (const p of posts) {
    let any = !pick;
    for (const li of p.querySelectorAll('.stops li')) {
      const time = li.querySelector('.time');
      const text = pick && evening(li);
      li.hidden = pick && !text;
      if (pick) time.textContent = text;
      else time.innerHTML = hours.get(time);
      any ||= !li.hidden;
    }
    p.hidden = !any || Date.now() < Date.parse(p.dataset.at);
    if (pick) p.open = true;
  }
  holiday.hidden = !HOLIDAYS[pick];
  holiday.textContent = `${pick && +pick.slice(5, 7)}월 ${pick && +pick.slice(8)}일은 공휴일이에요 (${HOLIDAYS[pick]}). 쉬거나 시간이 다를 수 있으니 공식 페이지를 먼저 봐 주세요.`;
  none.hidden = posts.some((p) => !p.hidden);
  none.textContent = pick ? `${+pick.slice(8)}일 저녁에 갈 수 있는 곳은 아직 없어요.` : '첫 글이 올라오면 여기에 모아 둘게요.';
}

const days = document.getElementById('days');
days.innerHTML = ['', ...week].map((d, n) => `<button type="button" data-day="${d}" aria-pressed="${!d}"><i></i><span>${!d ? '전체' : n === 1 ? '오늘' : letter(d)}</span><span>${d && +d.slice(8)}</span></button>`).join('');
days.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  pick = b.dataset.day;
  for (const x of days.children) x.setAttribute('aria-pressed', x === b);
  if (!pick) for (const p of posts) p.open = !folded.get(p);
  show();
});

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  const pre = document.getElementById(b.dataset.copy);
  try {
    await navigator.clipboard.writeText(pre.textContent);
    b.textContent = '복사했어요';
  } catch {
    getSelection().selectAllChildren(pre); // 복사가 막힌 브라우저에서는 글을 골라 준다
    b.textContent = '글을 길게 눌러 복사해 주세요';
  }
  setTimeout(() => { b.textContent = '프롬프트 복사'; }, 2500);
});

// 스토리 링크에서 글 하나를 바로 열 때: 주소 끝에 #글 이름
function jump() {
  const p = posts.find((x) => x.id === decodeURIComponent(location.hash.slice(1)));
  if (p && !p.hidden) { p.open = true; p.scrollIntoView(); }
}
show();
jump();
addEventListener('hashchange', jump);
setInterval(show, 60000); // 열어 둔 채 5시 40분이 지나도 새 글이 나타난다
}
