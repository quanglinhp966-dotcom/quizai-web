"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import type { Quiz } from "@/types/quiz";
import type { Settings, TimeOption } from "@/lib/game";
import { EXTRA_TIME_SECONDS } from "@/lib/scoring";
import { sfx } from "@/lib/sound";

const TIME_OPTIONS: { value: TimeOption; label: string }[] = [
  { value: "quiz", label: "Theo đề" },
  { value: 10, label: "10s" },
  { value: 20, label: "20s" },
  { value: 30, label: "30s" },
  { value: 60, label: "60s" },
  { value: 0, label: "Tắt đếm giờ" },
];

function Toggle({
  checked,
  onChange,
  label,
  desc,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  desc: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl bg-white/5 px-4 py-3 text-left hover:bg-white/10"
    >
      <span>
        <span className="block font-extrabold">{label}</span>
        <span className="block text-sm text-white/60">{desc}</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? "bg-ans-green" : "bg-white/20"}`}>
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${checked ? "left-6" : "left-1"}`}
        />
      </span>
    </button>
  );
}

export function Lobby({
  quiz,
  settings,
  onChange,
  onStart,
  muted,
  onToggleMute,
  best,
}: {
  quiz: Quiz;
  settings: Settings;
  onChange: (s: Settings) => void;
  onStart: () => void;
  muted: boolean;
  onToggleMute: () => void;
  best?: { score: number; accuracy: number };
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-xl space-y-5 rounded-3xl border border-white/10 bg-brand-800/80 p-6 shadow-2xl"
    >
      <div className="text-center">
        <div className="text-5xl">🎮</div>
        <h1 className="mt-2 text-2xl font-extrabold">{quiz.title}</h1>
        <p className="text-white/70">
          {quiz.questions.length} câu hỏi
          {best ? ` • 🏆 Điểm cao nhất: ${best.score.toLocaleString("vi-VN")} (${best.accuracy}%)` : ""}
        </p>
      </div>

      <section className="space-y-2" aria-label="Tùy chọn nhanh">
        <h2 className="text-sm font-bold uppercase tracking-wide text-white/60">Tùy chọn nhanh</h2>
        <Toggle
          checked={settings.shuffleQuestions}
          onChange={(v) => onChange({ ...settings, shuffleQuestions: v })}
          label="Xáo trộn câu hỏi"
          desc="Thứ tự câu hỏi ngẫu nhiên mỗi lượt chơi"
        />
        <Toggle
          checked={settings.shuffleOptions}
          onChange={(v) => onChange({ ...settings, shuffleOptions: v })}
          label="Xáo trộn đáp án A/B/C/D"
          desc="Vị trí các đáp án thay đổi ngẫu nhiên"
        />
        <div className="rounded-xl bg-white/5 px-4 py-3">
          <span className="block font-extrabold">Thời gian mỗi câu</span>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Thời gian mỗi câu">
            {TIME_OPTIONS.map((o) => (
              <button
                key={String(o.value)}
                type="button"
                role="radio"
                aria-checked={settings.time === o.value}
                onClick={() => onChange({ ...settings, time: o.value })}
                className={`rounded-lg px-3 py-2 text-sm font-bold transition ${
                  settings.time === o.value ? "bg-white text-brand-700" : "bg-white/10 hover:bg-white/20"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <ul className="space-y-1 rounded-xl bg-black/20 p-4 text-sm text-white/80">
        <li>⚡ Trả lời càng nhanh điểm càng cao (tối đa 1000/câu).</li>
        <li>🔥 Đúng liên tiếp để tăng chuỗi Streak và nhận thêm điểm thưởng.</li>
        <li>
          🎁 Mỗi power-up (50/50, x2 điểm, +{EXTRA_TIME_SECONDS}s) dùng được 1 lần; đạt streak 3 được thưởng thêm 1 lượt.
        </li>
        <li>⌨️ Phím tắt: 1–4 hoặc A–D để chọn đáp án, Enter để sang câu tiếp.</li>
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onToggleMute}
          aria-pressed={muted}
          className="rounded-xl bg-white/10 px-4 py-3 font-bold hover:bg-white/20"
        >
          {muted ? "🔇 Âm thanh: Tắt" : "🔊 Âm thanh: Bật"}
        </button>
        <button
          type="button"
          onClick={() => {
            if (muted) {
              onToggleMute();
            } else {
              sfx.unlock();
              sfx.beep();
            }
          }}
          className="rounded-xl bg-white/10 px-4 py-3 font-bold hover:bg-white/20"
          title="Phát tiếng bíp ngắn để kiểm tra âm thanh"
        >
          🔔 Thử âm thanh
        </button>
        <button
          type="button"
          onClick={onStart}
          className="min-w-[180px] flex-1 rounded-xl bg-ans-green px-6 py-3 text-lg font-extrabold shadow-[0_5px_0_rgba(0,0,0,0.3)] hover:brightness-110"
        >
          ▶ Bắt đầu chơi
        </button>
      </div>
      <Link href="/" className="block text-center text-sm text-white/60 hover:text-white">
        ← Về thư viện đề
      </Link>
    </motion.div>
  );
}
