import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { computeResult, getGame, noStore } from "@/lib/game";

export const dynamic = "force-dynamic";

// MC 전용. 투표 마감 전에는 후보별 득표수/투표 대상을 절대 포함하지 않는다(누가 투표했는지 여부만).
export async function GET(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  const g = await getGame();
  const people = await q<{ id: number; name: string; joined: boolean; online: boolean; voted: boolean }>(
    `select p.id, p.name,
            (c.participant_id is not null) as joined,
            coalesce(c.last_seen > now() - interval '15 seconds', false) as online,
            exists (select 1 from votes v where v.round_id = $1 and v.voter_id = p.id) as voted
       from participants p left join claims c on c.participant_id = p.id order by p.sort_order`,
    [g.round_id]
  );
  const out: Record<string, unknown> = {
    phase: g.phase, round: g.round_number, votedCount: g.voted_count, total: g.total_participants,
    joined: people.filter((p) => p.joined).length,
    online: people.filter((p) => p.online).length,
    people,
    notVoted: g.phase === "voting" || g.phase === "closed" ? people.filter((p) => !p.voted).map((p) => p.name) : [],
  };
  if (g.phase === "revealed" && g.round_id) {
    out.result = await computeResult(g.round_id, g.elapsed_ms ?? 0, g.total_participants, false);
  }
  return NextResponse.json(out, { headers: noStore });
}
