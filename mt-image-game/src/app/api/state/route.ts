import { NextRequest, NextResponse } from "next/server";
import { DEVICE_COOKIE, hashToken, validToken } from "@/lib/auth";
import { buildPublicState, noStore } from "@/lib/game";

export const dynamic = "force-dynamic";

// 모든 참가자 화면이 주기적으로/실시간 신호 때 호출. 공개 가능한 값만 반환한다.
export async function GET(req: NextRequest) {
  const t = req.cookies.get(DEVICE_COOKIE)?.value;
  const state = await buildPublicState(validToken(t) ? hashToken(t) : null);
  return NextResponse.json(state, { headers: noStore });
}
