import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
import { DEVICE_COOKIE, hashToken, sameOrigin, validToken } from "@/lib/auth";
import { findMe, noStore } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const t = req.cookies.get(DEVICE_COOKIE)?.value;
  const me = validToken(t) ? await findMe(hashToken(t)) : null;
  if (!me) return NextResponse.json({ error: "not_joined" }, { status: 401, headers: noStore });

  let body: { candidateId?: number } = {};
  try { body = await req.json(); } catch {}
  const cid = Number(body.candidateId);
  if (!Number.isInteger(cid) || cid < 1 || cid > 32767) return NextResponse.json({ error: "invalid" }, { status: 400 });

  // 투표 저장 + 중복 차단 + 마감 확인 + 전원 투표 시 자동 마감을 DB 함수 안에서 한 번에 처리
  const rows = await q<{ r: { ok: boolean; error?: string; voted_count?: number; auto_closed?: boolean } }>(
    `select mt_cast_vote($1::smallint, $2::smallint) as r`, [me.id, cid]);
  const r = rows[0].r;
  if (!r.ok) {
    const status = r.error === "already_voted" ? 409 : r.error === "not_voting" ? 409 : 400;
    return NextResponse.json({ error: r.error }, { status, headers: noStore });
  }
  return NextResponse.json({ ok: true }, { headers: noStore }); // 서버 저장이 확인된 뒤에만 ok
}
