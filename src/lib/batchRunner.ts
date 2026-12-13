import { joinRemaining, mergeQuestions, planGenerate, splitForExtract } from "@/lib/batching";
import { MAX_QUESTION_COUNT } from "@/lib/schemas";
import type { ImportMode, Question } from "@/types/quiz";

export type Progress = {
  batch: number;
  total: number;
  have: number;
  /** Thông báo phụ (ví dụ đang chờ thử lại) */
  note?: string;
};

export type RunResult = {
  title: string;
  questions: Question[];
  /** Model thực tế đã tạo thành công */
  usedModels: string[];
  /** Lỗi khiến quá trình dừng sớm (nếu có) */
  error?: string;
  cancelled?: boolean;
  /** Ghi chú hiển thị cho người dùng ở màn hình chỉnh sửa */
  notice?: string;
  /** Mode A: phần văn bản chưa xử lý để tạo Phần 2 */
  remainingText?: string;
};

const RETRY_DELAY_MS = 15000; // gặp 429: đợi 15s rồi thử lại
const MAX_RETRIES = 2;
/** Nghỉ giữa các đợt để tránh chạm giới hạn tốc độ của Free tier */
const BATCH_PAUSE_MS = 4000;
/** Tối đa số đợt mỗi lượt (2 × 25 = 50 câu) */
const MAX_BATCHES = 2;

class BatchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function requestOnce(
  body: unknown,
  signal: AbortSignal,
): Promise<{ title: string; questions: Question[]; usedModel?: string }> {
  let res: Response;
  try {
    res = await fetch("/api/generate-quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new BatchError("Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new BatchError(data.error ?? "Không thể tạo câu hỏi.", res.status);
  return data;
}

async function requestWithRetry(
  body: unknown,
  signal: AbortSignal,
  onWait: (note: string | undefined) => void,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await requestOnce(body, signal);
      onWait(undefined);
      return r;
    } catch (e) {
      if (e instanceof BatchError && e.status === 429 && attempt < MAX_RETRIES) {
        const delay = RETRY_DELAY_MS;
        onWait(`Bị giới hạn tốc độ (429), chờ ${delay / 1000}s rồi thử lại (lần ${attempt + 1}/${MAX_RETRIES})…`);
        await sleep(delay, signal);
        continue;
      }
      onWait(undefined);
      throw e;
    }
  }
}

export async function runBatches(opts: {
  mode: ImportMode;
  text: string;
  count: number;
  model?: string;
  signal: AbortSignal;
  onProgress: (p: Progress) => void;
}): Promise<RunResult> {
  const { mode, text, model, signal, onProgress } = opts;
  const total = Math.min(opts.count, MAX_QUESTION_COUNT);

  // Tối đa MAX_BATCHES đợt mỗi lượt; phần văn bản Mode A chưa xử lý được trả về để lấy tiếp (Phần 2)
  const allParts = mode === "extract" ? splitForExtract(text) : [];
  const plan: { text: string; count?: number }[] =
    mode === "extract"
      ? allParts.slice(0, MAX_BATCHES).map((t) => ({ text: t }))
      : planGenerate(text, total);
  let done = 0;
  let questions: Question[] = [];
  let title = "";
  const usedModels: string[] = [];
  let error: string | undefined;
  let cancelled = false;
  let truncated = false;

  for (let i = 0; i < plan.length; i++) {
    if (signal.aborted) {
      cancelled = true;
      break;
    }
    const progress = (note?: string) =>
      onProgress({ batch: i + 1, total: plan.length, have: questions.length, note });
    if (i > 0) {
      // nghỉ giữa các đợt (có thể hủy)
      progress(`Nghỉ ${BATCH_PAUSE_MS / 1000}s giữa các đợt để tránh giới hạn tốc độ API…`);
      try {
        await sleep(BATCH_PAUSE_MS, signal);
      } catch {
        cancelled = true;
        break;
      }
    }
    progress();

    try {
      const avoid =
        mode === "generate" && i > 0 ? questions.map((q) => q.text.slice(0, 100)).slice(-MAX_QUESTION_COUNT) : undefined;
      const res = await requestWithRetry(
        { mode, text: plan[i].text, count: plan[i].count, avoid, model },
        signal,
        (note) => progress(note),
      );
      if (!title && res.title) title = res.title;
      if (res.usedModel && !usedModels.includes(res.usedModel)) usedModels.push(res.usedModel);
      questions = mergeQuestions(questions, res.questions);
      done = i + 1;
    } catch (e) {
      if (signal.aborted) {
        cancelled = true;
      } else {
        error = e instanceof Error ? e.message : "Không thể tạo câu hỏi.";
      }
      break;
    }

    if (mode === "extract" && questions.length >= MAX_QUESTION_COUNT) {
      break;
    }
  }

  if (questions.length > MAX_QUESTION_COUNT) {
    questions = questions.slice(0, MAX_QUESTION_COUNT);
    truncated = true;
  }

  const remainingParts = mode === "extract" ? allParts.slice(done) : [];
  const remainingText = remainingParts.length > 0 ? joinRemaining(remainingParts) : undefined;

  const notes: string[] = [];
  if (cancelled) notes.push(`Đã hủy giữa chừng. Đã giữ lại ${questions.length} câu tạo thành công trước đó.`);
  if (error && questions.length > 0)
    notes.push(`Một đợt bị lỗi (${error}). Đã giữ lại ${questions.length} câu tạo thành công trước đó.`);
  if (truncated) notes.push(`Đã đạt giới hạn ${MAX_QUESTION_COUNT} câu/lượt nên một số câu cuối có thể bị bỏ qua.`);
  if (remainingText && !error && !cancelled)
    notes.push(
      `Văn bản dài hơn ${MAX_QUESTION_COUNT} câu: còn khoảng ${remainingText.length.toLocaleString("vi-VN")} ký tự chưa xử lý. Bấm "Lưu Phần 1 & lấy tiếp Phần 2" để tiếp tục.`,
    );
  if (mode === "generate" && !error && !cancelled && questions.length < total)
    notes.push(`AI chỉ tạo được ${questions.length}/${total} câu (một số câu bị trùng nên đã được lọc).`);

  return {
    title: title || "Đề trắc nghiệm mới",
    questions,
    usedModels,
    error,
    cancelled,
    remainingText,
    notice: notes.length ? notes.join(" ") : undefined,
  };
}
