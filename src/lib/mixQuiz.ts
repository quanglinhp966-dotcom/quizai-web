import { nanoid } from "nanoid";
import type { Question, Quiz } from "@/types/quiz";

export const MIXED_ID_PREFIX = "mixed-";
const SESSION_KEY_PREFIX = "quizai_mixed_";

export type MixStrategy = "random" | "proportional";

export function isMixedId(id: string | undefined): id is string {
  return typeof id === "string" && id.startsWith(MIXED_ID_PREFIX);
}

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Xáo trộn thứ tự đáp án A/B/C/D và cập nhật lại đúng chỉ số correctIndex */
export function shuffleQuestionOptions(q: Question): Question {
  const order = shuffleArray([0, 1, 2, 3]);
  const options = order.map((idx) => q.options[idx]) as Question["options"];
  const correctIndex = order.indexOf(q.correctIndex) as Question["correctIndex"];
  return {
    ...q,
    id: nanoid(10),
    options,
    correctIndex,
  };
}

function pickFromArray<T>(items: readonly T[], count: number, keepOrder: boolean): T[] {
  if (count >= items.length) return keepOrder ? [...items] : shuffleArray(items);
  if (!keepOrder) return shuffleArray(items).slice(0, count);
  // Chọn ngẫu nhiên `count` phần tử nhưng vẫn giữ nguyên thứ tự xuất hiện ban đầu
  const indices = shuffleArray(items.map((_, i) => i))
    .slice(0, count)
    .sort((a, b) => a - b);
  return indices.map((i) => items[i]);
}

export function buildMixedQuestions(opts: {
  quizzes: Quiz[];
  count: number;
  strategy: MixStrategy;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}): Question[] {
  const validQuizzes = opts.quizzes.filter((q) => q.questions.length > 0);
  const totalAvailable = validQuizzes.reduce((sum, q) => sum + q.questions.length, 0);
  if (totalAvailable === 0) return [];

  const target = Math.min(Math.max(1, Math.floor(opts.count)), totalAvailable);
  let picked: Question[] = [];

  if (opts.strategy === "random" || validQuizzes.length === 1) {
    const pool = validQuizzes.flatMap((q) => q.questions);
    picked = pickFromArray(pool, target, !opts.shuffleQuestions);
  } else {
    // Chia đều tỷ lệ theo số câu của từng đề (phương pháp phần dư lớn nhất)
    const quotas = validQuizzes.map((q) => {
      const exact = (target * q.questions.length) / totalAvailable;
      const base = Math.min(q.questions.length, Math.floor(exact));
      return { quiz: q, base, frac: exact - base };
    });

    let remaining = target - quotas.reduce((s, item) => s + item.base, 0);
    const byRemainder = [...quotas].sort((a, b) => b.frac - a.frac);
    for (const item of byRemainder) {
      if (remaining <= 0) break;
      if (item.base < item.quiz.questions.length) {
        item.base += 1;
        remaining -= 1;
      }
    }

    picked = quotas.flatMap((item) => pickFromArray(item.quiz.questions, item.base, !opts.shuffleQuestions));
    if (opts.shuffleQuestions) {
      picked = shuffleArray(picked);
    }
  }

  return picked.map((q) =>
    opts.shuffleOptions ? shuffleQuestionOptions(q) : { ...q, id: nanoid(10), options: [...q.options] as Question["options"] },
  );
}

/**
 * Phân tích chuỗi khoảng số thứ tự 1-based (vd: "1-10, 15, 20-22")
 * thành mảng chỉ số 0-based hợp lệ, không trùng, đã sắp xếp tăng dần.
 */
export function parseQuestionRange(input: string, max: number): number[] {
  if (max <= 0) return [];
  const result = new Set<number>();
  const tokens = input.split(/[,;\s]+/).filter(Boolean);
  for (const token of tokens) {
    const rangeMatch = /^(\d+)\s*[-–—]\s*(\d+)$/.exec(token);
    if (rangeMatch) {
      let start = Number(rangeMatch[1]);
      let end = Number(rangeMatch[2]);
      if (start > end) [start, end] = [end, start];
      const clampedStart = Math.max(1, start);
      const clampedEnd = Math.min(max, end);
      for (let n = clampedStart; n <= clampedEnd; n++) {
        result.add(n - 1);
      }
      continue;
    }
    if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (n >= 1 && n <= max) result.add(n - 1);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

/** Gom các câu chọn thủ công thành bộ đề mới với id duy nhất cho từng câu */
export function buildManualMixedQuestions(opts: {
  questions: Question[];
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}): Question[] {
  if (opts.questions.length === 0) return [];
  const ordered = opts.shuffleQuestions ? shuffleArray(opts.questions) : [...opts.questions];
  return ordered.map((q) =>
    opts.shuffleOptions
      ? shuffleQuestionOptions(q)
      : { ...q, id: nanoid(10), options: [...q.options] as Question["options"] },
  );
}

export function saveTempMixedQuiz(title: string, questions: Question[]): Quiz {
  const now = Date.now();
  const quiz: Quiz = {
    id: `${MIXED_ID_PREFIX}${nanoid(10)}`,
    title: title.trim() || `Đề trộn tổng hợp (${questions.length} câu)`,
    questions,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(`${SESSION_KEY_PREFIX}${quiz.id}`, JSON.stringify(quiz));
    } catch {
      throw new Error("Không thể lưu tạm đề trộn vào phiên trình duyệt.");
    }
  }
  return quiz;
}

export function loadTempMixedQuiz(id: string): Quiz | null {
  if (typeof window === "undefined" || !isMixedId(id)) return null;
  try {
    const raw = sessionStorage.getItem(`${SESSION_KEY_PREFIX}${id}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Quiz;
    if (!parsed || typeof parsed.id !== "string" || !Array.isArray(parsed.questions)) return null;
    return parsed;
  } catch {
    return null;
  }
}
