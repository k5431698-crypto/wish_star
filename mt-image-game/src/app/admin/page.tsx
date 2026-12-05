"use client";
import { useState } from "react";
import { useLiveState } from "@/hooks/useLiveState";
import type { ResultData } from "@/lib/constants";

interface Person { id: number; name: string; joined: boolean; online: boolean; voted: boolean }
interface AdminState {
  phase: "lobby" | "voting" | "closed" | "revealed"; round: number; votedCount: number; total: number;
  joined: number; online: number; people: Person[]; notVoted: string[]; result?: ResultData;
}

async function act(action: string, extra: Record<string, unknown> = {}) {
  const r = await fetch("/api/admin/action", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ action, ...extra }) });
  let j: { ok?: boolean; error?: string } = {};
  try { j = await r.json(); } catch {}
  return { status: r.status, ...j };
}

export default function Admin() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const { data, connected, refresh } = useLiveState<AdminState>("/api/admin/state", () => 1200, () => setAuthed(false));
  const loggedIn = authed !== false && !!data;
  if (data && authed === null) setTimeout(() => setAuthed(true), 0);

  const login = async () => {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ password: pw }) });
      if (r.ok) { setAuthed(true); setPw(""); refresh(); }
      else setErr(r.status === 429 ? "시도가 너무 많아요. 10분 뒤 다시 해주세요." : "비밀번호가 틀렸어요.");
    } catch { setErr("연결 오류. 다시 시도해주세요."); }
    finally { setBusy(false); }
  };

  if (!loggedIn) {
    return (
      <div className="screen justify-center gap-4 px-4">
        <div className="text-center"><div className="text-5xl">🎤</div><div className="text-2xl font-extrabold mt-2">MC 관리자</div></div>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && login()}
          placeholder="MC 비밀번호" autoComplete="current-password"
          className="w-full rounded-2xl bg-[#1b1a2b] border border-[#3a3950] px-4 py-4 text-lg outline-none focus:border-purple-400" style={{ userSelect: "text" }} />
        {err && <div className="text-amber-300 text-sm font-semibold text-center">{err}</div>}
        <button className="btn-primary" disabled={busy || !pw} onClick={login}>{busy ? "확인 중…" : "로그인"}</button>
      </div>
    );
  }
  const d = data!;
  return <Dashboard d={d} connected={connected} refresh={refresh} onLogout={async () => { await fetch("/api/admin/logout", { method: "POST" }); setAuthed(false); location.reload(); }} />;
}

