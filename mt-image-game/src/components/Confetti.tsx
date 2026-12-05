"use client";
import { useEffect, useRef } from "react";

// 의존성 없는 간단한 폭죽 효과. burst 값이 바뀔 때마다 한 번 터진다.
export default function Confetti({ burst }: { burst: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!burst) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    const colors = ["#fbbf24", "#a78bfa", "#f472b6", "#34d399", "#60a5fa", "#fff"];
    const mk = (x: number, dir: number) => Array.from({ length: 70 }, () => ({
      x, y: innerHeight * 0.75, vx: dir * (2 + Math.random() * 7) + (Math.random() - .5) * 3, vy: -(9 + Math.random() * 11),
      s: 5 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - .5) * .4, col: colors[(Math.random() * colors.length) | 0],
    }));
    let ps = [...mk(innerWidth * 0.12, 1), ...mk(innerWidth * 0.88, -1), ...mk(innerWidth * 0.5, 0)];
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of ps) {
        p.vy += 0.32; p.x += p.vx; p.y += p.vy; p.vx *= 0.992; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.col;
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
      }
      ps = ps.filter((p) => p.y < innerHeight + 30);
      if (ps.length && t - t0 < 6000) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, innerWidth, innerHeight);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [burst]);
  return <canvas ref={ref} style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 40 }} />;
}
