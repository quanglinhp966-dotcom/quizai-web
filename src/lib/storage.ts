import { nanoid } from "nanoid";
import { StoredQuizListSchema } from "@/lib/schemas";
import type { Question, Quiz } from "@/types/quiz";

const KEY = "quizapp:v1:quizzes";
const EMPTY: Quiz[] = [];

const listeners = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cacheValue: Quiz[] = EMPTY;

function emit() {
  listeners.forEach((l) => l());
}

export function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** Snapshot ổn định (cùng tham chiếu khi dữ liệu không đổi) cho useSyncExternalStore */
export function getSnapshot(): Quiz[] {
  const raw = localStorage.getItem(KEY);
  if (raw === cacheRaw) return cacheValue;
  cacheRaw = raw;
  if (!raw) {
    cacheValue = EMPTY;
  } else {
    try {
      const parsed = StoredQuizListSchema.safeParse(JSON.parse(raw));
      cacheValue = parsed.success ? (parsed.data as Quiz[]) : EMPTY;
    } catch {
      cacheValue = EMPTY;
    }
  }
  return cacheValue;
}

export function getServerSnapshot(): Quiz[] {
  return EMPTY;
}

function write(list: Quiz[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    throw new Error("Không thể lưu: bộ nhớ trình duyệt đã đầy hoặc bị chặn.");
  }
  emit();
}

export function listQuizzes(): Quiz[] {
  return getSnapshot();
}

export function getQuiz(id: string): Quiz | undefined {
  return getSnapshot().find((q) => q.id === id);
}

export function createQuiz(input: { title: string; description?: string; questions: Question[] }): Quiz {
  const now = Date.now();
  const quiz: Quiz = {
    id: nanoid(10),
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    questions: input.questions,
    createdAt: now,
    updatedAt: now,
  };
  write([quiz, ...getSnapshot()]);
  return quiz;
}

export function updateQuiz(id: string, input: { title: string; description?: string; questions: Question[] }) {
  const list = getSnapshot().map((q) =>
    q.id === id
      ? {
          ...q,
          title: input.title.trim(),
          description: input.description?.trim() || undefined,
          questions: input.questions,
          updatedAt: Date.now(),
        }
      : q,
  );
  write(list);
}

export function softDeleteQuiz(id: string) {
  const now = new Date().toISOString();
  write(getSnapshot().map((q) => (q.id === id ? { ...q, deletedAt: now } : q)));
}

export function restoreQuiz(id: string) {
  write(
    getSnapshot().map((q) => {
      if (q.id !== id) return q;
      const rest = { ...q };
      delete rest.deletedAt;
      return rest;
    }),
  );
}

export function deleteQuiz(id: string) {
  write(getSnapshot().filter((q) => q.id !== id));
}

export function emptyTrash() {
  write(getSnapshot().filter((q) => !q.deletedAt));
}

export function exportQuizzesJson(): string {
  const active = getSnapshot().filter((q) => !q.deletedAt);
  return JSON.stringify({ version: 1, quizzes: active }, null, 2);
}

/** Nhập đề từ file JSON sao lưu. Trả về số đề đã nhập. */
export function importQuizzesJson(json: string): number {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("File JSON không hợp lệ.");
  }
  const candidate = Array.isArray(data) ? data : (data as { quizzes?: unknown })?.quizzes;
  const parsed = StoredQuizListSchema.safeParse(candidate);
  if (!parsed.success) throw new Error("File không đúng định dạng đề thi của ứng dụng.");

  const existing = new Set(getSnapshot().map((q) => q.id));
  const incoming = (parsed.data as Quiz[]).map((q) => {
    const clean = { ...q };
    delete clean.deletedAt;
    return existing.has(clean.id) ? { ...clean, id: nanoid(10) } : clean;
  });
  if (incoming.length === 0) return 0;
  write([...incoming, ...getSnapshot()]);
  return incoming.length;
}
