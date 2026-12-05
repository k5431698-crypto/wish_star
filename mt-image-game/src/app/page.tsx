"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveState } from "@/hooks/useLiveState";
import NameGrid from "@/components/NameGrid";
import Confetti from "@/components/Confetti";
import {
  COUNTDOWN_MS, VOTER_INTERVAL_MS, VOTER_START_MS,
  type Participant, type PublicState,
} from "@/lib/constants";

// 받침 유무에 따라 을/를 붙이기
function josa(name: string) {
  const c = name.charCodeAt(name.length - 1) - 0xac00;
  return name + (c >= 0 && c % 28 !== 0 ? "을" : "를");
}

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  let j: Record<string, unknown> = {};
  try { j = await r.json(); } catch {}
  return { status: r.status, ok: r.ok, ...j } as { status: number; ok: boolean; error?: string; name?: string };
}

export default function Page() {
  const { data: st, connected, fetchedAt, refresh } = useLiveState<PublicState>("/api/state", (s) =>
    !s ? 1500 : s.phase === "revealed" ? (s.result?.stage === 2 ? 4000 : 700) : s.phase === "voting" ? 1500 : s.phase === "closed" ? 1000 : 2000);
  const [people, setPeople] = useState<Participant[]>([]);

  const loadPeople = useCallback(async () => {
    try {
      const r = await fetch("/api/participants", { cache: "no-store" });
      if (r.ok) setPeople((await r.json()).participants);
    } catch {}
  }, []);
  useEffect(() => { loadPeople(); }, [loadPeople]);
  // 입장 화면에서는 다른 사람이 입장한 상태를 주기적으로 갱신
  useEffect(() => {
    if (st && !st.me) { const t = setInterval(loadPeople, 4000); return () => clearInterval(t); }
  }, [st, loadPeople]);

  return (
    <>
      {!connected && <div className="banner">📡 연결 확인 중… 잠시만 기다려주세요</div>}
      {!st ? <Splash /> :
        !st.me ? <Join people={people} reload={loadPeople} onJoined={refresh} /> :
        st.phase === "lobby" ? <Lobby st={st} /> :
        st.phase === "voting" ? (st.me.hasVoted ? <Voted st={st} /> : <Vote st={st} people={people} onDone={refresh} />) :
        st.phase === "closed" ? <Closed st={st} /> :
        <Reveal st={st} fetchedAt={fetchedAt} />}
    </>
  );
}

function Splash() {
  return <div className="screen items-center justify-center"><div className="text-5xl mb-4">🎉</div><div className="text-xl font-extrabold">MT 이미지게임</div><div className="text-sm text-zinc-400 mt-2">불러오는 중…</div></div>;
}

