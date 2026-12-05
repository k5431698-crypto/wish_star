"use client";
import { useCallback, useEffect, useRef, useState } from "react";

// 서버 상태를 가져오는 공통 훅.
// - 주기적 조회(폴링) + Supabase Realtime 신호(선택)로 즉시 갱신
// - 연결이 끊기면 connected=false → "연결 확인 중" 표시, 복구되면 최신 상태를 다시 조회
export function useLiveState<T>(url: string, intervalFor: (s: T | null) => number, onUnauthorized?: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [connected, setConnected] = useState(true);
  const [fetchedAt, setFetchedAt] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataRef = useRef<T | null>(null);
  const failures = useRef(0);
  const inflight = useRef(false);
  const alive = useRef(true);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    const my = ++seq.current;
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 7000);
      const r = await fetch(url, { cache: "no-store", credentials: "same-origin", signal: ctl.signal });
      clearTimeout(to);
      if (r.status === 401) { onUnauthorized?.(); throw new Error("401"); }
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as T;
      if (my === seq.current && alive.current) {
        dataRef.current = j; setData(j); setFetchedAt(performance.now()); failures.current = 0; setConnected(true);
      }
    } catch {
      failures.current += 1;
      if (failures.current >= 1 && alive.current) setConnected(false);
    } finally {
      inflight.current = false;
      if (alive.current) {
        if (timer.current) clearTimeout(timer.current);
        const base = intervalFor(dataRef.current);
        const wait = failures.current ? Math.min(1000 * (1 + failures.current), 4000) : base;
        timer.current = setTimeout(refresh, wait);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  useEffect(() => {
    alive.current = true;
    refresh();
    const kick = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", kick);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", kick);
    window.addEventListener("pageshow", kick);

    // 선택: Supabase Realtime (공개 상태 game 표의 변경 신호만 받음 → 받으면 서버에서 다시 조회)
    let cleanup = () => {};
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const sbKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (sbUrl && sbKey) {
      import("@supabase/supabase-js").then(({ createClient }) => {
        if (!alive.current) return;
        const sb = createClient(sbUrl, sbKey, { auth: { persistSession: false } });
        const ch = sb.channel("mt-game")
          .on("postgres_changes", { event: "*", schema: "public", table: "game" }, () => refresh())
          .subscribe((status) => { if (status === "SUBSCRIBED") refresh(); });
        cleanup = () => { sb.removeChannel(ch); };
      }).catch(() => {});
    }
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", kick);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", kick);
      window.removeEventListener("pageshow", kick);
      cleanup();
    };
  }, [refresh]);

  return { data, connected, fetchedAt, refresh };
}
