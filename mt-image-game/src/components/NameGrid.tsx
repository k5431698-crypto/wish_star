"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Participant } from "@/lib/constants";

interface Props {
  people: Participant[];
  selectedId?: number | null;
  onSelect: (p: Participant) => void;
  isTaken?: (p: Participant) => boolean;
  mineId?: number | null;
  minRow?: number; // 한 칸의 최소 높이(px). 이보다 작아지면 16명씩 2페이지 모드
}

// 32명을 4열 x 8행 격자로 한 화면에 표시. 화면이 너무 낮으면 16명씩 2페이지(4x4)로 전환.
export default function NameGrid({ people, selectedId, onSelect, isTaken, mineId, minRow = 44 }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [paged, setPaged] = useState(false);
  const [page, setPage] = useState(0);
  const GAP = 6;

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const h = el.clientHeight;
      const rows = Math.ceil(people.length / 4) || 8;
      // 탭 버튼 영역을 뺀 뒤에도 한 칸이 minRow 이상 나오는지로 판단
      const rowH = (h - GAP * (rows - 1)) / rows;
      setPaged(rowH < minRow);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [people.length, minRow]);

  // 선택된 사람이 있는 페이지로 자동 이동
  useEffect(() => {
    if (!paged || selectedId == null) return;
    const idx = people.findIndex((p) => p.id === selectedId);
    if (idx >= 0) setPage(idx < 16 ? 0 : 1);
  }, [paged, selectedId, people]);

  const view = paged ? people.slice(page * 16, page * 16 + 16) : people;
  const rows = Math.ceil(view.length / 4);

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-2">
      {paged && (
        <div className="flex gap-2 shrink-0">
          {[0, 1].map((i) => (
            <button key={i} onClick={() => setPage(i)} className="btn-ghost flex-1"
              style={page === i ? { background: "#7c3aed", borderColor: "#a78bfa", color: "#fff" } : undefined}>
              {i === 0 ? "1~16명" : "17~32명"}
            </button>
          ))}
        </div>
      )}
      <div ref={wrap} className="flex-1 min-h-0">
        <div className="grid h-full" style={{ gridTemplateColumns: "repeat(4, minmax(0,1fr))", gridTemplateRows: `repeat(${rows || 1}, minmax(0,1fr))`, gap: GAP }}>
          {view.map((p) => {
            const taken = isTaken?.(p) ?? false;
            const sel = selectedId === p.id;
            return (
              <button key={p.id} onClick={() => onSelect(p)} aria-pressed={sel}
                className={`name-btn ${sel ? "selected" : ""} ${taken ? "taken" : ""} ${mineId === p.id ? "mine" : ""}`}>
                {p.name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
