"use client";

import { motion } from "framer-motion";
import { canUsePower, type GameState, type PowerKey } from "@/lib/game";
import { EXTRA_TIME_SECONDS } from "@/lib/scoring";

const ITEMS: { key: PowerKey; label: string; icon: string; hint: string }[] = [
  { key: "fifty", label: "50/50", icon: "✂️", hint: "Loại bỏ 2 đáp án sai" },
  { key: "double", label: "x2 điểm", icon: "💎", hint: "Nhân đôi điểm câu này nếu đúng" },
  { key: "time", label: `+${EXTRA_TIME_SECONDS}s`, icon: "⏳", hint: `Cộng thêm ${EXTRA_TIME_SECONDS} giây` },
];

export function PowerUpBar({ state, onUse }: { state: GameState; onUse: (key: PowerKey) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {ITEMS.map((it) => {
        const usable = canUsePower(state, it.key);
        const active = it.key === "double" && state.doubleActive;
        const left = state.powerUps[it.key];
        return (
          <motion.button
            key={it.key}
            type="button"
            disabled={!usable}
            onClick={() => onUse(it.key)}
            title={it.hint}
            whileTap={usable ? { scale: 0.92 } : undefined}
            animate={active ? { scale: [1, 1.12, 1] } : undefined}
            className={`relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-extrabold transition ${
              active
                ? "bg-ans-yellow text-brand-900 ring-2 ring-white"
                : usable
                  ? "bg-white/15 hover:bg-white/25"
                  : "bg-white/5 opacity-40"
            }`}
          >
            <span aria-hidden>{it.icon}</span>
            {it.label}
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-black/30 px-1 text-xs">{left}</span>
          </motion.button>
        );
      })}
      {state.bonus > 0 && (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="rounded-xl bg-ans-green/30 px-3 py-2 text-sm font-bold text-green-200"
          title="Dùng cho bất kỳ power-up nào khi đã hết lượt"
        >
          🎁 +{state.bonus} lượt thưởng
        </motion.span>
      )}
    </div>
  );
}
