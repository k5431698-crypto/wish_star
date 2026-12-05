import { NextRequest, NextResponse } from "next/server";
import { checkAdminPassword, issueAdminCookie, sameOrigin } from "@/lib/auth";

export const dynamic = "force-dynamic";

// 아주 단순한 무차별 대입 방어(서버 인스턴스별 메모리): IP당 10분에 10번 실패하면 잠금
const fails = new Map<string, { n: number; t: number }>();

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const now = Date.now();
  const f = fails.get(ip);
  if (f && now - f.t < 600_000 && f.n >= 10) return NextResponse.json({ error: "locked" }, { status: 429 });

  let pw = "";
  try { pw = String((await req.json()).password ?? ""); } catch {}
  await new Promise((r) => setTimeout(r, 300));
  if (!checkAdminPassword(pw)) {
    fails.set(ip, { n: f && now - f.t < 600_000 ? f.n + 1 : 1, t: f && now - f.t < 600_000 ? f.t : now });
    return NextResponse.json({ error: "wrong_password" }, { status: 401 });
  }
  fails.delete(ip);
  const res = NextResponse.json({ ok: true });
  issueAdminCookie(req, res);
  return res;
}
