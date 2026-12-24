"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Drag {
  readonly from: number;
  /** Place the stop would take. */
  readonly to: number;
  readonly dy: number;
}

/**
 * Reorders a list by its handles, with a finger, a pen or a mouse. The list
 * item must carry `data-reorder`. Arrow keys on the handle do the same.
 */
export function useReorder(onMove: (from: number, to: number) => void) {
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const origin = useRef<{ y: number; middles: number[]; pointer: number; clientY: number } | null>(null);
  const current = useRef<Drag | null>(null);

  const set = (next: Drag | null) => {
    current.current = next;
    setDrag(next);
  };

  const follow = useCallback((clientY: number) => {
    const start = origin.current;
    const now = current.current;
    if (!start || !now) return;
    start.clientY = clientY;
    const dy = clientY + window.scrollY - start.y;
    const middle = start.middles[now.from] + dy;
    let to = start.middles.filter((m, i) => i !== now.from && m < middle).length;
    to = Math.min(start.middles.length - 1, Math.max(0, to));
    set({ from: now.from, to, dy });
  }, []);

  /** Near the edge of the screen, the page follows the finger. */
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    let frame = requestAnimationFrame(function step() {
      const y = origin.current?.clientY ?? 0;
      const speed = y < 110 ? -9 : y > window.innerHeight - 110 ? 9 : 0;
      if (speed) {
        window.scrollBy(0, speed);
        follow(y);
      }
      frame = requestAnimationFrame(step);
    });
    const cancel = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      origin.current = null;
      set(null);
    };
    window.addEventListener("keydown", cancel);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", cancel);
    };
  }, [dragging, follow]);

  const handle = (index: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || !listRef.current) return;
      const items = [...listRef.current.querySelectorAll<HTMLElement>(":scope > [data-reorder]")];
      e.currentTarget.setPointerCapture(e.pointerId);
      origin.current = {
        y: e.clientY + window.scrollY,
        clientY: e.clientY,
        pointer: e.pointerId,
        middles: items.map((el) => {
          const box = el.getBoundingClientRect();
          return box.top + window.scrollY + box.height / 2;
        }),
      };
      current.current = { from: index, to: index, dy: 0 };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const start = origin.current;
      if (!start || e.pointerId !== start.pointer) return;
      // A tap is not a move.
      if (!drag && Math.abs(e.clientY + window.scrollY - start.y) < 5) return;
      follow(e.clientY);
    },
    onPointerUp: () => {
      const end = current.current;
      origin.current = null;
      set(null);
      if (end && end.to !== end.from) onMove(end.from, end.to);
    },
    onPointerCancel: () => {
      origin.current = null;
      set(null);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      if (!step) return;
      e.preventDefault();
      onMove(index, index + step);
    },
  });

  return { listRef, drag, handle };
}
