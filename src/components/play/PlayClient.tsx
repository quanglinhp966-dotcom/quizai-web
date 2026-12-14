"use client";

import { useReducer, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useAttempts, useMuted } from "@/hooks/usePlayHooks";
import { bestAttempt } from "@/lib/attempts";
import {
  DEFAULT_SETTINGS,
  buildPlayQuestions,
  buildRetryQuestions,
  initialState,
  reducer,
  type Settings,
} from "@/lib/game";
import { sfx } from "@/lib/sound";
import type { Quiz } from "@/types/quiz";
import { Countdown } from "./Countdown";
import { Lobby } from "./Lobby";
import { QuestionScreen } from "./QuestionScreen";
import { Summary } from "./Summary";
import { ThemeButton } from "@/components/ThemeProvider";

export function PlayClient({ quiz }: { quiz: Quiz }) {
  const router = useRouter();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [muted, toggleMute] = useMuted();
  const attempts = useAttempts();
  const best = bestAttempt(attempts, quiz.id);

  if (quiz.questions.length === 0) {
    return (
      <div className="rounded-2xl bg-white/5 p-8 text-center">
        <p className="text-lg font-bold">Đề này chưa có câu hỏi nào.</p>
        <Link href={`/quiz/${quiz.id}`} className="mt-3 inline-block rounded-xl bg-white px-4 py-2 font-bold text-brand-700">
          Sửa đề
        </Link>
      </div>
    );
  }

  const start = () => {
    sfx.unlock();
    sfx.click();
    dispatch({ type: "START", settings, queue: buildPlayQuestions(quiz.questions, settings) });
  };

  const replay = () => {
    dispatch({ type: "START", settings: state.settings, queue: buildPlayQuestions(quiz.questions, state.settings) });
  };

  const retryWrong = () => {
    const wrong = state.answers.filter((a) => !a.correct).map((a) => a.question);
    if (wrong.length === 0) return;
    dispatch({
      type: "START",
      settings: state.settings,
      queue: buildRetryQuestions(wrong, state.settings),
      isRetry: true,
    });
  };

  const quit = () => {
    if (window.confirm("Thoát khỏi lượt chơi? Tiến độ hiện tại sẽ không được lưu.")) router.push("/");
  };

  if (state.phase === "lobby") {
    return (
      <Lobby
        quiz={quiz}
        settings={settings}
        onChange={setSettings}
        onStart={start}
        muted={muted}
        onToggleMute={toggleMute}
        best={best ? { score: best.score, accuracy: best.accuracy } : undefined}
      />
    );
  }

  if (state.phase === "countdown") {
    return <Countdown key={state.runId} onDone={() => dispatch({ type: "BEGIN" })} />;
  }

  if (state.phase === "summary") {
    return <Summary key={state.runId} state={state} quizId={quiz.id} onRetryWrong={retryWrong} onReplay={replay} />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <button type="button" onClick={quit} className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20">
          ✕ Thoát
        </button>
        <span className="rounded-lg bg-white/10 px-3 py-2" aria-live="polite">
          Câu {state.index + 1}/{state.queue.length}
          {state.isRetry ? " • làm lại" : ""}
        </span>
        <AnimatePresence>
          {state.streak >= 2 && (
            <motion.span
              key={state.streak}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-lg bg-orange-500/80 px-3 py-2"
            >
              🔥 {state.streak}
            </motion.span>
          )}
        </AnimatePresence>
        <motion.span
          key={state.score}
          initial={{ scale: 1.25 }}
          animate={{ scale: 1 }}
          className="rounded-lg bg-ans-yellow/90 px-3 py-2 text-brand-900"
        >
          ⭐ {state.score.toLocaleString("vi-VN")}
        </motion.span>
        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={muted ? "Bật âm thanh" : "Tắt âm thanh"}
          className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20"
        >
          {muted ? "🔇" : "🔊"}
        </button>
        <ThemeButton compact />
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${state.runId}-${state.index}`}
          initial={{ opacity: 0, x: 60 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -60 }}
          transition={{ duration: 0.25 }}
        >
          <QuestionScreen state={state} dispatch={dispatch} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
