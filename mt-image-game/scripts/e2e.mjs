// 통합 테스트: 실제로 떠 있는 서버(BASE)와 DB 에 32명 가상 참가자가 동시에 요청을 보낸다.
// 실행: BASE=http://localhost:3100 ADMIN_PASSWORD=... node scripts/e2e.mjs
import { writeFileSync, mkdirSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3100";
const ADMIN_PW = process.env.ADMIN_PASSWORD || "test-admin-pw-1234";
const results = [];
let failed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, cond, detail = "") {
  results.push({ name, ok: !!cond, detail });
  if (!cond) failed++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
}

class Client {
  constructor(label = "") { this.jar = {}; this.label = label; }
  cookieHeader() { return Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; "); }
  async req(path, { method = "GET", body, headers = {} } = {}) {
    const r = await fetch(BASE + path, {
      method, redirect: "manual",
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), cookie: this.cookieHeader(), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    this.lastSetCookie = r.headers.getSetCookie?.() ?? [];
    for (const c of this.lastSetCookie) {
      const [kv] = c.split(";"); const i = kv.indexOf("=");
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (/Max-Age=0/i.test(c) || v === "") delete this.jar[k]; else this.jar[k] = v;
    }
    let json = null; const text = await r.text();
    try { json = JSON.parse(text); } catch {}
    return { status: r.status, json, text, headers: r.headers };
  }
  join(id) { return this.req("/api/join", { method: "POST", body: { participantId: id } }); }
  state() { return this.req("/api/state"); }
  vote(id) { return this.req("/api/vote", { method: "POST", body: { candidateId: id } }); }
}
const admin = new Client("admin");
const A = (action, extra = {}) => admin.req("/api/admin/action", { method: "POST", body: { action, ...extra } });

(async () => {
  // ---------- 준비: 게임/접속 초기화 ----------
  let r = await admin.req("/api/admin/login", { method: "POST", body: { password: ADMIN_PW } });
  check("관리자 로그인(올바른 비밀번호)", r.status === 200);
  const sc = admin.lastSetCookie.find((c) => c.startsWith("mt_admin="));
  check("관리자 쿠키 HttpOnly + SameSite=Strict", /HttpOnly/i.test(sc) && /SameSite=Strict/i.test(sc), sc?.replace(/mt_admin=[^;]+/, "mt_admin=<값>"));
  const sc2 = new Client(); await sc2.req("/api/admin/login", { method: "POST", body: { password: ADMIN_PW }, headers: { "x-forwarded-proto": "https" } });
  check("HTTPS 요청이면 관리자 쿠키에 Secure 플래그", /Secure/i.test(sc2.lastSetCookie.find((c) => c.startsWith("mt_admin=")) || ""));
  await A("reset-game"); await A("reset-all-claims");

  // ---------- 참가자 명단 ----------
  r = await new Client().req("/api/participants");
  const people = r.json.participants;
  const spec = "김윤배 권세연 김민경 김민지 김유진 김지우 김진우 김현서 김희담 박유진 배세운 배진원 배혜원 백신우 손건희 송민아 송혜민 윤수빈 오민교 오제혁 옥원주 이승현 이인석 이재용 이제형 이현규 전정수 진휘 차세라 차현철 홍성표 황광윤".split(" ");
  const names = people.map((p) => p.name);
  check("참가자 정확히 32명, 중복 없음", people.length === 32 && new Set(names).size === 32);
  check("요청한 명단과 이름 일치", [...names].sort().join() === [...spec].sort().join());
  check("가나다순 정렬", names.join() === [...names].sort((a, b) => a.localeCompare(b, "ko")).join());
  const byName = Object.fromEntries(people.map((p) => [p.name, p.id]));
  const nameOf = Object.fromEntries(people.map((p) => [p.id, p.name]));
  const ids = people.map((p) => p.id);

  // ---------- 접근 제어 ----------
  const anon = new Client();
  check("관리자 쿠키 없이 admin/state → 401", (await anon.req("/api/admin/state")).status === 401);
  check("관리자 쿠키 없이 admin/action(투표시작) → 401", (await anon.req("/api/admin/action", { method: "POST", body: { action: "start" } })).status === 401);
  check("틀린 비밀번호 → 401", (await new Client().req("/api/admin/login", { method: "POST", body: { password: "nope-nope" } })).status === 401);
  const forged = new Client(); forged.jar.mt_admin = "eyJleHAiOjk5OTk5OTk5OTl9.AAAA";
  check("위조한 관리자 쿠키 → 401", (await forged.req("/api/admin/state")).status === 401);
  const forged2 = new Client(); forged2.jar.mt_admin = admin.jar.mt_admin.split(".")[0] + ".AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  check("서명이 틀린 쿠키 → 401", (await forged2.req("/api/admin/state")).status === 401);
  check("입장 안 한 기기의 투표 → 401", (await new Client().vote(1)).status === 401);
  check("다른 사이트(Origin)에서 온 관리자 요청 → 403", (await admin.req("/api/admin/action", { method: "POST", body: { action: "close" }, headers: { origin: "https://evil.example" } })).status === 403);

  // ---------- 32명 동시 입장 ----------
  const clients = ids.map((id) => { const c = new Client(nameOf[id]); c.pid = id; return c; });
  let t0 = Date.now();
  const joins = await Promise.all(clients.map((c) => c.join(c.pid)));
  check("32명 동시 입장 모두 성공", joins.every((j) => j.status === 200), `${Date.now() - t0}ms`);
  check("기기 토큰은 HttpOnly 쿠키, 추측 어려운 43자 임의값", clients.every((c) => /^[A-Za-z0-9_-]{43}$/.test(c.jar.mt_dev) && /HttpOnly/i.test(c.lastSetCookie[0])));
  check("기기 토큰이 서로 모두 다름", new Set(clients.map((c) => c.jar.mt_dev)).size === 32);

  // 이름 중복 등록 방지
  const dup = new Client(); r = await dup.join(clients[0].pid);
  check("같은 이름을 다른 기기로 입장 → 거절(409 taken)", r.status === 409 && r.json.error === "taken");
  r = await clients[0].join(clients[0].pid);
  check("같은 기기 재접속(새로고침)은 허용", r.status === 200);
  r = await clients[0].join(clients[1].pid);
  check("한 기기로 다른 이름 추가 점유 → 거절", r.status === 409 && r.json.error === "device_already_used");
  r = await clients[0].state();
  check("재접속해도 내 이름 유지", r.json.me?.name === nameOf[clients[0].pid] && r.json.joined === 32);
  const dbDump = await fetch(BASE + "/api/participants").then((x) => x.json());
  check("입장 목록에 32명 모두 taken", dbDump.participants.every((p) => p.taken));

  // 두 기기가 같은 이름을 동시에 입장 시도 → 한 쪽만
  await A("reset-participant", { participantId: ids[5] });
  const racers = Array.from({ length: 8 }, () => new Client());
  const rr = await Promise.all(racers.map((c) => c.join(ids[5])));
  check("같은 이름 동시 입장 8기기 경쟁 → 정확히 1대만 성공", rr.filter((x) => x.status === 200).length === 1);
  const winnerRacer = racers[rr.findIndex((x) => x.status === 200)];
  clients[5] = Object.assign(winnerRacer, { pid: ids[5] });

  // MC 접속 초기화 → 새 기기로 재입장
  const old3 = clients[3];
  await A("reset-participant", { participantId: old3.pid });
  r = await old3.state();
  check("MC가 접속 초기화하면 기존 기기는 입장 화면으로", r.json.me === null);
  const new3 = new Client(); new3.pid = old3.pid;
  r = await new3.join(new3.pid);
  check("초기화 후 다른 휴대폰으로 재입장 가능", r.status === 200);
  clients[3] = new3;

  // ---------- 대기실 정보 노출 점검 ----------
  r = await clients[0].state();
  check("대기실(lobby) 상태", r.json.phase === "lobby" && !r.json.result);

  // ---------- ROUND 1: 32명 동시 투표 ----------
  r = await A("start");
  check("ROUND 1 투표 시작", r.status === 200 && r.json.round === 1);
  check("투표 중 중복 시작 거절", (await A("start")).status === 409);
  r = await clients[0].state();
  check("모든 참가자 화면이 투표 상태로 전환(상태 조회)", r.json.phase === "voting" && r.json.round === 1);

  // 득표 계획: 차현철(10표) > 김민지(8표) > 나머지 분산
  const pick = (n) => byName[n];
  const plan = {};
  const target1 = [["차현철", 10], ["김민지", 8], ["이재용", 6], ["황광윤", 4], ["진휘", 2], ["김윤배", 2]];
  let k = 0;
  for (const [n, cnt] of target1) for (let i = 0; i < cnt; i++) plan[clients[k++].pid] = pick(n);
  check("테스트 득표 계획 합계 32", k === 32);
  // 투표 전 새로고침(상태 유지) + 동시 투표 + 한 명은 10번 동시 중복 투표 시도
  const midState = await clients[7].state();
  check("투표 전 새로고침 → 아직 미투표 상태 유지", midState.json.me.hasVoted === false);
  t0 = Date.now();
  const dupAttempts = Array.from({ length: 10 }, () => clients[0].vote(plan[clients[0].pid]));
  const others = clients.slice(1, 30).map((c) => c.vote(plan[c.pid]));
  const settled = await Promise.all([...dupAttempts, ...others]);
  const dupOk = settled.slice(0, 10).filter((x) => x.status === 200).length;
  check("한 사람이 동시에 10번 눌러도 1표만 인정", dupOk === 1, `성공 ${dupOk}`);
  check("나머지 29명 동시 투표 모두 성공", settled.slice(10).every((x) => x.status === 200), `${Date.now() - t0}ms`);
  r = await clients[0].vote(pick("진휘"));
  check("투표 완료한 사람이 다른 후보로 다시 투표 → 거절", r.status === 409 && r.json.error === "already_voted");
  r = await clients[0].state();
  check("투표 후 새로고침/재접속해도 '투표 완료' 유지", r.json.me.hasVoted === true && r.json.votedCount === 30);
  let s = await clients[31].state();
  check("진행 현황: 30/32 (자동 마감 전)", s.json.phase === "voting" && s.json.votedCount === 30);

  // 투표 중 익명성: 어떤 응답에도 후보/투표자/득표 정보가 없어야 함
  const leakKeys = /candidate|voter|winners|tally|"count"/i;
  const pub = await Promise.all([clients[2].state(), clients[31].state(), anon.state(), anon.req("/api/participants")]);
  check("투표 중 참가자 API 응답에 후보/득표/투표자 정보 없음", pub.every((x) => !leakKeys.test(x.text)), pub[0].text);
  const adm = await admin.req("/api/admin/state");
  check("투표 중 MC 화면에도 후보별 득표/투표대상 없음", !leakKeys.test(adm.text) && adm.json.votedCount === 30 && adm.json.notVoted.length === 2, `미투표: ${adm.json.notVoted}`);
  const expectNotVoted = [clients[30].pid, clients[31].pid].map((i) => nameOf[i]).sort().join();
  check("MC 미투표자 명단이 실제와 일치", adm.json.notVoted.slice().sort().join() === expectNotVoted);
  check("결과 조회 직접 호출 불가(공개 결과 API/데이터 없음)", (await anon.req("/api/result")).status === 404 && (await anon.req("/api/votes")).status === 404);

  // 마지막 2명 동시 투표 → 자동 마감
  const last = await Promise.all([clients[30].vote(plan[clients[30].pid]), clients[31].vote(plan[clients[31].pid])]);
  check("마지막 2명 동시 투표 성공", last.every((x) => x.status === 200));
  s = await clients[4].state();
  check("32/32 전원 투표 → 자동 마감(closed)", s.json.phase === "closed" && s.json.votedCount === 32 && !s.json.result);
  r = await clients[1].vote(pick("진휘"));
  check("마감 후 추가 투표 차단", r.status === 409 && r.json.error === "not_voting");
  const admC = await admin.req("/api/admin/state");
  check("마감 후·공개 전에도 득표수/결과 비공개(MC 포함)", admC.json.phase === "closed" && !admC.json.result && !leakKeys.test(admC.text));
  check("공개 전 '다음 라운드' 시작 거절", (await A("next")).status === 409);

  // ---------- 결과 공개 (단계별 공개) ----------
  const tRev = Date.now();
  r = await A("reveal");
  check("결과 공개 실행", r.status === 200);
  check("결과 공개 2번째 호출은 거절(중복 방지)", (await A("reveal")).status === 409);
  s = await clients[4].state();
  check("공개 직후(카운트다운 전/중) 서버는 1등 정보를 내려주지 않음", s.json.phase === "revealed" && s.json.result.stage === 0 && s.json.result.winners.length === 0 && !/차현철/.test(s.text), `elapsed=${Math.round(s.json.result.elapsedMs)}ms`);
  await sleep(Math.max(0, 1500 + 1300 - (Date.now() - tRev)));
  s = await clients[4].state();
  check("약 1초 뒤: 1등 이름·득표수만 제공(투표자 명단은 아직 없음)", s.json.result.stage === 1 && s.json.result.winners.length === 1 && !s.json.result.winners[0].voters, JSON.stringify(s.json.result.winners));
  await sleep(Math.max(0, 1500 + 4300 - (Date.now() - tRev)));
  s = await Promise.all(clients.map((c) => c.state()));
  const res = s[0].json.result;
  const expVoters1 = ids.filter((i) => plan[i] === pick("차현철")).map((i) => nameOf[i]).sort((a, b) => a.localeCompare(b, "ko"));
  check("1등 = 차현철, 10표 / 총 32표", res.stage === 2 && res.winners.length === 1 && res.winners[0].name === "차현철" && res.winners[0].count === 10 && res.totalVotes === 32);
  check("1등에게 투표한 사람 이름이 실제 기록과 정확히 일치", JSON.stringify(res.winners[0].voters) === JSON.stringify(expVoters1), `${res.winners[0].voters.join(",")}`);
  check("응답에는 1등 정보만 있고(다른 후보 득표/투표자 필드 없음)", JSON.stringify(Object.keys(res).sort()) === JSON.stringify(["elapsedMs","noVotes","stage","totalParticipants","totalVotes","winners"]) && JSON.stringify(Object.keys(res.winners[0]).sort()) === JSON.stringify(["count","id","name","voters"]));
  check("32명 모두 동일한 결과를 받음", s.every((x) => JSON.stringify(x.json.result.winners) === JSON.stringify(res.winners)));
  const admR = await admin.req("/api/admin/state");
  check("MC 화면에도 공개 후 결과 표시", admR.json.result?.winners?.[0]?.name === "차현철");

  // ---------- ROUND 2: 공동 1등 ----------
  r = await A("next");
  check("다음 라운드 시작 → ROUND 2 (자동 증가)", r.status === 200 && r.json.round === 2);
  s = await clients[9].state();
  check("새 라운드에서 모두 다시 투표 가능(hasVoted 초기화), 재로그인 불필요", s.json.phase === "voting" && s.json.round === 2 && s.json.me.hasVoted === false && s.json.votedCount === 0);
  const plan2 = {}; const t2 = [["홍성표", 12], ["송민아", 12], ["진휘", 8]]; k = 0;
  for (const [n, cnt] of t2) for (let i = 0; i < cnt; i++) plan2[clients[k++].pid] = pick(n);
  const v2 = await Promise.all(clients.map((c) => c.vote(plan2[c.pid])));
  check("ROUND 2 32명 동시 투표 성공", v2.every((x) => x.status === 200));
  s = await clients[0].state(); check("ROUND 2 자동 마감", s.json.phase === "closed");
  await A("reveal"); await sleep(6000);
  s = await clients[0].state(); const r2 = s.json.result;
  check("공동 1등 2명(홍성표, 송민아) 각 12표", r2.winners.length === 2 && r2.winners.every((w) => w.count === 12) && r2.winners.map((w) => w.name).sort().join() === ["송민아", "홍성표"].sort().join());
  const ok2 = r2.winners.every((w) => JSON.stringify(w.voters) === JSON.stringify(ids.filter((i) => plan2[i] === byName[w.name]).map((i) => nameOf[i]).sort((a, b) => a.localeCompare(b, "ko"))));
  check("공동 1등 각각의 투표자 명단이 따로, 정확하게 표시", ok2);
  check("2등(진휘) 투표자 이름 비공개", !r2.winners.some((w) => w.name === "진휘"));

  // ---------- ROUND 3: 일부만 투표 후 MC 수동 마감 ----------
  await A("next");
  const plan3 = {}; k = 0;
  for (let i = 0; i < 29; i++) plan3[clients[i].pid] = pick(i < 15 ? "백신우" : i < 25 ? "옥원주" : "이승현");
  await Promise.all(clients.slice(0, 29).map((c) => c.vote(plan3[c.pid])));
  s = await clients[31].state();
  check("29/32 투표 중 — 자동 마감되지 않음", s.json.phase === "voting" && s.json.votedCount === 29);
  const adm3 = await admin.req("/api/admin/state");
  check("MC에게 미투표자 3명 표시", adm3.json.notVoted.length === 3, adm3.json.notVoted.join());
  r = await A("close");
  check("MC 수동 마감", r.status === 200);
  r = await clients[30].vote(pick("진휘"));
  check("수동 마감 후 미투표자의 투표 차단", r.status === 409 && r.json.error === "not_voting");
  s = await clients[30].state();
  check("마감 화면: 29/32 참여로 집계", s.json.phase === "closed" && s.json.votedCount === 29 && s.json.total === 32);
  await A("reveal"); await sleep(6000);
  s = await clients[0].state(); const r3 = s.json.result;
  check("29표 기준 계산(총 29표) — 1등 백신우 15표", r3.totalVotes === 29 && r3.winners[0].name === "백신우" && r3.winners[0].count === 15 && r3.winners[0].voters.length === 15);

  // ---------- 라운드 기록 보존 + 새로고침 중 상태 ----------
  const hist = await fetch(BASE + "/api/state").then((x) => x.json());
  check("공개된 결과는 다음 라운드 전까지 계속 조회 가능(새로고침/재접속)", hist.phase === "revealed");
  await A("next");
  // MC가 접속 초기화한 참가자의 투표 보존
  await clients[2].vote(pick("진휘"));
  const oldDev = clients[2];
  await A("reset-participant", { participantId: oldDev.pid });
  const phone2 = new Client(); await phone2.join(oldDev.pid);
  s = await phone2.state();
  check("기기 변경(접속 초기화) 후에도 이미 한 투표 상태 유지", s.json.me.hasVoted === true);
  r = await phone2.vote(pick("김윤배"));
  check("기기 변경으로 중복 투표 우회 불가", r.status === 409 && r.json.error === "already_voted");

  // ---------- 부하: 32명이 동시에 폴링 ----------
  const lat = [];
  async function burst(n) {
    await Promise.all(Array.from({ length: n }, async (_, i) => {
      const c = clients[i % 32]; const t = Date.now(); const x = await c.state(); lat.push(Date.now() - t); if (x.status !== 200) throw new Error("state " + x.status);
    }));
  }
  t0 = Date.now(); for (let i = 0; i < 10; i++) await burst(96);
  lat.sort((a, b) => a - b);
  check("부하: 960건(32명×30회 상당) 동시 상태 조회 전부 200", lat.length === 960, `총 ${Date.now() - t0}ms, p50=${lat[480]}ms p95=${lat[912]}ms max=${lat[959]}ms`);

  // ---------- 전체 초기화 ----------
  r = await A("reset-game");
  s = await clients[0].state();
  check("게임 전체 초기화 → 대기실, ROUND 0", r.status === 200 && s.json.phase === "lobby" && s.json.round === 0 && s.json.me !== null);
  r = await A("start");
  check("초기화 후 다시 ROUND 1부터", r.json.round === 1);
  await A("reset-game");

  mkdirSync("test-output", { recursive: true });
  const md = ["# E2E 결과", "", `실행: ${new Date().toISOString()}  대상: ${BASE}`, "", ...results.map((x) => `- ${x.ok ? "✅" : "❌"} ${x.name}${x.detail ? ` (${x.detail})` : ""}`), "", `통과 ${results.length - failed} / 전체 ${results.length}`].join("\n");
  writeFileSync("test-output/e2e-results.md", md);
  console.log(`\n통과 ${results.length - failed} / ${results.length}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error("테스트 중단:", e); process.exit(2); });
