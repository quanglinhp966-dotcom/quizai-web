import { attachAnswerKey, extractAnswerKey, splitAttachedKey } from "@/lib/answerKey";
import { BATCH_SIZE } from "@/lib/schemas";
import type { Question } from "@/types/quiz";

/** Ký tự tối đa (không tính bảng đáp án) gửi trong một đợt ở Mode A */
export const EXTRACT_BATCH_CHARS = 30000;
/** Dưới ngưỡng này (ký tự) Mode B coi là văn bản ngắn: gửi nguyên văn cho mọi đợt */
export const SHORT_TEXT_CHARS = 4000;

const QUESTION_START = /^[ \t]*(?:câu|cau|question|bài|bai)?[ \t]*\d{1,3}[ \t]*[.):\-]/gimu;

/** Khóa so sánh để lọc trùng câu hỏi */
export function normalizeKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Gộp danh sách câu hỏi mới vào danh sách cũ, bỏ câu trùng. */
export function mergeQuestions(existing: Question[], incoming: Question[]): Question[] {
  const seen = new Set(existing.map((q) => normalizeKey(q.text)));
  const out = [...existing];
  for (const q of incoming) {
    const key = normalizeKey(q.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(q);
  }
  return out;
}

function hardSplit(text: string, size: number): string[] {
  const parts: string[] = [];
  for (let i = 0; i < text.length; i += size) parts.push(text.slice(i, i + size));
  return parts;
}

/**
 * Mode A: cắt văn bản theo ranh giới câu hỏi (hoặc đoạn văn nếu không nhận ra số câu)
 * sao cho mỗi phần có khoảng ≤ BATCH_SIZE câu và ≤ EXTRACT_BATCH_CHARS ký tự.
 * Bảng đáp án tổng hợp ở cuối đề (1A 2B, 1.A 2.B...) được tách ra và đính kèm vào MỌI đợt.
 */
export function splitForExtract(text: string): string[] {
  const { body, key } = extractAnswerKey(text);

  const starts = [...body.matchAll(QUESTION_START)].map((m) => m.index ?? 0);
  let blocks: string[];
  let byQuestion = false;
  if (starts.length >= 2) {
    byQuestion = true;
    const cuts = starts[0] === 0 ? starts : [0, ...starts];
    blocks = cuts.map((s, i) => body.slice(s, cuts[i + 1] ?? body.length));
  } else {
    blocks = body.split(/\n\s*\n/);
  }

  const maxChars = Math.max(3000, EXTRACT_BATCH_CHARS - Math.min(key.length, 8000));
  const parts: string[] = [];
  let cur = "";
  let curQ = 0;
  const flush = () => {
    if (cur.trim()) parts.push(cur.trim());
    cur = "";
    curQ = 0;
  };

  for (const block of blocks) {
    const pieces = block.length > maxChars ? hardSplit(block, maxChars) : [block];
    for (const piece of pieces) {
      const overChars = cur.length + piece.length + 1 > maxChars;
      const overQ = byQuestion && curQ + 1 > BATCH_SIZE;
      if (cur && (overChars || overQ)) flush();
      cur += (cur ? "\n" : "") + piece;
      if (byQuestion) curQ += 1;
    }
  }
  flush();

  if (parts.length === 0) parts.push(body || text.trim());
  return parts.map((p) => attachAnswerKey(p, key));
}

/** Chia đều văn bản cho `k` đợt theo ranh giới đoạn văn. */
export function splitEven(text: string, k: number): string[] {
  if (k <= 1) return [text];
  const paras = text.split(/\n\s*\n|\n/).filter((p) => p.trim());
  if (paras.length < k) return hardSplit(text, Math.ceil(text.length / k));
  const target = text.length / k;
  const parts: string[] = [];
  let cur = "";
  for (const p of paras) {
    if (cur && cur.length >= target && parts.length < k - 1) {
      parts.push(cur);
      cur = "";
    }
    cur += (cur ? "\n" : "") + p;
  }
  if (cur) parts.push(cur);
  return parts;
}

/** Mode B: chia tổng số câu thành các đợt đều nhau, mỗi đợt ≤ BATCH_SIZE. */
export function planGenerate(text: string, total: number): { text: string; count: number }[] {
  const k = Math.max(1, Math.ceil(total / BATCH_SIZE));
  const base = Math.floor(total / k);
  const extra = total % k;
  const counts = Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
  const texts = text.length < SHORT_TEXT_CHARS ? counts.map(() => text) : splitEven(text, k);
  return counts.map((count, i) => ({ count, text: texts[i] ?? texts[texts.length - 1] }));
}

/**
 * Ghép các phần Mode A chưa xử lý (mỗi phần đã kèm bảng đáp án) thành một văn bản mới
 * để lấy tiếp "Phần 2". Bảng đáp án được đặt lại ở cuối để lần sau tự nhận dạng.
 */
export function joinRemaining(parts: string[]): string {
  let key = "";
  const bodies = parts.map((p) => {
    const s = splitAttachedKey(p);
    if (s.key) key = s.key;
    return s.body;
  });
  const body = bodies.join("\n\n");
  return key ? `${body}\n\n${key}` : body;
}
