import { EXTRA_TIME_SECONDS, STREAK_BONUS_AT, computePoints } from "@/lib/scoring";
import type { Question } from "@/types/quiz";

/** "quiz" = dùng thời gian riêng của từng câu; 0 = tắt đếm giờ */
export type TimeOption = "quiz" | 10 | 20 | 30 | 60 | 0;

export type Settings = {
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  time: TimeOption;
};

export const DEFAULT_SETTINGS: Settings = { shuffleQuestions: false, shuffleOptions: false, time: "quiz" };

export type PlayQuestion = {
  id: string;
  text: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  /** Giây; 0 = không giới hạn */
  timeLimit: number;
};

export type PowerKey = "fifty" | "double" | "time";

export type Answer = {
  question: PlayQuestion;
  selected: number | null;
  correct: boolean;
  timedOut: boolean;
  points: number;
  timeMs: number;
  doubled: boolean;
};

export type LastResult = {
  answer: Answer;
  bonusAwarded: boolean;
  streakBroken: boolean;
};

export type GameState = {
  phase: "lobby" | "countdown" | "question" | "feedback" | "summary";
  runId: number;
  isRetry: boolean;
  settings: Settings;
  queue: PlayQuestion[];
  index: number;
  score: number;
  streak: number;
  bestStreak: number;
  answers: Answer[];
  powerUps: Record<PowerKey, number>;
  /** Lượt dùng thưởng (dùng cho bất kỳ power-up nào) khi đạt streak */
  bonus: number;
  hidden: number[];
  doubleActive: boolean;
  extraSec: number;
  usedThisQ: Record<PowerKey, boolean>;
  last: LastResult | null;
};

export type Action =
  | { type: "START"; settings: Settings; queue: PlayQuestion[]; isRetry?: boolean }
  | { type: "BEGIN" }
  | { type: "USE_POWER"; key: PowerKey; hide?: number[] }
  | { type: "ANSWER"; selected: number | null; remainingMs: number; limitMs: number }
  | { type: "NEXT" }
  | { type: "LOBBY" };

const FRESH_POWER: Record<PowerKey, number> = { fifty: 1, double: 1, time: 1 };
const NO_USE: Record<PowerKey, boolean> = { fifty: false, double: false, time: false };

export const initialState: GameState = {
  phase: "lobby",
  runId: 0,
  isRetry: false,
  settings: DEFAULT_SETTINGS,
  queue: [],
  index: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  answers: [],
  powerUps: FRESH_POWER,
  bonus: 0,
  hidden: [],
  doubleActive: false,
  extraSec: 0,
  usedThisQ: NO_USE,
  last: null,
};

export function shuffleArray<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildPlayQuestions(
  questions: Question[],
  settings: Settings,
  rng: () => number = Math.random,
): PlayQuestion[] {
  const list = settings.shuffleQuestions ? shuffleArray(questions, rng) : [...questions];
  return list.map((q) => {
    const order = settings.shuffleOptions ? shuffleArray([0, 1, 2, 3], rng) : [0, 1, 2, 3];
    return {
      id: q.id,
      text: q.text,
      options: order.map((i) => q.options[i]) as PlayQuestion["options"],
      correctIndex: order.indexOf(q.correctIndex),
      explanation: q.explanation,
      timeLimit: settings.time === "quiz" ? q.timeLimit : settings.time,
    };
  });
}

/** Tạo lượt chơi lại từ các câu sai (xáo lại theo tùy chọn, giữ nguyên thời gian đã áp dụng) */
export function buildRetryQuestions(
  wrong: PlayQuestion[],
  settings: Settings,
  rng: () => number = Math.random,
): PlayQuestion[] {
  const asQuestions = wrong.map((p) => ({
    id: p.id,
    text: p.text,
    options: p.options,
    correctIndex: p.correctIndex as Question["correctIndex"],
    explanation: p.explanation,
    timeLimit: p.timeLimit,
  }));
  return buildPlayQuestions(asQuestions, { ...settings, time: "quiz" }, rng);
}