/* ---------------- 입장 ---------------- */
function Join({ people, reload, onJoined }: { people: Participant[]; reload: () => void; onJoined: () => void }) {
  const [pick, setPick] = useState<Participant | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const enter = async () => {
    if (!pick) return;
    setBusy(true); setMsg("");
    try {
      const r = await post("/api/join", { participantId: pick.id });
      if (r.ok) { setPick(null); onJoined(); return; }
      if (r.error === "taken") setMsg(`${pick.name}님은 이미 다른 기기에서 입장했어요.\nMC에게 "접속 초기화"를 요청해주세요.`);
      else if (r.error === "device_already_used") setMsg(`이 폰은 이미 ${r.name}님으로 입장했어요.`);
      else setMsg("입장에 실패했어요. 잠시 후 다시 시도해주세요.");
      reload();
    } catch { setMsg("연결이 불안정해요. 다시 시도해주세요."); }
    finally { setBusy(false); }
  };

  return (
    <div className="screen py-3">
      <div className="text-center shrink-0 pt-2 pb-2">
        <div className="text-2xl font-extrabold">🎉 MT 이미지게임</div>
        <div className="text-[15px] text-purple-200 mt-1 font-semibold">본인 이름을 선택해주세요!</div>
      </div>
      {people.length === 0 ? <div className="flex-1 grid place-items-center text-zinc-400">이름 불러오는 중…</div> :
        <NameGrid people={people} isTaken={(p) => !!p.taken}
          onSelect={(p) => { if (p.taken) { setMsg(`${p.name}님은 이미 입장했어요.\n본인이 맞는데 입장이 안 되면 MC에게 "접속 초기화"를 요청해주세요.`); setPick(null); } else { setMsg(""); setPick(p); } }} />}
      <div className="shrink-0 text-center text-[13px] text-zinc-500 py-2 whitespace-pre-line min-h-[40px]">
        {msg ? <span className="text-amber-300 font-semibold">{msg}</span> : "회색으로 어두워진 이름은 이미 입장한 사람이에요"}
      </div>
      {pick && (
        <div className="modal-back" onClick={() => !busy && setPick(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="text-3xl font-extrabold mb-2">{pick.name}</div>
            <div className="text-lg mb-6">{pick.name}님으로 입장하시겠습니까?</div>
            <div className="flex gap-3">
              <button className="btn-ghost flex-1 py-4" disabled={busy} onClick={() => setPick(null)}>취소</button>
              <button className="btn-primary flex-[1.4]" disabled={busy} onClick={enter}>{busy ? "입장 중…" : "입장하기"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- 대기실 ---------------- */
function Lobby({ st }: { st: PublicState }) {
  return (
    <div className="screen items-center justify-center text-center gap-4 px-4">
      <div className="text-6xl">🎉</div>
      <div className="text-2xl font-extrabold">MT 이미지게임</div>
      <div className="card w-full">
        <div className="text-zinc-400 text-sm">입장 완료</div>
        <div className="text-3xl font-extrabold text-purple-300 mt-1">{st.me!.name}님</div>
      </div>
      <div className="text-lg font-semibold">MC가 게임을 시작하기를<br />기다리고 있어요 ✨</div>
      <div className="text-sm text-zinc-400">현재 입장 {st.joined} / {st.total}명</div>
    </div>
  );
}

/* ---------------- 투표 ---------------- */
function Vote({ st, people, onDone }: { st: PublicState; people: Participant[]; onDone: () => void }) {
  const [sel, setSel] = useState<Participant | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    if (!sel || busy) return;
    setBusy(true); setErr("");
    try {
      const r = await post("/api/vote", { candidateId: sel.id });
      if (r.ok || r.error === "already_voted") onDone();   // 서버 저장 확인 후에만 완료 화면으로
      else if (r.error === "not_voting") { setErr("투표가 이미 마감됐어요."); onDone(); }
      else if (r.error === "not_joined") { setErr("입장 정보가 사라졌어요."); onDone(); }
      else setErr("저장에 실패했어요. 다시 눌러주세요.");
    } catch { setErr("연결이 불안정해요. 다시 눌러주세요."); }
    finally { setBusy(false); }
  };
  return (
    <div className="screen pt-2 pb-2">
      <div className="shrink-0 text-center pb-2">
        <div className="text-[13px] font-extrabold tracking-[0.25em] text-purple-300">ROUND {st.round}</div>
        <div className="text-[17px] font-bold leading-tight mt-0.5">MC의 질문을 듣고 한 명을 선택하세요!</div>
      </div>
      <NameGrid people={people} selectedId={sel?.id} onSelect={(p) => { setSel(p); setErr(""); }} />
      <div className="shrink-0 pt-2">
        <div className="flex items-center justify-center gap-2 h-[44px]">
          {sel ? (<><span className="text-green-400 text-lg font-extrabold">✅ 선택한 사람</span>
            <span key={sel.id} className="bump text-[28px] leading-none font-extrabold text-purple-200">{sel.name}</span></>)
            : <span className="text-zinc-400 text-[15px]">이름을 눌러 선택하세요 (확정 전까진 바꿀 수 있어요)</span>}
        </div>
        {err && <div className="text-amber-300 text-center text-sm font-semibold pb-1">{err}</div>}
        <button className="btn-primary" disabled={!sel || busy} onClick={submit}>
          {busy ? "저장 중…" : sel ? `${sel.name}에게 투표 확정하기` : "투표 확정하기"}
        </button>
        <div className="text-center text-[11px] text-zinc-500 pt-1">확정하면 바꿀 수 없어요 · 투표는 익명이에요</div>
      </div>
    </div>
  );
}

function Progress({ n, total }: { n: number; total: number }) {
  return (
    <div className="w-full">
      <div className="text-center text-lg font-bold mb-2">현재 {n} / {total}명 투표 완료</div>
      <div className="bar"><i style={{ width: `${total ? (n / total) * 100 : 0}%` }} /></div>
    </div>
  );
}

function Voted({ st }: { st: PublicState }) {
  return (
    <div className="screen items-center justify-center text-center gap-6 px-4">
      <div className="text-[13px] font-extrabold tracking-[0.25em] text-purple-300">ROUND {st.round}</div>
      <div className="bump w-28 h-28 rounded-full grid place-items-center text-6xl" style={{ background: "rgba(34,197,94,.15)", border: "3px solid #22c55e" }}>✅</div>
      <div>
        <div className="text-4xl font-extrabold text-green-400">투표 완료!</div>
        <div className="text-base text-zinc-300 mt-2">다른 참가자들의 투표를<br />기다리고 있어요.</div>
      </div>
      <Progress n={st.votedCount} total={st.total} />
    </div>
  );
}

/* ---------------- 마감 후 대기 ---------------- */
function Closed({ st }: { st: PublicState }) {
  const all = st.votedCount >= st.total;
  return (
    <div className="screen items-center justify-center text-center gap-6 px-4">
      <div className="text-[13px] font-extrabold tracking-[0.25em] text-purple-300">ROUND {st.round}</div>
      <div className="text-7xl bump">{all ? "🎉" : "⏰"}</div>
      <div className="text-3xl font-extrabold leading-snug">{all ? <>🎉 전원 투표 완료! 🎉</> : <>투표가 마감됐어요!</>}</div>
      <div className="text-xl text-purple-200 font-bold">결과 발표를 기다려주세요!</div>
      <div className="text-sm text-zinc-400">{st.votedCount} / {st.total}명 참여</div>
      <div className="w-full"><div className="bar"><i style={{ width: `${st.total ? (st.votedCount / st.total) * 100 : 0}%` }} /></div></div>
    </div>
  );
}

/* ---------------- 결과 공개 ---------------- */
function Reveal({ st, fetchedAt }: { st: PublicState; fetchedAt: number }) {
  const res = st.result!;
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(t);
  }, []);
  // 서버가 알려준 경과 시간 + 그 뒤 우리 기기에서 흐른 시간 (기기 시계와 무관)
  const t = res.elapsedMs + Math.max(0, (now || fetchedAt) - fetchedAt);
  const [burst, setBurst] = useState(0);
  const burstDone = useRef(false);
  const winnerPhase = t >= COUNTDOWN_MS;
  useEffect(() => {
    if (winnerPhase && res.winners.length && !burstDone.current) {
      burstDone.current = true;
      // 이미 한참 지난 뒤 새로고침한 경우엔 폭죽 생략
      if (t < COUNTDOWN_MS + 4000) setBurst((b) => b + 1);
    }
  }, [winnerPhase, res.winners.length, t]);

  if (t < 0) {
    return (
      <div className="screen items-center justify-center text-center">
        <div className="text-lg text-purple-200 font-bold mb-4">ROUND {st.round} 결과 발표!</div>
        <div className="text-6xl animate-pulse">🏆</div>
        <div className="text-zinc-300 mt-4 font-bold">잠시 후 시작해요…</div>
      </div>
    );
  }
  if (t < COUNTDOWN_MS) {
    const n = Math.ceil((COUNTDOWN_MS - t) / 1000);
    return (
      <div className="screen items-center justify-center text-center">
        <div className="text-lg text-purple-200 font-bold mb-4">ROUND {st.round} 결과 발표!</div>
        <div key={n} className="bump text-[160px] leading-none font-extrabold gold-glow">{n}</div>
      </div>
    );
  }
  if (res.stage === 0 || (!res.winners.length && !res.noVotes)) {
    return <div className="screen items-center justify-center text-center"><div className="text-6xl mb-3 animate-pulse">🏆</div><div className="text-zinc-300 text-lg font-bold">집계 중…</div></div>;
  }
  if (res.noVotes) {
    return <div className="screen items-center justify-center text-center gap-3 px-4"><div className="text-6xl">🫥</div><div className="text-2xl font-extrabold">이번 라운드는 투표가 없었어요</div><div className="text-zinc-400">MC가 다음 라운드를 시작하면 이어져요</div></div>;
  }

  const co = res.winners.length > 1;
  const showVoters = t >= VOTER_START_MS;
  const visible = showVoters ? Math.floor((t - VOTER_START_MS) / VOTER_INTERVAL_MS) + 1 : 0;

  return (
    <div className="scroll-screen text-center">
      <Confetti burst={burst} />
      <div className="fade-up">
        <div className="text-2xl font-extrabold gold-glow">🏆 {co ? "공동 1등" : "오늘의 1등"} 🏆</div>
        <div className="text-[13px] font-bold tracking-[0.25em] text-purple-300 mt-1">ROUND {st.round}</div>
      </div>
      <div className={`mt-4 grid gap-3 ${co ? "grid-cols-1" : ""}`}>
        {res.winners.map((w) => (
          <div key={w.id} className="card bump" style={{ borderColor: "#a3790e", background: "linear-gradient(160deg,#2a2210,#171626)" }}>
            <div className="font-extrabold text-amber-300" style={{ fontSize: co ? 44 : 64, lineHeight: 1.1 }}>{w.name}</div>
            <div className="text-xl font-bold mt-2">{w.count}표 <span className="text-zinc-400 text-base">/ 총 {res.totalVotes}표</span></div>
          </div>
        ))}
      </div>
      {!showVoters && <div className="text-zinc-400 text-sm mt-6">잠시 후 이 사람을 선택한 사람들이 공개돼요 👀</div>}
      {showVoters && res.winners.map((w) => {
        const voters = w.voters;
        return (
          <div key={w.id} className="mt-6 text-left fade-up">
            <div className="text-center text-lg font-extrabold mb-3">👀 {josa(w.name)} 선택한 사람들 <span className="text-amber-300">({w.count}명)</span></div>
            {!voters ? <div className="text-center text-zinc-400">명단 불러오는 중…</div> :
              <div className="grid grid-cols-2 gap-2">
                {voters.slice(0, visible).map((n, i) => <div key={n} className="pill"><span className="text-zinc-500 text-xs mr-1">{i + 1}</span>{n}</div>)}
              </div>}
          </div>
        );
      })}
    </div>
  );
}
