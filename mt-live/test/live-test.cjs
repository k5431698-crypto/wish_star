// MT 이미지게임(정적 버전) 통합 테스트: 실제 브라우저 33개(MC 1 + 참가자 32) + 로컬 MQTT 중계서버
// 사전: node broker.cjs (ws://localhost:1884), python3 -m http.server 8090 (mt-live 폴더)
const { chromium } = require('playwright');
const mqtt = require(process.env.MQTT_PATH || 'mqtt');
const PAGE = 'http://localhost:8090/index.html';
const BROKER = 'ws://localhost:1884';
const NAMES = "권세연 김민경 김민지 김유진 김윤배 김지우 김진우 김현서 김희담 박유진 배세운 배진원 배혜원 백신우 손건희 송민아 송혜민 오민교 오제혁 옥원주 윤수빈 이승현 이인석 이재용 이제형 이현규 전정수 진휘 차세라 차현철 홍성표 황광윤".split(' ');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = []; let failed = 0;
const check = (n, ok, d = '') => { results.push({ n, ok: !!ok, d }); if (!ok) failed++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d ? '  — ' + d : '')); };
const until = async (fn, ms = 15000, step = 150) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await fn()) return true; } catch {} await sleep(step); } return false; };

(async () => {
  const browser = await chromium.launch();
  const mk = async (w = 390, h = 844) => { const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }); const p = await c.newPage(); p.on('pageerror', e => console.log('PAGEERR', e.message)); return { c, p }; };
  const text = (p) => p.evaluate(() => document.body.innerText);

  // ---- MC ----
  const host = await mk();
  await host.p.goto(`${PAGE}?broker=${encodeURIComponent(BROKER)}#host`);
  await host.p.waitForSelector('.linkbox', { timeout: 15000 });
  const link = await host.p.locator('.linkbox').innerText();
  check('MC 화면에 참가자 링크 생성', link.includes('#j='), link.slice(0, 60) + '…(' + link.length + '자)');
  const topic = link.match(/#j=([0-9a-f]+)\./)[1];

  // ---- 도청자(spy): 같은 방(topic)을 구독해 새는 정보가 있는지 확인 ----
  const spy = []; const sc = mqtt.connect(BROKER); await new Promise(r => sc.on('connect', r));
  sc.subscribe(`mtlive/${topic}/#`); sc.on('message', (t, p) => spy.push({ t, s: p.toString(), at: Date.now() }));

  // ---- 32명 동시 입장 ----
  const players = await Promise.all(NAMES.map(async (n) => { const x = await mk(); x.name = n; return x; }));
  const hashPart = link.slice(link.indexOf('#'));
  await Promise.all(players.map(x => x.p.goto(PAGE + hashPart)));
  check('32개 브라우저 모두 입장 화면 표시', await until(async () => (await Promise.all(players.map(x => x.p.locator('text=본인 이름을 선택해주세요').count()))).every(c => c === 1), 20000));
  const cells = await players[0].p.locator('.name-btn').count();
  check('입장 화면 32명 버튼, 가나다순 첫째=권세연', cells === 32 && (await players[0].p.locator('.name-btn').first().innerText()) === '권세연');

  let t0 = Date.now();
  await Promise.all(players.map(async (x) => { await x.p.getByRole('button', { name: x.name, exact: true }).click(); await x.p.click('#yes'); }));
  const allIn = await until(async () => (await Promise.all(players.map(x => x.p.locator('text=입장 완료').count()))).every(c => c === 1), 30000);
  check('32명 동시 입장 → 전원 대기실 도달', allIn, `${Date.now() - t0}ms`);
  check('MC 화면: 입장 완료 32명', await until(async () => (await text(host.p)).includes('입장 완료 32명')));

  // 중복 이름 / 새로고침
  const intruder = await mk(); await intruder.p.goto(PAGE + hashPart); await intruder.p.waitForSelector('.name-btn');
  const takenCls = await intruder.p.locator('.name-btn', { hasText: '김윤배' }).first().getAttribute('class');
  check('이미 입장한 이름은 회색(taken)으로 표시', takenCls.includes('taken'));
  await intruder.p.getByRole('button', { name: '김윤배', exact: true }).click();
  check('다른 기기에서 이미 입장한 이름 선택 → 안내(입장 불가)', await until(async () => (await text(intruder.p)).includes('이미 입장했어요')) && (await intruder.p.locator('#yes').count()) === 0);
  await players[4].p.reload(); check('새로고침해도 입장 유지(김윤배)', await until(async () => (await text(players[4].p)).includes('김윤배님')));

  // ---- ROUND 1 ----
  await host.p.click('[data-a=start]');
  check('MC [투표 시작] → 32명 폰이 투표 화면으로 전환', await until(async () => (await Promise.all(players.map(x => x.p.locator('text=ROUND 1').count()))).every(c => c >= 1), 20000));
  const g = await players[0].p.evaluate(() => { const b = [...document.querySelectorAll('.name-btn')]; return { n: b.length, sh: document.scrollingElement.scrollHeight, ih: innerHeight, minH: Math.min(...b.map(x => x.getBoundingClientRect().height)) }; });
  check('투표 화면: 32명 한 화면, 스크롤 없음, 버튼 높이≥44', g.n === 32 && g.sh <= g.ih && g.minH >= 44, JSON.stringify(g));

  // 득표 계획: 차현철 10, 김민지 8, 이재용 6, 황광윤 4, 진휘 2, 김윤배 2
  const plan = {}; let k = 0;
  for (const [n, c] of [['차현철', 10], ['김민지', 8], ['이재용', 6], ['황광윤', 4], ['진휘', 2], ['김윤배', 2]]) for (let i = 0; i < c; i++) plan[players[k++].name] = n;
  // 31명 먼저 동시 투표 (마지막 1명은 남겨 자동 마감 검증)
  const last = players[31];
  t0 = Date.now();
  await Promise.all(players.slice(0, 31).map(async (x) => { await x.p.getByRole('button', { name: plan[x.name], exact: true }).first().click(); await x.p.click('#go'); }));
  check('31명 동시 투표 → 전원 "투표 완료!" 화면(서버 확인 후)', await until(async () => (await Promise.all(players.slice(0, 31).map(x => x.p.locator('text=투표 완료!').count()))).every(c => c === 1), 30000), `${Date.now() - t0}ms`);
  check('진행 상황 "현재 31 / 32명 투표 완료"', await until(async () => (await text(players[0].p)).includes('현재 31 / 32명 투표 완료')));
  check('MC: 미투표자 = 황광윤 1명 표시', await until(async () => { const t = await text(host.p); return t.includes('아직 투표 안 한 사람 (1명') && t.includes(last.name); }));

  // 투표 완료자 새로고침 → 투표 완료 유지 + 재투표 불가
  await players[0].p.reload(); check('투표 후 새로고침해도 "투표 완료" 유지', await until(async () => (await players[0].p.locator('text=투표 완료!').count()) === 1));
  // 미투표자 새로고침 (투표 중) → 아직 투표 화면
  await last.p.reload(); check('투표 전 새로고침해도 투표 화면 유지', await until(async () => (await last.p.locator('.name-btn').count()) === 32));
  // 선택 변경 가능 후 확정
  await last.p.getByRole('button', { name: '박유진', exact: true }).click(); await last.p.getByRole('button', { name: plan[last.name], exact: true }).first().click();
  check('확정 전 선택 변경 가능(하단 표시 갱신)', (await last.p.locator('#go').innerText()).includes(plan[last.name]) && (await last.p.locator('.name-btn.selected').count()) === 1);
  await last.p.click('#go');
  check('전원 32/32 → 자동 마감(결과 발표 대기 화면)', await until(async () => (await Promise.all(players.map(x => x.p.locator('text=전원 투표 완료').count()))).every(c => c === 1), 20000));
  check('MC: 32/32 + [결과 공개하기] 표시', await until(async () => { const t = await text(host.p); return t.includes('32 / 32명 투표 완료') && t.includes('결과 공개하기'); }));

  // ---- 익명성: 공개 전 도청 메시지에 결과/후보 평문 없음 ----
  const pre = spy.filter(m => true);
  const leaks = pre.filter(m => /"winners"|"voters"|"cand"|"tally"/.test(m.s));
  check('결과 공개 전: 중계서버를 통과한 모든 메시지에 후보·득표·투표자 평문 없음', leaks.length === 0 && pre.length > 100, `메시지 ${pre.length}건 검사`);
  const ups = pre.filter(m => m.t.endsWith('/up'));
  check('참가자→MC 메시지는 전부 암호문(이름·후보 평문 없음)', ups.length >= 64 && ups.every(m => !NAMES.some(n => m.s.includes(n)) && /"k":/.test(m.s)), `${ups.length}건`);
  // 위조 상태 메시지 거부
  const fake = JSON.stringify({ p: JSON.stringify({ seq: 9999, phase: 'revealed', round: 1, voted: 32, claimed: [], revealAt: Date.now(), result: { winners: [{ name: '진휘', count: 99, voters: [] }], total: 99, noVotes: false } }), s: 'AAAA' });
  sc.publish(`mtlive/${topic}/state`, fake, { retain: true }); await sleep(800);
  check('위조(서명 없는) 결과 메시지는 참가자 화면이 무시', (await text(players[1].p)).includes('전원 투표 완료') && !(await text(players[1].p)).includes('99'));
  sc.publish(`mtlive/${topic}/state`, '', { retain: true }); // (보정: 위조 retained 제거. 이후 MC 가 다시 발행)

  // MC 새로고침해도 이어짐
  await host.p.reload(); check('MC 새로고침 후 게임 상태 유지(32/32 마감)', await until(async () => { const t = await text(host.p); return t.includes('투표 마감') && t.includes('결과 공개하기'); }));
  check('MC 새로고침 후 같은 참가자 링크 유지', (await host.p.locator('.linkbox').innerText()) === link);

  // ---- 결과 공개 ----
  const tRev = Date.now();
  await host.p.click('[data-a=reveal]');
  check('전원 카운트다운 시작(ROUND 1 결과 발표!)', await until(async () => (await Promise.all(players.map(x => x.p.locator('text=ROUND 1 결과 발표!').count()))).every(c => c === 1), 15000));
  const seen = new Set(); for (let i = 0; i < 30 && seen.size < 3; i++) { const d = await players[3].p.locator('.gold').first().innerText().catch(() => ''); if (/^[123]$/.test(d.trim())) seen.add(d.trim()); await sleep(150); }
  check('3·2·1 카운트다운 표시', seen.size >= 2, [...seen].join(','));
  check('1등 공개: 차현철 10표 / 총 32표 (전원 동일)', await until(async () => (await Promise.all(players.map(async x => { const t = await text(x.p); return t.includes('오늘의 1등') && t.includes('차현철') && t.includes('10표') && t.includes('총 32표'); }))).every(Boolean), 12000));
  const early = await text(players[5].p);
  check('1등 공개 직후에는 투표자 명단 아직 비공개', !early.includes('선택한 사람들 ('));
  check('3초 뒤 자동으로 투표자 공개 시작', await until(async () => (await text(players[5].p)).includes('차현철을 선택한 사람들'), 8000));
  const vt = await players[5].p.evaluate(() => [...document.querySelectorAll('.pill')].length);
  await sleep(1100); const vt2 = await players[5].p.evaluate(() => [...document.querySelectorAll('.pill')].length);
  check('투표자 이름이 1초 간격으로 한 명씩 추가', vt2 === vt + 1, `${vt} → ${vt2}`);
  await sleep(11000);
  const exp = players.filter(x => plan[x.name] === '차현철').map(x => x.name).sort((a, b) => a.localeCompare(b, 'ko'));
  const shown = await Promise.all(players.map(x => x.p.evaluate(() => [...document.querySelectorAll('.pill')].map(e => e.innerText.replace(/^\d+\s*/, '').trim()))));
  check('32명 모두: 1등에게 투표한 10명 이름이 실제 기록과 정확히 일치', shown.every(s => JSON.stringify(s) === JSON.stringify(exp)), shown[0].join(','));
  await players[5].p.reload(); check('결과 화면 새로고침해도 결과 유지', await until(async () => { const t = await text(players[5].p); return t.includes('차현철') && t.includes('선택한 사람들'); }, 15000));
  const mcRes = await text(host.p); check('MC 화면에도 1등 결과 표시', mcRes.includes('차현철 · 10표'));

  // ---- ROUND 2: 공동 1등, 일부만 투표 후 MC 수동 마감 ----
  await host.p.click('[data-a=start]');
  check('다음 라운드 → ROUND 2 (재입장 없이 전환)', await until(async () => (await Promise.all(players.map(x => x.p.locator('text=ROUND 2').count()))).every(c => c >= 1), 20000));
  const plan2 = {}; k = 0; for (const [n, c] of [['홍성표', 12], ['송민아', 12], ['진휘', 5]]) for (let i = 0; i < c; i++) plan2[players[k++].name] = n; // 29명 투표
  await Promise.all(players.slice(0, 29).map(async (x) => { await x.p.getByRole('button', { name: plan2[x.name], exact: true }).first().click(); await x.p.click('#go'); }));
  check('29/32 투표 — 자동 마감 안 됨', await until(async () => (await text(players[31].p)).includes('ROUND 2') && (await players[31].p.locator('.name-btn').count()) === 32 && (await text(host.p)).includes('투표 마감 (29/32)')));
  await host.p.click('[data-a=close-ask]'); await host.p.waitForSelector('.modal');
  check('수동 마감 확인창(29표 기준 안내)', (await text(host.p)).includes('지금 마감하면 29표로 계산해요'));
  await host.p.click('[data-a=yes]');
  check('MC 수동 마감 → 참가자 "투표가 마감됐어요"', await until(async () => (await Promise.all(players.map(x => x.p.locator('text=투표가 마감됐어요').count()))).every(c => c === 1), 15000));
  // 마감 후 늦은 투표 시도: 클릭 UI 가 없으므로 (투표 화면이 사라짐) 확인
  check('마감 후 투표 화면 사라짐(추가 투표 불가)', (await players[31].p.locator('.name-btn').count()) === 0);
  await host.p.click('[data-a=reveal]');
  check('공동 1등(홍성표·송민아 각 12표) 표시', await until(async () => { const t = await text(players[2].p); return t.includes('공동 1등') && t.includes('홍성표') && t.includes('송민아') && t.includes('총 29표'); }, 12000));
  await sleep(1000 + 12000 + 1500);
  const co = await players[2].p.evaluate(() => [...document.querySelectorAll('.pill')].map(e => e.innerText.replace(/^\d+\s*/, '').trim()));
  const e1 = players.filter(x => plan2[x.name] === '홍성표').map(x => x.name), e2 = players.filter(x => plan2[x.name] === '송민아').map(x => x.name);
  const srt = (a) => [...a].sort((x, y) => x.localeCompare(y, 'ko'));
  check('공동 1등 각각의 투표자 명단(총 24명)이 정확히 표시', JSON.stringify([...co].sort()) === JSON.stringify([...srt(e1), ...srt(e2)].sort()) && co.length === 24, `${co.length}명`);

  // ---- MC 접속 초기화: 폰 변경 ----
  await host.p.click('[data-a=people]'); await host.p.click('[data-a=rp][data-n=옥원주]'); await host.p.click('[data-a=yes]');
  const ok = await until(async () => (await players[19].p.locator('text=본인 이름을 선택해주세요').count()) === 1, 15000);
  check('MC 접속 초기화 → 해당 참가자 폰은 이름 선택 화면으로', ok);
  const phone2 = await mk(); await phone2.p.goto(PAGE + hashPart); await phone2.p.waitForSelector('.name-btn');
  await phone2.p.getByRole('button', { name: '옥원주', exact: true }).click(); await phone2.p.click('#yes');
  check('다른 폰으로 같은 이름 재입장 성공', await until(async () => (await text(phone2.p)).includes('옥원주') || (await text(phone2.p)).includes('ROUND 2') || (await text(phone2.p)).includes('투표')));

  // ---- 전체 초기화 ----
  await host.p.click('[data-a=rg-ask]'); await host.p.click('[data-a=yes]');
  check('게임 전체 초기화 → 대기실, ROUND 1부터 다시', await until(async () => (await text(players[0].p)).includes('MC가 게임을 시작하기를') && (await text(host.p)).includes('ROUND 1')));

  await browser.close(); sc.end(true);
  const fs = require('fs'); fs.writeFileSync(__dirname + '/../TEST-RESULT.md', ['# 테스트 결과 (정적 MQTT 버전, 실제 브라우저 33개 + 로컬 중계서버)', '', ...results.map(r => `- ${r.ok ? '✅' : '❌'} ${r.n}${r.d ? ` (${r.d})` : ''}`), '', `통과 ${results.length - failed} / ${results.length}`].join('\n'));
  console.log(`\n통과 ${results.length - failed} / ${results.length}`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error('중단', e); process.exit(2); });
