import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
import { isAdmin, sameOrigin } from "@/lib/auth";
import { noStore } from "@/lib/game";

export const dynamic = "force-dynamic";

const FN: Record<string, string> = {
  start: "mt_start_round", next: "mt_start_round", close: "mt_close_round",
  reveal: "mt_reveal", "reset-game": "mt_reset_game",
};

// 게임 상태를 바꾸는 모든 동작. 관리자 쿠키를 서버에서 검증한다.
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  let body: { action?: string; participantId?: number } = {};
  try { body = await req.json(); } catch {}
  const action = String(body.action ?? "");

  if (action === "reset-participant") {
    const pid = Number(body.participantId);
    if (!Number.isInteger(pid)) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const r = await q(`delete from claims where participant_id = $1 returning participant_id`, [pid]);
    return NextResponse.json({ ok: true, removed: r.length }, { headers: noStore });
  }
  if (action === "reset-all-claims") {
    const r = await q(`delete from claims returning participant_id`);
    return NextResponse.json({ ok: true, removed: r.length }, { headers: noStore });
  }
  const fn = FN[action];
  if (!fn) return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  const rows = await q<{ r: { ok: boolean; error?: string } }>(`select ${fn}() as r`);
  const r = rows[0].r;
  return NextResponse.json(r, { status: r.ok ? 200 : 409, headers: noStore });
}
