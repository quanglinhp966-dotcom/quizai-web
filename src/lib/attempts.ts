import { nanoid } from "nanoid";

export type Attempt = {
  id: string;
  quizId: string;
  score: number;
  correct: number;
  total: number;
  accuracy: number;
  at: number;
};

const KEY = "quizapp:v1:attempts";
const MAX_ATTEMPTS = 300;
const EMPTY: Attempt[] = [];

const listeners = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cacheValue: Attempt[] = EMPTY;

export function subscribeAttempts(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function getAttemptsSnapshot(): Attempt[] {
  const raw = localStorage.getItem(KEY);
  if (raw === cacheRaw) return cacheValue;
  cacheRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cacheValue = Array.isArray(parsed) ? (parsed as Attempt[]).filter((a) => a && typeof a.quizId === "string") : EMPTY;
  } catch {
    cacheValue = EMPTY;
  }
  return cacheValue;
}

export function getAttemptsServerSnapshot(): Attempt[] {
  return EMPTY;
}

export function addAttempt(a: Omit<Attempt, "id" | "at">) {
  const list = [{ ...a, id: nanoid(8), at: Date.now() }, ...getAttemptsSnapshot()].slice(0, MAX_ATTEMPTS);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    return; // bỏ qua nếu bộ nhớ đầy
  }
  listeners.forEach((l) => l());
}

export function bestAttempt(list: Attempt[], quizId: string): Attempt | undefined {
  let best: Attempt | undefined;
  for (const a of list) if (a.quizId === quizId && (!best || a.score > best.score)) best = a;
  return best;
}
