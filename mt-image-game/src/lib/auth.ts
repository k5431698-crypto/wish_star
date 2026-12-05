import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { NextRequest, NextResponse } from "next/server";

export const DEVICE_COOKIE = "mt_dev";
export const ADMIN_COOKIE = "mt_admin";
const ADMIN_TTL_S = 60 * 60 * 12; // 관리자 세션 12시간

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET(16자 이상) 환경변수가 필요합니다");
  return "dev-only-secret-not-for-production";
}

export function isHttps(req: NextRequest): boolean {
  return req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:";
}

// ---- 기기 토큰: 임의의 값 → DB 에는 HMAC 해시만 저장 ----
export function newDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}
export function hashToken(token: string): string {
  return createHmac("sha256", secret()).update("dev:" + token).digest("hex");
}
export function validToken(t: string | undefined): t is string {
  return !!t && /^[A-Za-z0-9_-]{40,60}$/.test(t);
}
export function setDeviceCookie(req: NextRequest, res: NextResponse, token: string) {
  res.cookies.set(DEVICE_COOKIE, token, {
    httpOnly: true, secure: isHttps(req), sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
}

// ---- 관리자: 서버가 비밀번호 검증 후 서명된 HttpOnly 쿠키 발급 ----
function sign(payload: string): string {
  return createHmac("sha256", secret()).update("adm:" + payload).digest("base64url");
}
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}
export function checkAdminPassword(pw: string): boolean {
  const real = process.env.ADMIN_PASSWORD;
  if (!real || real.length < 6) return false; // 비밀번호 미설정/너무 짧으면 로그인 불가
  return safeEqual(pw, real);
}
export function issueAdminCookie(req: NextRequest, res: NextResponse) {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + ADMIN_TTL_S, n: randomBytes(8).toString("hex") })).toString("base64url");
  res.cookies.set(ADMIN_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, secure: isHttps(req), sameSite: "strict", path: "/", maxAge: ADMIN_TTL_S,
  });
}
export function clearAdminCookie(res: NextResponse) {
  res.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}
export function isAdmin(req: NextRequest): boolean {
  const v = req.cookies.get(ADMIN_COOKIE)?.value;
  if (!v) return false;
  const [payload, sig] = v.split(".");
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return false;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof exp === "number" && exp > Date.now() / 1000;
  } catch { return false; }
}

// 같은 사이트에서 온 요청만 허용 (CSRF 보조 방어)
export function sameOrigin(req: NextRequest): boolean {
  const o = req.headers.get("origin");
  if (!o) return true; // 같은 출처 fetch 는 GET 이외에 Origin 을 보냄. 없으면(예: curl) 쿠키 SameSite 에 맡김
  try { return new URL(o).host === req.headers.get("host"); } catch { return false; }
}
