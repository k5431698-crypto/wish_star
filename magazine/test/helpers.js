// 검사를 통과하는 가장 작은 글. 테스트마다 필요한 부분만 바꿔 쓴다.
const clone = (x) => JSON.parse(JSON.stringify(x));

const place = {
  name: '가나 미술관', short: '가나', icon: 'frame', what: '빛을 모으는 사람들',
  reason: '작품이 열두 점뿐이라 한 시간이면 충분해요.',
  price: '무료', hours: '수 10:00~21:00, 입장 마감 20:00', where: '시청역 1번 출구에서 걸어서 5분',
  evenings: [{ days: ['수'], type: 'open', lastEntry: '20:00', close: '21:00' }],
  booking: { need: 'none', how: '예약 없이 바로 들어가요', url: 'https://example.org/visit' },
  sources: [{ label: '가나 미술관', url: 'https://example.org/visit', checked: '2026-12-27', how: 'page' }],
};

const base = {
  id: '900-sample', kind: 'places', category: 'exhibit', date: '2026-12-28', expires: '2027-01-31', sponsor: null,
  cover: { title: '8시에 가도\n들어갈 수 있는 전시', sub: '수요일만 기억하세요' },
  why: { title: '대부분 6시에 닫거든요', body: ['퇴근하고 갈 수 있는 곳만 남겼어요.'] },
  places: [place],
  caption: { hook: '퇴근 후에도 문을 여는 미술관이 있어요.', body: '수요일 저녁을 비워 두세요.', tags: ['퇴근후', '서울전시'] },
};

module.exports = {
  // 값이 undefined인 칸은 지운다 (활용법 글에는 장소가 없다)
  issue: (patch = {}) => clone({ ...base, ...patch }),
  place: (patch = {}) => clone({ ...place, ...patch }),
};
