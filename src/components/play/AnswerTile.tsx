"use client";

import { motion } from "framer-motion";
import { OPTION_LABELS } from "@/types/quiz";

export const TILE_STYLES = [
  { bg: "bg-ans-red", shape: "▲" },
  { bg: "bg-ans-blue", shape: "◆" },
  { bg: "bg-ans-yellow", shape: "●" },
  { bg: "bg-ans-green", shape: "■" },
] as const;

export type TileState = "idle" | "correct" | "wrong" | "dim" | "hidden";

export function AnswerTile({
  index,
  text,
  state,
  disabled,
  onClick,
}: {
  index: number;
  text: string;
  state: TileState;
  disabled: boolean;
  onClick: () => void;
}) {
  const style = TILE_STYLES[index];
  return (
    <motion.button
      type="button"
      data-quiz-tile="true"
      onClick={onClick}
      disabled={disabled || state === "hidden"}
      aria-label={`Đáp án ${OPTION_LABELS[index]}: ${text}`}
      initial={{ opacity: 0, y: 28 }}
      animate={{
        opacity: state === "hidden" ? 0 : state === "dim" ? 0.35 : 1,
        y: 0,
        x: state === "wrong" ? [0, -12, 12, -9, 9, 0] : 0,
        scale: state === "correct" ? [1, 1.05, 1] : state === "hidden" ? 0.9 : 1,
      }}
      transition={{ delay: state === "idle" ? index * 0.07 : 0, duration: state === "wrong" ? 0.45 : 0.3 }}
      whileHover={disabled || state === "hidden" ? undefined : { scale: 1.02 }}
      whileTap={disabled || state === "hidden" ? undefined : { scale: 0.97 }}
      className={`relative flex min-h-[84px] items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg font-extrabold text-white shadow-[0_5px_0_rgba(0,0,0,0.35)] ${style.bg} ${
        state === "correct" ? "ring-4 ring-white" : ""
      } ${state === "hidden" ? "pointer-events-none" : ""}`}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/25 text-xl" aria-hidden>
        {style.shape}
      </span>
      <span className="flex-1 break-words">{text}</span>
      <span className="absolute right-3 top-2 text-xs font-bold text-white/60">{OPTION_LABELS[index]}</span>
      {state === "correct" && (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-xl text-green-600">✓</span>
      )}
      {state === "wrong" && (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-xl text-red-600">✗</span>
      )}
    </motion.button>
  );
}