function Dashboard({ d, connected, refresh, onLogout }: { d: AdminState; connected: boolean; refresh: () => void; onLogout: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showPeople, setShowPeople] = useState(false);
  const [confirm, setConfirm] = useState<null | { text: string; run: () => Promise<void> }>(null);

  const run = async (action: string, extra: Record<string, unknown> = {}, okMsg = "") => {
    setBusy(true); setMsg("");
    try {
      const r = await act(action, extra);
      if (r.status === 401) { location.reload(); return; }
      if (r.ok) setMsg(okMsg);
      else setMsg({ already_voting: "이미 투표가 진행 중이에요.", not_revealed: "먼저 [결과 공개하기]를 눌러주세요.", not_voting: "지금은 투표 중이 아니에요.", not_closed: "먼저 투표를 마감해주세요." }[r.error ?? ""] ?? "실패했어요. 다시 시도해주세요.");
    } catch { setMsg("연결 오류. 다시 눌러주세요."); }
    finally { setBusy(false); refresh(); }
  };
  const ask = (text: string, fn: () => Promise<void>) => setConfirm({ text, run: fn });

  const phaseLabel = { lobby: "대기 중", voting: "투표 진행 중", closed: "투표 마감", revealed: "결과 공개됨" }[d.phase];
  const pct = d.total ? (d.votedCount / d.total) * 100 : 0;
  const allVoted = d.votedCount >= d.total;

  return (
    <div className="scroll-screen gap-3">
      {!connected && <div className="banner">📡 연결 확인 중…</div>}
      <div className="flex items-center justify-between">
        <div><div className="text-[13px] font-extrabold tracking-[0.2em] text-purple-300">MC 관리자</div>
          <div className="text-2xl font-extrabold">{d.round ? `ROUND ${d.round}` : "게임 시작 전"} · <span className="text-purple-200">{phaseLabel}</span></div></div>
        <button className="btn-ghost text-sm" onClick={onLogout}>로그아웃</button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="card text-center"><div className="text-zinc-400 text-sm">현재 접속</div><div className="text-3xl font-extrabold">{d.online}<span className="text-lg text-zinc-400"> / {d.total}</span></div><div className="text-xs text-zinc-500">입장 완료 {d.joined}명</div></div>
        <div className="card text-center"><div className="text-zinc-400 text-sm">투표 완료</div><div className="text-3xl font-extrabold text-green-400">{d.votedCount}<span className="text-lg text-zinc-400"> / {d.total}</span></div><div className="bar mt-2"><i style={{ width: `${pct}%` }} /></div></div>
      </div>

      {/* 메인 조작 버튼: 단계에 맞는 것만 크게 */}
      {d.phase === "lobby" && <button className="btn-primary btn-green py-6 text-2xl" disabled={busy} onClick={() => run("start", {}, "투표를 시작했어요!")}>▶ 투표 시작 (ROUND {d.round + 1})</button>}
      {d.phase === "voting" && <>
        {allVoted && <div className="text-center text-green-400 font-extrabold text-lg">✅ {d.votedCount} / {d.total}명 투표 완료</div>}
        <button className="btn-primary btn-danger py-6 text-2xl" disabled={busy}
          onClick={() => allVoted ? run("close") : ask(`아직 ${d.total - d.votedCount}명이 투표하지 않았어요.\n지금 마감하면 ${d.votedCount}표로 계산해요.`, () => run("close", {}, "투표를 마감했어요."))}>
          ⏹ 투표 마감 ({d.votedCount}/{d.total})</button></>}
      {d.phase === "closed" && <>
        <div className="text-center text-green-400 font-extrabold text-xl">✅ {d.votedCount} / {d.total}명 투표 완료</div>
        <button className="btn-primary btn-gold py-6 text-2xl" disabled={busy} onClick={() => run("reveal", {}, "결과를 공개했어요!")}>🏆 결과 공개하기</button></>}
      {d.phase === "revealed" && <>
        {d.result && d.result.winners.length > 0 && (
          <div className="card text-center"><div className="text-zinc-400 text-sm">{d.result.winners.length > 1 ? "공동 1등" : "1등"}</div>
            {d.result.winners.map((w) => <div key={w.id} className="text-2xl font-extrabold text-amber-300">{w.name} · {w.count}표</div>)}
            <div className="text-xs text-zinc-500 mt-1">총 {d.result.totalVotes}표</div></div>)}
        <button className="btn-primary py-6 text-2xl" disabled={busy} onClick={() => run("next", {}, "다음 라운드를 시작했어요!")}>⏭ 다음 라운드 시작 (ROUND {d.round + 1})</button></>}
      {msg && <div className="text-center text-amber-300 font-semibold">{msg}</div>}

      {(d.phase === "voting" || d.phase === "closed") && (
        <div className="card">
          <div className="font-extrabold mb-2">아직 투표 안 한 사람 ({d.notVoted.length}명)</div>
          {d.notVoted.length === 0 ? <div className="text-green-400 font-bold">모두 투표했어요 🎉</div> :
            <div className="flex flex-wrap gap-2">{d.notVoted.map((n) => <span key={n} className="px-3 py-1.5 rounded-xl bg-[#2b2a3a] font-bold">{n}</span>)}</div>}
          <div className="text-xs text-zinc-500 mt-2">※ 마감 전에는 누가 누구에게 투표했는지, 득표수를 볼 수 없어요(MC도 동일).</div>
        </div>)}

      <div className="card">
        <button className="w-full flex justify-between font-extrabold" onClick={() => setShowPeople(!showPeople)}>
          <span>참가자 접속 관리</span><span>{showPeople ? "▲" : "▼"}</span></button>
        {showPeople && <>
          <div className="text-xs text-zinc-400 my-2">이름을 눌러 &quot;접속 초기화&quot;를 하면 그 사람이 다른 폰으로 다시 입장할 수 있어요. (이미 한 투표는 유지돼요)</div>
          <div className="grid grid-cols-3 gap-2">
            {d.people.map((p) => (
              <button key={p.id} disabled={!p.joined} className="rounded-xl py-3 text-[15px] font-bold border"
                style={{ background: p.online ? "#14532d" : p.joined ? "#2b2a3a" : "#14131f", borderColor: p.joined ? "#4b4a68" : "#1f1e2e", color: p.joined ? "#fff" : "#55536b" }}
                onClick={() => ask(`${p.name}님의 접속을 초기화할까요?`, () => run("reset-participant", { participantId: p.id }, `${p.name}님 접속을 초기화했어요.`))}>
                {p.name}{d.phase === "voting" && p.voted ? " ✔" : ""}
              </button>))}
          </div>
          <div className="text-xs text-zinc-500 mt-2">초록=지금 접속 중 · 회색=입장했지만 화면 꺼짐 · 어두움=미입장 · ✔=투표함</div>
        </>}
      </div>

      <div className="card">
        <div className="font-extrabold mb-2">위험 구역</div>
        <button className="btn-ghost w-full mb-2" onClick={() => ask("모든 참가자의 접속을 초기화할까요?\n(전원 이름을 다시 선택해야 해요)", () => run("reset-all-claims", {}, "전원 접속을 초기화했어요."))}>전원 접속 초기화</button>
        <button className="btn-ghost w-full" style={{ borderColor: "#7f1d1d", color: "#fca5a5" }}
          onClick={() => ask("게임 전체를 초기화할까요?\n모든 라운드와 투표 기록이 삭제되고 ROUND 1부터 다시 시작해요.\n(참가자 입장 상태는 유지돼요)", () => run("reset-game", {}, "게임을 초기화했어요."))}>게임 전체 초기화</button>
      </div>

      {confirm && (
        <div className="modal-back" onClick={() => setConfirm(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="text-lg font-bold whitespace-pre-line mb-6">{confirm.text}</div>
            <div className="flex gap-3">
              <button className="btn-ghost flex-1 py-4" onClick={() => setConfirm(null)}>취소</button>
              <button className="btn-primary flex-1" onClick={async () => { const c = confirm; setConfirm(null); await c.run(); }}>확인</button>
            </div>
          </div>
        </div>)}
    </div>
  );
}
