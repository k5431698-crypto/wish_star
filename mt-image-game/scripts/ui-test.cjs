// 화면 테스트(Playwright + Chromium, 모바일 크기). 실행: NODE_PATH=$(npm root -g) node scripts/ui-test.cjs (서버가 :3100 에 떠 있어야 함)
const { chromium } = require('playwright');
const BASE = 'http://localhost:3100';
const OUT = '/home/user/wish_star/mt-image-game/test-output/';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (n, ok, d='') => { results.push({n, ok, d}); console.log((ok?'PASS':'FAIL')+'  '+n+(d?'  — '+d:'')); };

(async () => {
  const browser = await chromium.launch();
  // 관리자(MC) 컨텍스트
  const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const mp = await mc.newPage();
  await mp.goto(BASE + '/admin');
  await mp.waitForSelector('input[type=password]');
  await mp.screenshot({ path: OUT + 'ui-admin-login.png' });
  await mp.fill('input[type=password]', 'wrong-pass');
  await mp.click('text=로그인'); await mp.waitForSelector('text=비밀번호가 틀렸어요');
  check('관리자: 틀린 비밀번호 안내', true);
  await mp.fill('input[type=password]', 'test-admin-pw-1234'); await mp.click('text=로그인');
  await mp.waitForSelector('text=투표 시작');
  check('관리자: 로그인 후 대시보드', true);
  // 초기화
  await mp.evaluate(async () => { await fetch('/api/admin/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset-game'})}); await fetch('/api/admin/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset-all-claims'})}); });

  const sizes = [
    { name: 'iphone14', w: 390, h: 844 }, { name: 'iphone-se', w: 375, h: 667 },
    { name: 'iphone-safari-bars', w: 390, h: 664 },   // 사파리 주소창/하단바가 차지한 실제 가시 높이 근처
    { name: 'galaxy-small', w: 360, h: 640 }, { name: 'tiny', w: 320, h: 480 },
  ];
  // 참가자 입장 화면
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await pctx.newPage();
  await p.goto(BASE + '/');
  await p.waitForSelector('text=본인 이름을 선택해주세요');
  await p.screenshot({ path: OUT + 'ui-join.png' });
  const cells = await p.locator('.name-btn').count();
  check('입장 화면: 32명 이름 버튼', cells === 32, String(cells));
  const first = await p.locator('.name-btn').first().innerText();
  check('입장 화면: 가나다순 첫 이름 = 권세연', first === '권세연', first);
  await p.getByRole('button', { name: '김윤배', exact: true }).click();
  await p.waitForSelector('text=김윤배님으로 입장하시겠습니까?');
  await p.screenshot({ path: OUT + 'ui-join-confirm.png' });
  await p.click('text=취소');
  check('입장 확인창 취소 동작', await p.locator('text=입장하시겠습니까').count() === 0);
  await p.getByRole('button', { name: '김윤배', exact: true }).click(); await p.click('text=입장하기');
  await p.waitForSelector('text=김윤배님');
  await p.screenshot({ path: OUT + 'ui-lobby.png' });
  check('입장 후 대기실 표시', true);

  // 같은 이름을 다른 기기로 시도 → 안내
  const p2ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await p2ctx.newPage(); await p2.goto(BASE + '/'); await p2.waitForSelector('text=본인 이름을 선택해주세요');
  await p2.getByRole('button', { name: '김윤배', exact: true }).click();
  await p2.waitForSelector('text=이미 입장했어요');
  check('다른 기기에서 이미 입장한 이름 선택 시 안내', true);

  // 새로고침해도 입장 유지
  await p.reload(); await p.waitForSelector('text=김윤배님');
  check('새로고침 후에도 입장 유지(대기실)', true);

  // MC: 투표 시작 → 참가자 화면 자동 전환
  await mp.click('text=투표 시작');
  await p.waitForSelector('text=ROUND 1', { timeout: 6000 });
  check('MC [투표 시작] → 참가자 폰이 자동으로 투표 화면 전환', true);

  // 여러 화면 크기에서 스크롤 없음 확인
  for (const s of sizes) {
    await p.setViewportSize({ width: s.w, height: s.h }); await sleep(400);
    const m = await p.evaluate(() => {
      const el = document.scrollingElement; const btns = [...document.querySelectorAll('.name-btn')];
      const rects = btns.map(b => b.getBoundingClientRect());
      const bottomBtn = [...document.querySelectorAll('button')].find(b => /투표 확정하기/.test(b.innerText));
      const rb = bottomBtn.getBoundingClientRect();
      return { sh: el.scrollHeight, ih: innerHeight, n: btns.length, minH: Math.min(...rects.map(r => r.height)), minW: Math.min(...rects.map(r => r.width)), voteBtnBottom: rb.bottom, tabs: !!([...document.querySelectorAll('button')].find(b => b.innerText.includes('17~32명'))) };
    });
    const noScroll = m.sh <= m.ih;
    const label = `${s.name} ${s.w}x${s.h}`;
    check(`투표 화면 ${label}: 세로 스크롤 없음`, noScroll, `scrollHeight=${m.sh} innerHeight=${m.ih}`);
    check(`투표 화면 ${label}: 하단 확정 버튼이 화면 안`, m.voteBtnBottom <= m.ih + 0.5, `bottom=${Math.round(m.voteBtnBottom)}`);
    check(`투표 화면 ${label}: 터치 버튼 크기 충분(높이≥44)`, m.minH >= 44, `${m.tabs ? '2페이지 모드' : '32명 한 화면'} 버튼 ${Math.round(m.minW)}x${Math.round(m.minH)} 표시 ${m.n}명`);
    await p.screenshot({ path: OUT + `ui-vote-${s.name}.png` });
  }
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(300);

  // 선택 → 하단 표시 → 변경 → 확정
  await p.getByRole('button', { name: '박유진', exact: true }).click();
  await p.waitForSelector('text=✅ 선택한 사람');
  check('선택 시 하단에 선택한 사람 표시', await p.locator('text=박유진에게 투표 확정하기').count() === 1);
  await p.getByRole('button', { name: '차현철', exact: true }).click();
  check('확정 전 다른 사람으로 변경 가능', await p.locator('text=차현철에게 투표 확정하기').count() === 1);
  check('선택 버튼에 selected 스타일(밝은 보라+체크)', await p.locator('.name-btn.selected').count() === 1);
  await p.screenshot({ path: OUT + 'ui-vote-selected.png' });
  await p.click('text=차현철에게 투표 확정하기');
  await p.waitForSelector('text=투표 완료!');
  check('서버 저장 후 [투표 완료!] 표시', true);
  await p.screenshot({ path: OUT + 'ui-voted.png' });
  await p.reload(); await p.waitForSelector('text=투표 완료!');
  check('투표 완료 후 새로고침해도 유지', true);
  check('진행 상황 표시(현재 1 / 32명)', await p.locator('text=현재 1 / 32명 투표 완료').count() === 1);

  // 나머지 31명은 API 로 동시에 투표시킨다 (실제 화면 검증은 위 참가자 1명 + 아래 관찰)
  const info = await mp.evaluate(async () => (await (await fetch('/api/admin/state')).json()));
  await mp.waitForSelector('text=아직 투표 안 한 사람 (31명)', { timeout: 6000 }); check('MC 화면: 미투표자 이름 목록(31명)', true);
  await mp.screenshot({ path: OUT + 'ui-admin-voting.png', fullPage: true });
  await mp.click('text=투표 마감'); await mp.waitForSelector('text=지금 마감하면 1표로 계산해요');
  check('MC: 전원 미투표 상태에서 마감 시 확인창(1표 기준 안내)', true);
  await mp.screenshot({ path: OUT + 'ui-admin-confirm-close.png' });
  await mp.click('.modal >> text=확인');
  await p.waitForSelector('text=투표가 마감됐어요');
  check('MC 마감 → 참가자 화면 "투표 마감 / 결과 발표를 기다려주세요"', await p.locator('text=결과 발표를 기다려주세요').count() === 1);
  await mp.waitForSelector('text=결과 공개하기');
  await mp.click('text=결과 공개하기');
  // 카운트다운
  await p.waitForSelector('text=ROUND 1 결과 발표!', { timeout: 5000 });
  const tsStart = Date.now();
  await p.screenshot({ path: OUT + 'ui-reveal-countdown.png' });
  const digits = new Set();
  for (let i = 0; i < 24; i++) { const t = await p.locator('.gold-glow').first().innerText().catch(() => ''); if (/^[123]$/.test(t.trim())) digits.add(t.trim()); await sleep(200); }
  check('3초 카운트다운 숫자 3,2,1 모두 표시', digits.size === 3, [...digits].join(','));
  await p.waitForSelector('text=오늘의 1등', { timeout: 6000 });
  await sleep(600);
  await p.screenshot({ path: OUT + 'ui-reveal-winner.png' });
  check('1등 이름·표수 표시(차현철 1표 / 총 1표)', (await p.innerText('body')).includes('차현철') && (await p.innerText('body')).includes('1표'));
  check('이 단계에서는 투표자 명단 아직 비공개', await p.locator('text=/선택한 사람들 \\(\\d+명\\)/').count() === 0);
  await p.waitForSelector('text=/선택한 사람들 \\(\\d+명\\)/', { timeout: 8000 });
  await sleep(500);
  await p.screenshot({ path: OUT + 'ui-reveal-voters.png' });
  check('3초 뒤 자동으로 1등에게 투표한 사람 공개(김윤배)', (await p.innerText('body')).includes('김윤배'));
  await p.reload(); await p.waitForSelector('text=/선택한 사람들 \\(\\d+명\\)/');
  check('결과 화면 새로고침해도 유지', (await p.innerText('body')).includes('김윤배'));
  await mp.click('text=다음 라운드 시작');
  await p.waitForSelector('text=ROUND 2', { timeout: 6000 });
  check('MC [다음 라운드] → 참가자 폰이 새 투표 화면으로 전환(재로그인 없음)', true);

  // 연결 끊김 처리
  await pctx.setOffline(true); await p.waitForSelector('text=연결 확인 중', { timeout: 15000 });
  check('오프라인 → "연결 확인 중" 배너', true);
  await p.screenshot({ path: OUT + 'ui-offline.png' });
  await pctx.setOffline(false); await p.waitForSelector('text=연결 확인 중', { state: 'detached', timeout: 15000 });
  check('연결 복구 → 자동 재연결, 배너 사라짐', true);

  await mp.evaluate(async () => { await fetch('/api/admin/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset-game'})}); await fetch('/api/admin/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset-all-claims'})}); });
  await browser.close();
  const fail = results.filter(r => !r.ok).length;
  require('fs').writeFileSync(OUT + 'ui-results.md', ['# UI 테스트 결과 (Chromium, 모바일 뷰포트)','',...results.map(r=>`- ${r.ok?'✅':'❌'} ${r.n}${r.d?` (${r.d})`:''}`),'',`통과 ${results.length-fail} / ${results.length}`].join('\n'));
  console.log(`\n통과 ${results.length-fail} / ${results.length}`); process.exit(fail?1:0);
})().catch(e => { console.error('중단', e); process.exit(2); });
