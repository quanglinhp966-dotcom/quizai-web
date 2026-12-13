"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { summarize, type GameState } from "@/lib/game";
import { addAttempt } from "@/lib/attempts";
import { sfx } from "@/lib/sound";
import { OPTION_LABELS } from "@/types/quiz";
import { Confetti } from "./Confetti";

const RADIUS = 54;
const CIRC = 2 * Math.PI * RADIUS;

function message(acc: number) {
  if (acc === 100) return "Hoàn hảo! 🏆";
  if (acc >= 80) return "Xuất sắc! 🎉";
  if (acc >= 60) return "Làm tốt lắm! 👏";
  if (acc >= 40) return "Cố gắng thêm chút nữa nhé 💪";
  return "Đừng nản, thử lại nào! 📚";
}

export function Summary({
  state,
  quizId,
  onRetryWrong,
  onReplay,
}: {
  state: GameState;
  quizId: string;
  onRetryWrong: () => void;
  onReplay: () => void;
}) {
  const stats = summarize(state.answers);
  const [filter, setFilter] = useState<"all" | "wrong">("all");
  const savedRun = useRef<number | null>(null);

  useEffect(() => {
    sfx.finish(stats.accuracy >= 60);
    if (!state.isRetry && savedRun.current !== state.runId) {
      savedRun.current = state.runId;
      addAttempt({
        quizId,
        score: state.score,
        correct: stats.correct,
        total: stats.total,
        accuracy: stats.accuracy,
      });
    }
    // chỉ chạy một lần khi vào màn hình tổng kết
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const items = state.answers
    .map((a, i) => ({ a, n: i + 1 }))
    .filter(({ a }) => (filter === "wrong" ? !a.correct : true));

  return (
    <div className="space-y-6">
      {stats.accuracy >= 70 && <Confetti />}

      <motion.section
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-white/10 bg-brand-800/80 p-6 text-center shadow-2xl"
      >
        <h1 className="text-2xl font-extrabold">{message(stats.accuracy)}</h1>
        {state.isRetry && <p className="text-sm text-white/60">Lượt làm lại các câu sai</p>}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-8">
          <div className="relative h-36 w-36" role="img" aria-label={`Tỷ lệ chính xác ${stats.accuracy}%`}>
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="12" />
              <motion.circle
                cx="60"
                cy="60"
                r={RADIUS}
                fill="none"
                stroke={stats.accuracy >= 60 ? "#26890c" : stats.accuracy >= 40 ? "#d89e00" : "#e21b3c"}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                initial={{ strokeDashoffset: CIRC }}
                animate={{ strokeDashoffset: CIRC * (1 - stats.accuracy / 100) }}
                transition={{ duration: 1.2, ease: "easeOut" }}
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center">
              <div>
                <div className="text-3xl font-extrabold">{stats.accuracy}%</div>
                <div className="text-xs text-white/60">chính xác</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left">
            <Stat label="Tổng điểm" value={state.score.toLocaleString("vi-VN")} icon="⭐" />
            <Stat label="Đúng / Tổng" value={`${stats.correct}/${stats.total}`} icon="✅" />
            <Stat label="Streak cao nhất" value={String(state.bestStreak)} icon="🔥" />
            <Stat
              label="TB mỗi câu"
              value={state.settings.time === 0 ? "—" : `${(stats.avgTimeMs / 1000).toFixed(1)}s`}
              icon="⏱️"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {stats.wrong > 0 && (
            <button
              type="button"
              onClick={() => {
                sfx.click();
                onRetryWrong();
              }}
              className="rounded-xl bg-ans-red px-5 py-3 font-extrabold shadow-[0_4px_0_rgba(0,0,0,0.3)] hover:brightness-110"
            >
              🔁 Làm lại các câu sai ({stats.wrong})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              sfx.click();
              onReplay();
            }}
            className="rounded-xl bg-ans-green px-5 py-3 font-extrabold shadow-[0_4px_0_rgba(0,0,0,0.3)] hover:brightness-110"
          >
            ▶ Chơi lại toàn bộ
          </button>
          <Link href="/" className="rounded-xl bg-white/10 px-5 py-3 font-bold hover:bg-white/20">
            Về thư viện
          </Link>
        </div>
      </motion.section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold">Xem lại từng câu</h2>
          <div className="flex gap-2 text-sm font-bold" role="tablist">
            {(
              [
                ["all", `Tất cả (${stats.total})`],
                ["wrong", `Câu sai (${stats.wrong})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={filter === k}
                onClick={() => setFilter(k)}
                className={`rounded-lg px-3 py-1.5 ${filter === k ? "bg-white text-brand-700" : "bg-white/10 hover:bg-white/20"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {items.length === 0 && <p className="rounded-xl bg-white/5 p-4 text-white/70">Bạn không sai câu nào 🎉</p>}

        {items.map(({ a, n }) => (
          <article
            key={n}
            className={`rounded-2xl border p-4 ${a.correct ? "border-green-500/40 bg-green-900/20" : "border-red-500/40 bg-red-900/20"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-extrabold">
                Câu {n}. {a.question.text}
              </h3>
              <span className="shrink-0 rounded-full bg-black/30 px-2 py-1 text-xs font-bold">
                {a.correct ? `+${a.points.toLocaleString("vi-VN")}` : a.timedOut ? "Hết giờ" : "Sai"}
              </span>
            </div>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {a.question.options.map((o, i) => {
                const isCorrect = i === a.question.correctIndex;
                const isPicked = i === a.selected;
                return (
                  <li
                    key={i}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      isCorrect
                        ? "bg-green-600/40 font-bold"
                        : isPicked
                          ? "bg-red-600/40 line-through"
                          : "bg-white/5 text-white/70"
                    }`}
                  >
                    <b>{OPTION_LABELS[i]}.</b> {o} {isCorrect && "✓"} {isPicked && !isCorrect && "✗ (bạn chọn)"}
                  </li>
                );
              })}
            </ul>
            {a.question.explanation && (
              <p className="mt-2 rounded-lg bg-black/25 px-3 py-2 text-sm">💡 {a.question.explanation}</p>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="rounded-xl bg-white/10 px-4 py-3">
      <div className="text-xs text-white/60">
        {icon} {label}
      </div>
      <div className="text-xl font-extrabold">{value}</div>
    </div>
  );
}