/** Giới hạn thời gian (ms) của câu hiện tại, kể cả thời gian cộng thêm; 0 = không giới hạn */
export function limitMsOf(q: PlayQuestion, extraSec: number): number {
  return q.timeLimit > 0 ? (q.timeLimit + extraSec) * 1000 : 0;
}

export function summarize(answers: Answer[]) {
  const total = answers.length;
  const correct = answers.filter((a) => a.correct).length;
  const accuracy = total ? Math.round((correct / total) * 100) : 0;
  const avgTimeMs = total ? answers.reduce((s, a) => s + a.timeMs, 0) / total : 0;
  return { total, correct, wrong: total - correct, accuracy, avgTimeMs };
}

export function canUsePower(state: GameState, key: PowerKey): boolean {
  if (state.phase !== "question") return false;
  if (state.usedThisQ[key]) return false;
  if (state.powerUps[key] <= 0 && state.bonus <= 0) return false;
  if (key === "time" && state.queue[state.index]?.timeLimit === 0) return false;
  return true;
}

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case "START":
      return {
        ...initialState,
        phase: "countdown",
        runId: state.runId + 1,
        isRetry: !!action.isRetry,
        settings: action.settings,
        queue: action.queue,
      };

    case "BEGIN":
      return state.phase === "countdown" ? { ...state, phase: "question" } : state;

    case "USE_POWER": {
      if (!canUsePower(state, action.key)) return state;
      const q = state.queue[state.index];
      let powerUps = state.powerUps;
      let bonus = state.bonus;
      if (powerUps[action.key] > 0) powerUps = { ...powerUps, [action.key]: powerUps[action.key] - 1 };
      else bonus -= 1;
      const next = { ...state, powerUps, bonus, usedThisQ: { ...state.usedThisQ, [action.key]: true } };
      if (action.key === "fifty") {
        const hide = (action.hide ?? [])
          .filter((i, k, arr) => i !== q.correctIndex && i >= 0 && i < 4 && arr.indexOf(i) === k)
          .filter((i) => !state.hidden.includes(i))
          .slice(0, 2);
        return { ...next, hidden: [...state.hidden, ...hide] };
      }
      if (action.key === "double") return { ...next, doubleActive: true };
      return { ...next, extraSec: state.extraSec + EXTRA_TIME_SECONDS };
    }

    case "ANSWER": {
      if (state.phase !== "question") return state;
      const q = state.queue[state.index];
      const timedOut = action.selected === null;
      const correct = !timedOut && action.selected === q.correctIndex;
      let points = 0;
      let streak = 0;
      let bonus = state.bonus;
      let bonusAwarded = false;
      if (correct) {
        streak = state.streak + 1;
        points = computePoints({
          remainingMs: action.remainingMs,
          limitMs: action.limitMs,
          streak,
          doubled: state.doubleActive,
        }).points;
        if (streak === STREAK_BONUS_AT) {
          bonus += 1;
          bonusAwarded = true;
        }
      }
      const timeMs = action.limitMs > 0 ? Math.max(0, action.limitMs - action.remainingMs) : 0;
      const answer: Answer = {
        question: q,
        selected: action.selected,
        correct,
        timedOut,
        points,
        timeMs,
        doubled: state.doubleActive,
      };
      return {
        ...state,
        phase: "feedback",
        score: state.score + points,
        streak,
        bestStreak: Math.max(state.bestStreak, streak),
        bonus,
        answers: [...state.answers, answer],
        last: { answer, bonusAwarded, streakBroken: !correct && state.streak >= 2 },
      };
    }

    case "NEXT": {
      if (state.phase !== "feedback") return state;
      if (state.index + 1 >= state.queue.length) return { ...state, phase: "summary", last: null };
      return {
        ...state,
        phase: "question",
        index: state.index + 1,
        hidden: [],
        doubleActive: false,
        extraSec: 0,
        usedThisQ: NO_USE,
        last: null,
      };
    }

    case "LOBBY":
      return { ...initialState, runId: state.runId, settings: state.settings };
  }
}
