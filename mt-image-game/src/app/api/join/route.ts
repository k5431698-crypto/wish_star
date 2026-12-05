import { NextRequest, NextResponse } from "next/server";
import { q } from "@/lib/db";
import { DEVICE_COOKIE, hashToken, newDeviceToken, sameOrigin, setDeviceCookie, validToken } from "@/lib/auth";
import { noStore } from "@/lib/game";

export const dynamic = "force-dynamic";

// 이름 선택 후 입장. 이름 1개 = 기기 1대. 같은 기기의 재접속(새로고침)은 쿠키로 인식해 허용.
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  let body: { participantId?: number } = {};
  try { body = await req.json(); } catch {}
  const pid = Number(body.participantId);
  if (!Number.isInteger(pid) || pid < 1 || pid > 32767) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const exists = await q<{ name: string }>(`select name from participants where id = $1`, [pid]);
  if (!exists.length) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const cookieTok = req.cookies.get(DEVICE_COOKIE)?.value;
  const token = validToken(cookieTok) ? cookieTok : newDeviceToken();
  const hash = hashToken(token);

  // 이 기기가 이미 다른 이름으로 입장해 있으면 그 이름만 쓸 수 있음
  const mine = await q<{ participant_id: number; name: string }>(
    `select c.participant_id, p.name from claims c join participants p on p.id = c.participant_id where c.token_hash = $1`, [hash]);
  if (mine.length && mine[0].participant_id !== pid) {
    return NextResponse.json({ error: "device_already_used", name: mine[0].name }, { status: 409, headers: noStore });
  }

  // 원자적 점유: 이미 있으면 아무것도 하지 않음(do nothing) → 동시에 두 기기가 눌러도 한쪽만 성공
  let inserted: unknown[] = [];
  try {
    inserted = await q(
      `insert into claims (participant_id, token_hash) values ($1, $2)
       on conflict (participant_id) do nothing returning participant_id`, [pid, hash]);
  } catch {
    // token_hash 유니크 충돌(같은 기기의 동시 요청) → 아래 재확인으로 처리
  }
  let ok = inserted.length > 0;
  if (!ok) {
    const cur = await q<{ token_hash: string }>(`select token_hash from claims where participant_id = $1`, [pid]);
    ok = cur.length > 0 && cur[0].token_hash === hash; // 내 기기의 재입장이면 허용
  }
  if (!ok) return NextResponse.json({ error: "taken" }, { status: 409, headers: noStore });

  const res = NextResponse.json({ ok: true, name: exists[0].name }, { headers: noStore });
  setDeviceCookie(req, res, token);
  return res;
}
