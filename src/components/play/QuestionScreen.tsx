"use client";

import { useCallback, useEffect, useRef, type Dispatch } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { canUsePower, limitMsOf, shuffleArray, type Action, type GameState, type PowerKey } from "@/lib/game";
import { sfx } from "@/lib/sound";
import { AnswerTile, type TileState } from "./AnswerTile";
import { PowerUpBar } from "./PowerUpBar";
import { TimerBar } from "./TimerBar";

export function QuestionScreen({ state, dispatch }: { state: GameState; dispatch: Dispatch<Action> }) {
  const q = state.queue[state.index];
  const limitMs = limitMsOf(q, state.extraSec);
  const remainingRef = useRef(limitMs);
  const answering = state.phase === "question";
  const last = state.last;
  const isLast = state.index + 1 >= state.queue.length;

  const answer = useCallback(
    (selected: number | null) => {
      dispatch({
        type: "ANSWER",
        selected,
        remainingMs: selected === null ? 0 : remainingRef.current,
        limitMs,
      });
    },
    [dispatch, limitMs],
  );

  const next = useCallback(() => {
    sfx.click();
    dispatch({ type: "NEXT" });
  }, [dispatch]);

  const activate = (key: PowerKey) => {
    if (!canUsePower(state, key)) return;
    let hide: number[] | undefined;
    if (key === "fifty") {
      const wrong = [0, 1, 2, 3].filter((i) => i !== q.correctIndex && !state.hidden.includes(i));
      hide = shuffleArray(wrong).slice(0, 2);
    }
    sfx.powerup();
    dispatch({ type: "USE_POWER", key, hide });
  };

  // Phím tắt: 1-4 / A-D chọn đáp án, Enter/Space sang câu tiếp
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (state.phase === "question") {
        const map: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3, a: 0, b: 1, c: 2, d: 3 };
        const idx = map[e.key.toLowerCase()];
        if (idx !== undefined && !state.hidden.includes(idx)) {
          e.preventDefault();
          sfx.unlock();
          sfx.click();
          answer(idx);
        }
      } else if (state.phase === "feedback" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.phase, state.hidden, answer, next]);

  // Âm thanh phản hồi sau khi trả lời
  useEffect(() => {
    if (!last) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (last.answer.correct) {
      sfx.correct();
      if (last.bonusAwarded) timers.push(setTimeout(() => sfx.bonus(), 350));
      else if (state.streak >= 2) timers.push(setTimeout(() => sfx.streak(state.streak), 300));
    } else if (last.answer.timedOut) {
      sfx.timeUp();
    } else {
      sfx.wrong();
    }
    return () => timers.forEach(clearTimeout);
  }, [last, state.streak]);

  const tileState = (i: number): TileState => {
    if (state.hidden.includes(i)) return "hidden";
    if (answering) return "idle";
    if (i === q.correctIndex) return "correct";
    if (i === last?.answer.selected) return "wrong";
    return "dim";
  };

  return (
    <div className="space-y-4">
      <TimerBar
        limitMs={limitMs}
        running={answering}
        remainingRef={remainingRef}
        onExpire={() => answer(null)}
        onSecond={() => sfx.tick()}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="grid min-h-[130px] place-items-center rounded-3xl border border-white/10 bg-brand-800/80 p-6 text-center shadow-xl"
      >
        <h2 className="text-xl font-extrabold leading-snug sm:text-3xl">{q.text}</h2>
      </motion.div>

      <div className="grid gap-3 sm:grid-cols-2">
        {q.options.map((opt, i) => (
          <AnswerTile
            key={i}
            index={i}
            text={opt}
            state={tileState(i)}
            disabled={!answering}
            onClick={() => {
              sfx.unlock();
              sfx.click();
              answer(i);
            }}
          />
        ))}
      </div>

      <PowerUpBar state={state} onUse={activate} />

      <AnimatePresence>
        {last && (
          <motion.div
            key="feedback"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-2xl border-2 p-4 ${
              last.answer.correct ? "border-green-400 bg-green-900/40" : "border-red-400 bg-red-900/40"
            }`}
            role="status"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-2xl font-extrabold">
                  {last.answer.correct ? "🎉 Chính xác!" : last.answer.timedOut ? "⏰ Hết giờ!" : "❌ Chưa đúng"}
                </p>
                {last.answer.correct && (
                  <p className="text-lg font-bold text-yellow-300">
                    +{last.answer.points.toLocaleString("vi-VN")} điểm{last.answer.doubled ? " (x2)" : ""}
                    {state.streak >= 2 ? ` • 🔥 Streak ${state.streak}` : ""}
                  </p>
                )}
                {!last.answer.correct && last.streakBroken && (
                  <p className="text-sm text-red-200">Chuỗi streak đã bị ngắt.</p>
                )}
                {last.bonusAwarded && (
                  <p className="text-sm font-bold text-green-300">🎁 Streak 3! Bạn được thưởng thêm 1 lượt dùng power-up.</p>
                )}
              </div>
              <button
                type="button"
                onClick={next}
                className="rounded-xl bg-white px-5 py-3 font-extrabold text-brand-700 shadow-[0_4px_0_rgba(0,0,0,0.3)] hover:bg-white/90"
              >
                {isLast ? "Xem kết quả 🏁" : "Câu tiếp theo →"}
              </button>
            </div>
            {q.explanation && (
              <p className="mt-3 rounded-lg bg-black/25 px-3 py-2 text-sm text-white/90">💡 {q.explanation}</p>
            )}
            <p className="mt-2 text-xs text-white/50">Nhấn Enter để tiếp tục</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
