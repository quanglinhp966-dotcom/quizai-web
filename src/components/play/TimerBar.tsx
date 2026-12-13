"use client";

import { useEffect, useRef, type MutableRefObject } from "react";

/**
 * Thanh đếm ngược. Dùng requestAnimationFrame, cộng dồn thời gian đã trôi (nên tạm dừng được
 * và đổi giới hạn giữa chừng khi dùng power-up +thời gian). Component được tạo lại cho mỗi câu.
 * `remainingRef` luôn chứa số ms còn lại để lúc trả lời tính điểm theo tốc độ.
 */
export function TimerBar({
  limitMs,
  running,
  remainingRef,
  onExpire,
  onSecond,
}: {
  limitMs: number;
  running: boolean;
  remainingRef: MutableRefObject<number>;
  onExpire: () => void;
  onSecond: (secondsLeft: number) => void;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const elapsedRef = useRef(0);
  const firedRef = useRef(false);
  const lastSecRef = useRef(-1);
  const expireRef = useRef(onExpire);
  const secondRef = useRef(onSecond);

  useEffect(() => {
    expireRef.current = onExpire;
    secondRef.current = onSecond;
  });

  useEffect(() => {
    if (limitMs <= 0) return;
    let raf = 0;
    let last = performance.now();

    const paint = () => {
      const remaining = Math.max(0, limitMs - elapsedRef.current);
      remainingRef.current = remaining;
      const pct = (remaining / limitMs) * 100;
      const bar = barRef.current;
      if (bar) {
        bar.style.width = `${pct}%`;
        bar.style.backgroundColor = pct > 50 ? "#26890c" : pct > 25 ? "#d89e00" : "#e21b3c";
      }
      const secs = Math.ceil(remaining / 1000);
      if (textRef.current) textRef.current.textContent = `${secs}s`;
      return secs;
    };

    const loop = (now: number) => {
      if (running) {
        elapsedRef.current += now - last;
        const secs = paint();
        if (secs !== lastSecRef.current) {
          lastSecRef.current = secs;
          if (secs > 0 && secs <= 5) secondRef.current(secs);
        }
        if (elapsedRef.current >= limitMs && !firedRef.current) {
          firedRef.current = true;
          expireRef.current();
          return;
        }
      }
      last = now;
      raf = requestAnimationFrame(loop);
    };
    paint();
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [limitMs, running, remainingRef]);

  if (limitMs <= 0) {
    return (
      <div className="flex items-center gap-3">
        <div className="h-4 flex-1 rounded-full bg-white/10" />
        <span className="w-20 text-right text-sm font-bold text-white/70">Không giới hạn</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3" role="timer" aria-label="Thời gian còn lại">
      <div className="h-4 flex-1 overflow-hidden rounded-full bg-white/10">
        <div ref={barRef} className="h-full rounded-full" style={{ width: "100%", backgroundColor: "#26890c" }} />
      </div>
      <span ref={textRef} className="w-20 text-right text-xl font-extrabold tabular-nums">
        {Math.ceil(limitMs / 1000)}s
      </span>
    </div>
  );
}
