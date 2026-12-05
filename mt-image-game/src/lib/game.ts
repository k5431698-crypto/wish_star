import { q } from "./db";
import {
  Phase, PublicState, ResultData, Winner,
  SERVER_VOTERS_LEAD_MS, SERVER_WINNER_LEAD_MS,
} from "./constants";

export const noStore = { "Cache-Control": "no-store, max-age=0" };

interface GameRow {
  phase: Phase; round_id: string | null; round_number: number; voted_count: number;
  total_participants: number; joined: number; elapsed_ms: number | null;
}

export async function getGame(): Promise<GameRow> {
  const rows = await q<GameRow>(
    `select phase, round_id, round_number, voted_count, total_participants,
            (select count(*)::int from claims) as joined,
            case when revealed_at is null then null
                 else (extract(epoch from (clock_timestamp() - revealed_at)) * 1000)::float8 end as elapsed_ms
       from game where id = 1`
  );
  return rows[0];
}

export async function findMe(tokenHash: string | null) {
  if (!tokenHash) return null;
  const rows = await q<{ id: number; name: string }>(
    `select p.id, p.name from claims c join participants p on p.id = c.participant_id where c.token_hash = $1`,
    [tokenHash]
  );
  return rows[0] ?? null;
}

// 1등(공동 포함) 계산. gate=true 면 시간 단계에 맞춰 데이터를 잘라서 내려준다(참가자용).
export async function computeResult(roundId: string, elapsedMs: number, total: number, gate: boolean): Promise<ResultData> {
  const stage: 0 | 1 | 2 = !gate ? 2 : elapsedMs >= SERVER_VOTERS_LEAD_MS ? 2 : elapsedMs >= SERVER_WINNER_LEAD_MS ? 1 : 0;
  const base: ResultData = { elapsedMs, stage, totalVotes: 0, totalParticipants: total, noVotes: false, winners: [] };
  if (stage === 0) return base; // 카운트다운 중에는 아무 결과도 내려주지 않음

  const tally = await q<{ id: number; name: string; cnt: number }>(
    `select c.id, c.name, count(*)::int as cnt
       from votes v join participants c on c.id = v.candidate_id
      where v.round_id = $1 group by c.id, c.name, c.sort_order
      order by cnt desc, c.sort_order`,
    [roundId]
  );
  const totalVotes = tally.reduce((s, r) => s + r.cnt, 0);
  base.totalVotes = totalVotes;
  if (!tally.length) { base.noVotes = true; return base; }
  const top = tally[0].cnt;
  const winners: Winner[] = tally.filter((r) => r.cnt === top).map((r) => ({ id: r.id, name: r.name, count: r.cnt }));
  if (stage === 2) {
    const voters = await q<{ candidate_id: number; name: string }>(
      `select v.candidate_id, p.name from votes v join participants p on p.id = v.voter_id
        where v.round_id = $1 and v.candidate_id = any($2::smallint[]) order by p.sort_order`,
      [roundId, winners.map((w) => w.id)]
    );
    for (const w of winners) w.voters = voters.filter((v) => v.candidate_id === w.id).map((v) => v.name);
  }
  base.winners = winners;
  return base;
}

export async function buildPublicState(tokenHash: string | null): Promise<PublicState> {
  const [g, me] = await Promise.all([getGame(), findMe(tokenHash)]);
  let hasVoted = false;
  if (me) {
    q(`update claims set last_seen = now() where participant_id = $1 and last_seen < now() - interval '6 seconds'`, [me.id]).catch(() => {});
    if (g.round_id) {
      const v = await q(`select 1 from votes where round_id = $1 and voter_id = $2`, [g.round_id, me.id]);
      hasVoted = v.length > 0;
    }
  }
  const state: PublicState = {
    phase: g.phase,
    round: g.round_number,
    votedCount: g.phase === "lobby" ? 0 : g.voted_count,
    total: g.total_participants,
    joined: g.joined,
    me: me ? { id: me.id, name: me.name, hasVoted } : null,
  };
  if (g.phase === "revealed" && g.round_id) {
    state.result = await computeResult(g.round_id, g.elapsed_ms ?? 0, g.total_participants, true);
  }
  return state;
}
