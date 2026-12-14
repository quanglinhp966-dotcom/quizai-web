import { GoogleGenAI, Type } from "@google/genai";
import { nanoid } from "nanoid";
import { z } from "zod";
import { AiQuizSchema } from "@/lib/schemas";
import { ANSWER_KEY_MARKER, MARK_TAG, splitAttachedKey } from "@/lib/answerKey";
import type { ChatHistoryItem, ChatOperation } from "@/lib/chatEdit";
import { DEFAULT_MODELS_BY_MODE, isAllowedModel } from "@/lib/models";
import type { Question, ImportMode } from "@/types/quiz";
import { DEFAULT_TIME_LIMIT } from "@/types/quiz";

export function getModelsForMode(mode: ImportMode, preferredModel?: string): string[] {
  const base = DEFAULT_MODELS_BY_MODE[mode];
  const candidate = preferredModel?.trim();
  if (isAllowedModel(candidate)) {
    return [candidate, ...base.filter((m) => m !== candidate)];
  }
  return [...base];
}

export const GEMINI_MODEL = DEFAULT_MODELS_BY_MODE.extract[0];
const MODEL_TIMEOUT_MS = 35000;
/** Kích thước đoạn gửi cho mỗi lần gọi (ký tự) */
const CHUNK_SIZE_EXTRACT = 32000;
const CHUNK_SIZE_GENERATE = 60000;
const MAX_CHUNKS = 20;

export class QuizApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new QuizApiError(
      "Chưa cấu hình GEMINI_API_KEY. Hãy dán khóa vào file .env.local rồi khởi động lại server.",
      500,
    );
  }
  return new GoogleGenAI({ apiKey: apiKey.trim() });
}

/** JSON Schema (Structured Output) cho Gemini */
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "Tiêu đề ngắn gọn cho bộ câu hỏi" },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING, description: "Nội dung câu hỏi" },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            minItems: "4",
            maxItems: "4",
            description: "Đúng 4 đáp án (A, B, C, D), không kèm nhãn A./B./...",
          },
          correctIndex: { type: Type.INTEGER, description: "Chỉ số đáp án đúng: 0=A, 1=B, 2=C, 3=D" },
          explanation: { type: Type.STRING, description: "Lời giải thích ngắn" },
          confidence: {
            type: Type.STRING,
            enum: ["high", "low"],
            description: "low nếu không chắc chắn về đáp án đúng",
          },
          confidenceNote: {
            type: Type.STRING,
            description: "Lý do ngắn gọn (tối đa 12 từ) khi confidence = low; chuỗi rỗng nếu high",
          },
        },
        required: ["text", "options", "correctIndex", "explanation", "confidence", "confidenceNote"],
        propertyOrdering: ["text", "options", "correctIndex", "explanation", "confidence", "confidenceNote"],
      },
    },
  },
  required: ["title", "questions"],
  propertyOrdering: ["title", "questions"],
};

const SYSTEM_EXTRACT = `Bạn là công cụ bóc tách đề trắc nghiệm có sẵn từ văn bản thô, có thể bị lộn xộn định dạng (do copy từ PDF/Word).
Quy tắc:
- Chỉ lấy các câu hỏi trắc nghiệm CÓ TRONG văn bản. Tuyệt đối không bịa thêm câu hỏi mới.
- Giữ nguyên nội dung gốc (ngôn ngữ, thuật ngữ, số liệu), chỉ sửa lỗi xuống dòng/định dạng.
- Mỗi câu phải có đúng 4 đáp án theo thứ tự A, B, C, D. Bỏ nhãn "A.", "B)", "1-"... khỏi nội dung đáp án.
- Xác định đáp án đúng theo THỨ TỰ ƯU TIÊN sau:
  1) Nhãn ${MARK_TAG} đứng ngay trước một phương án: đó là phương án được in đậm/gạch chân/tô màu trong file gốc => CHÍNH LÀ đáp án đúng (ưu tiên cao nhất). Hãy XÓA nhãn ${MARK_TAG} khỏi nội dung câu hỏi và đáp án.
  2) Bảng đáp án tổng hợp (phần sau dòng "${ANSWER_KEY_MARKER}", dạng 1A 2B, 1.A 2.B, Câu 1: C...): đối chiếu theo SỐ THỨ TỰ câu hỏi gốc (ví dụ "Câu 27" => mục 27 của bảng). Bảng này chỉ để tra đáp án, KHÔNG phải câu hỏi.
  3) Các dấu hiệu khác ngay trong câu: dấu *, ký hiệu ✓/✔, dòng "Đáp án: B", "Chọn: C" hoặc lời giải kèm theo.
- Chỉ khi KHÔNG có bất kỳ dấu hiệu nào ở trên, mới tự suy luận đáp án hợp lý nhất và đặt confidence = "low", confidenceNote = lý do rất ngắn (ví dụ "Đề không có đáp án, AI tự suy luận"). Nếu đáp án lấy từ dấu hiệu trong văn bản thì confidence = "high" và confidenceNote = "".
- Nếu các dấu hiệu mâu thuẫn nhau (ví dụ nhãn khác bảng đáp án), ưu tiên nhãn ${MARK_TAG}, đặt confidence = "low" và ghi lý do mâu thuẫn.
- Nếu câu hỏi có ít hơn 4 đáp án, hãy bỏ qua câu đó; nếu nhiều hơn 4, chỉ giữ 4 đáp án phù hợp nhất.
- explanation: giải thích ngắn (1-2 câu) vì sao đáp án đó đúng; nếu văn bản đã có lời giải thì dùng lại.
- title: đặt tiêu đề ngắn gọn theo chủ đề của đề.
Trả lời bằng tiếng Việt cho phần title/explanation (trừ khi đề gốc dùng ngôn ngữ khác).`;

const SYSTEM_GENERATE = `Bạn là giáo viên giỏi, chuyên soạn câu hỏi trắc nghiệm từ tài liệu.
Quy tắc:
- Dựa HOÀN TOÀN vào thông tin trong văn bản (đoạn văn, ghi chú, hoặc các câu hỏi tự luận). Với câu hỏi tự luận, hãy biến nó thành câu trắc nghiệm với đáp án đúng là câu trả lời chính xác.
- Mỗi câu có đúng 4 đáp án: 1 đúng và 3 đáp án nhiễu hợp lý (cùng loại, cùng độ dài tương đương, dễ gây nhầm lẫn nhưng chắc chắn sai). Không dùng "Tất cả các đáp án trên" hay "Không có đáp án nào đúng".
- Đáp án đúng phải nằm ở các vị trí khác nhau (phân bố ngẫu nhiên giữa A, B, C, D).
- Câu hỏi rõ ràng, độc lập (không phụ thuộc vào "đoạn văn trên"), chỉ có một đáp án đúng.
- Không kèm nhãn "A.", "B."... trong nội dung đáp án.
- explanation: 1-2 câu giải thích ngắn gọn vì sao đáp án đúng.
- confidence = "high" cho các câu có căn cứ rõ ràng trong văn bản; confidenceNote = "" khi high, còn nếu low thì ghi lý do rất ngắn.
- Viết bằng ngôn ngữ của văn bản gốc (mặc định tiếng Việt). title: tiêu đề ngắn gọn theo chủ đề.`;

/** Chia văn bản dài thành các đoạn theo ranh giới dòng */
export function chunkText(text: string, size = CHUNK_SIZE_EXTRACT): string[] {
  if (text.length <= size) return [text];
  const chunks: string[] = [];
  let current = "";
  for (const line of text.split(/\r?\n/)) {
    if (current.length + line.length + 1 > size && current) {
      chunks.push(current);
      current = "";
    }
    // dòng đơn quá dài: cắt cứng
    if (line.length > size) {
      for (let i = 0; i < line.length; i += size) chunks.push(line.slice(i, i + size));
    } else {
      current += (current ? "\n" : "") + line;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const LABEL_PREFIX = /^\s*(?:\(?[A-Da-d]\s*[.):\-]|\(?[1-4]\s*[.):])\s+/;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type RawQuestion = {
  text: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  confidence: "high" | "low";
  confidenceNote?: string;
};

function stripMark(s: string): string {
  return s.split(MARK_TAG).join("").replace(/\s{2,}/g, " ").trim();
}

function normalizeQuestion(q: RawQuestion, shuffleOptions: boolean): Question | null {
  const text = stripMark(q.text);
  let options = q.options.map((o) => stripMark(o).replace(LABEL_PREFIX, "").trim());
  if (!text || options.some((o) => !o)) return null;
  if (new Set(options.map((o) => o.toLowerCase())).size < 4) return null;

  let correctIndex = q.correctIndex;
  if (shuffleOptions) {
    const tagged = options.map((o, i) => ({ o, correct: i === correctIndex }));
    const mixed = shuffle(tagged);
    options = mixed.map((t) => t.o);
    correctIndex = mixed.findIndex((t) => t.correct);
  }

  return {
    id: nanoid(10),
    text,
    options: options as Question["options"],
    correctIndex: correctIndex as Question["correctIndex"],
    explanation: q.explanation.trim(),
    timeLimit: DEFAULT_TIME_LIMIT,
    confidence: q.confidence,
    confidenceNote:
      q.confidence === "low" ? stripMark(q.confidenceNote ?? "") || "AI không chắc chắn về đáp án đúng" : undefined,
  };
}

function getErrorReason(e: unknown): { status?: number; reason: string; fallbackable: boolean } {
  if (e instanceof QuizApiError) {
    return {
      status: e.status,
      reason: e.message,
      fallbackable: e.status === 429 || e.status === 503 || e.status === 502 || e.status === 504,
    };
  }
  const err = e as { status?: number; name?: string; message?: string; code?: string };
  const status = err?.status;
  const msg = (err?.message ?? "").replace(/\s+/g, " ").trim();
  const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError" || msg === "MODEL_TIMEOUT";
  const isNetwork =
    !status &&
    (err?.name === "TypeError" ||
      /fetch failed|network|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket/i.test(msg + (err?.code ?? "")));
  const fallbackable = status === 429 || status === 503 || status === 500 || status === 502 || status === 504 || isTimeout || isNetwork;
  const reason = isTimeout
    ? `timeout (${MODEL_TIMEOUT_MS / 1000}s)`
    : status
      ? `HTTP ${status}${msg ? `: ${msg.slice(0, 120)}` : ""}`
      : `${err?.name ?? "Error"}: ${msg.slice(0, 120)}`;
  return { status, reason, fallbackable };
}

function mapError(e: unknown): QuizApiError {
  if (e instanceof QuizApiError) return e;
  const err = e as { status?: number; message?: string; name?: string };
  const status = err?.status;
  const detail = `${status ? `[${status}] ` : `[${err?.name ?? "Error"}] `}${(err?.message ?? "").replace(/\s+/g, " ").slice(0, 300)}`;
  if (status === 429) {
    return new QuizApiError("Đã vượt giới hạn sử dụng Gemini API (quota). Vui lòng thử lại sau ít phút.", 429);
  }
  if (status === 400 && /API key/i.test(err?.message ?? "")) {
    return new QuizApiError("GEMINI_API_KEY không hợp lệ. Hãy kiểm tra lại khóa trong .env.local.", 401);
  }
  if (status === 401 || status === 403) {
    return new QuizApiError("Khóa GEMINI_API_KEY không có quyền truy cập hoặc đã bị từ chối.", 401);
  }
  if (status === 503) {
    return new QuizApiError("Mô hình Gemini đang quá tải. Vui lòng thử lại sau.", 503);
  }
  return new QuizApiError(`Không thể gọi Gemini API. Chi tiết: ${detail}`, 502);
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("MODEL_TIMEOUT")), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function callSingleModel(
  ai: GoogleGenAI,
  model: string,
  mode: ImportMode,
  chunk: string,
  count: number | undefined,
  avoid: string[] = [],
): Promise<RawQuestion[] & { title?: string }> {
  const instruction = mode === "extract" ? SYSTEM_EXTRACT : SYSTEM_GENERATE;
  const task =
    mode === "extract"
      ? "Hãy bóc tách tất cả câu hỏi trắc nghiệm trong văn bản sau:"
      : `Hãy tạo đúng ${count ?? 10} câu hỏi trắc nghiệm từ nội dung sau:`;
  const avoidNote =
    mode === "generate" && avoid.length > 0
      ? `\n\nCÁC CÂU ĐÃ TẠO TRƯỚC ĐÓ (tuyệt đối không tạo lại câu trùng hoặc hỏi cùng một ý với các câu này, hãy khai thác các ý khác của nội dung):\n${avoid.map((a) => `- ${a}`).join("\n")}`
      : "";

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await withTimeout(
        ai.models.generateContent({
          model,
          contents: `${task}\n\n"""\n${chunk}\n"""${avoidNote}`,
          config: {
            systemInstruction: instruction,
            responseMimeType: "application/json",
            responseSchema,
            temperature: mode === "extract" ? 0.1 : 0.7,
          },
        }),
        MODEL_TIMEOUT_MS,
      );
      const raw = res.text;
      if (!raw) throw new Error("empty");
      const parsed = AiQuizSchema.parse(JSON.parse(raw));
      const out = parsed.questions as RawQuestion[] & { title?: string };
      out.title = parsed.title;
      return out;
    } catch (e) {
      lastError = e;
      const isFormatErr =
        e instanceof SyntaxError || (e as { name?: string })?.name === "ZodError" || (e as Error)?.message === "empty";
      // Chỉ thử lại ngay trên cùng model nếu AI trả JSON/schema hỏng
      if (!isFormatErr) break;
    }
  }
  if (lastError instanceof SyntaxError || (lastError as { name?: string })?.name === "ZodError" || (lastError as Error)?.message === "empty") {
    throw new QuizApiError("AI trả về dữ liệu không đúng định dạng. Vui lòng thử lại.", 502);
  }
  throw lastError;
}

async function callGemini(
  ai: GoogleGenAI,
  mode: ImportMode,
  chunk: string,
  count: number | undefined,
  avoid: string[] = [],
  preferredModel?: string,
): Promise<{ questions: RawQuestion[]; title?: string; usedModel: string }> {
  const models = getModelsForMode(mode, preferredModel);
  let lastError: unknown;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      const out = await callSingleModel(ai, model, mode, chunk, count, avoid);
      console.info(`[gemini] mode=${mode} model=${model} OK (${out.length} câu)`);
      return { questions: out, title: out.title, usedModel: model };
    } catch (e) {
      lastError = e;
      const { reason, fallbackable } = getErrorReason(e);
      const nextModel = models[i + 1];
      if (fallbackable && nextModel) {
        console.warn(`[gemini] mode=${mode} model=${model} thất bại (${reason}) -> chuyển sang ${nextModel}`);
        continue;
      }
      console.error(`[gemini] mode=${mode} model=${model} thất bại (${reason}), dừng fallback.`);
      break;
    }
  }

  throw mapError(lastError);
}

export async function generateQuiz(opts: {
  mode: ImportMode;
  text: string;
  count?: number;
  avoid?: string[];
  model?: string;
}): Promise<{ title: string; questions: Question[]; usedModel: string }> {
  const ai = getClient();
  // Bảng đáp án tổng hợp (nếu có) được gắn vào MỌI đoạn để AI luôn đối chiếu được
  const { body, key } = opts.mode === "extract" ? splitAttachedKey(opts.text) : { body: opts.text, key: "" };
  const chunkSize = opts.mode === "extract" ? CHUNK_SIZE_EXTRACT : CHUNK_SIZE_GENERATE;
  const chunks = chunkText(body, chunkSize)
    .slice(0, MAX_CHUNKS)
    .map((c) => (key ? `${c}\n\n${ANSWER_KEY_MARKER}\n${key}` : c));
  const perChunk =
    opts.mode === "generate" ? Math.max(1, Math.ceil((opts.count ?? 10) / chunks.length)) : undefined;

  let title = "";
  let usedModel = getModelsForMode(opts.mode, opts.model)[0];
  const seen = new Set<string>();
  const questions: Question[] = [];

  for (const chunk of chunks) {
    const res = await callGemini(ai, opts.mode, chunk, perChunk, opts.avoid, opts.model);
    usedModel = res.usedModel;
    if (!title && res.title) title = res.title.trim();
    for (const r of res.questions) {
      const q = normalizeQuestion(r, opts.mode === "generate");
      if (!q) continue;
      const key = q.text.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(key)) continue;
      seen.add(key);
      questions.push(q);
    }
  }

  const finalQuestions =
    opts.mode === "generate" && opts.count ? questions.slice(0, opts.count) : questions;

  if (finalQuestions.length === 0) {
    throw new QuizApiError(
      opts.mode === "extract"
        ? "Không tìm thấy câu hỏi trắc nghiệm nào trong văn bản. Hãy thử chế độ \"Tạo trắc nghiệm từ thông tin\"."
        : "AI không tạo được câu hỏi nào từ nội dung này. Hãy thử với nội dung dài hơn hoặc rõ ràng hơn.",
      422,
    );
  }
  return { title: title || "Đề trắc nghiệm mới", questions: finalQuestions, usedModel };
}

const chatQuestionItemSchema = {
  type: Type.OBJECT,
  properties: {
    text: { type: Type.STRING, description: "Nội dung câu hỏi" },
    options: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      minItems: "4",
      maxItems: "4",
      description: "Đúng 4 đáp án A, B, C, D (không kèm nhãn A./B.)",
    },
    correctIndex: { type: Type.INTEGER, description: "Chỉ số đáp án đúng (0=A, 1=B, 2=C, 3=D)" },
    explanation: { type: Type.STRING, description: "Lời giải thích ngắn gọn" },
    timeLimit: { type: Type.INTEGER, description: "Thời gian trả lời tính bằng giây (mặc định 20)" },
  },
  required: ["text", "options", "correctIndex", "explanation"],
};

const chatEditResponseSchema = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: "Câu trả lời ngắn gọn bằng tiếng Việt giải thích những gì AI vừa sửa hoặc trả lời thắc mắc",
    },
    operations: {
      type: Type.ARRAY,
      description: "Danh sách thao tác cập nhật lên bộ câu hỏi (để rỗng [] nếu chỉ trả lời câu hỏi)",
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: ["update", "add", "delete", "replace_all"],
          },
          index: { type: Type.INTEGER, description: "Chỉ số 0-based của câu cần update hoặc delete" },
          id: { type: Type.STRING, description: "ID của câu cần update hoặc delete (nếu có)" },
          indices: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: "Danh sách chỉ số 0-based khi xóa nhiều câu",
          },
          ids: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Danh sách ID khi xóa nhiều câu",
          },
          patch: {
            type: Type.OBJECT,
            description: "Chỉ dùng cho type=update: các trường cần thay đổi của câu hỏi",
            properties: {
              text: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                minItems: "4",
                maxItems: "4",
              },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
              timeLimit: { type: Type.INTEGER },
            },
          },
          questions: {
            type: Type.ARRAY,
            description: "Dùng cho type=add hoặc type=replace_all",
            items: chatQuestionItemSchema,
          },
        },
        required: ["type"],
      },
    },
  },
  required: ["reply", "operations"],
};

const ChatQuestionZ = z.object({
  text: z.string().min(1),
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  correctIndex: z.number().int().min(0).max(3) as z.ZodType<0 | 1 | 2 | 3>,
  explanation: z.string().optional().default(""),
  timeLimit: z.number().int().min(5).max(300).optional(),
});

const ChatPatchZ = z.object({
  text: z.string().optional(),
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]).optional(),
  correctIndex: (z.number().int().min(0).max(3) as z.ZodType<0 | 1 | 2 | 3>).optional(),
  explanation: z.string().optional(),
  timeLimit: z.number().int().min(5).max(300).optional(),
});

const ChatOpZ = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("update"),
    index: z.number().int().min(0).optional(),
    id: z.string().optional(),
    patch: ChatPatchZ,
  }),
  z.object({
    type: z.literal("add"),
    questions: z.array(ChatQuestionZ),
  }),
  z.object({
    type: z.literal("delete"),
    index: z.number().int().min(0).optional(),
    id: z.string().optional(),
    indices: z.array(z.number().int().min(0)).optional(),
    ids: z.array(z.string()).optional(),
  }),
  z.object({
    type: z.literal("replace_all"),
    questions: z.array(ChatQuestionZ),
  }),
]);

const ChatEditResultZ = z.object({
  reply: z.string(),
  operations: z.array(ChatOpZ).default([]),
});

const SYSTEM_CHAT_EDIT = `Bạn là Trợ lý AI chuyên biên tập và cải thiện bộ câu hỏi trắc nghiệm tiếng Việt.
Quy tắc BẮT BUỘC:
- Trả về JSON đúng schema gồm "reply" (tiếng Việt, ngắn gọn) và "operations" (mảng thao tác).
- Ưu tiên dùng "update", "add", "delete" để CHỈ xuất những câu bị thay đổi, KHÔNG dùng "replace_all" trừ khi người dùng yêu cầu viết lại hoặc dịch TOÀN BỘ bộ đề.
- Nếu người dùng chỉ hỏi kiến thức hoặc hỏi ý kiến mà không yêu cầu sửa đề, trả về "operations": [].
- Với "update": cung cấp "index" (0-based, tức Câu 1 có index = 0) và/hoặc "id" chính xác theo danh sách hiện tại, chỉ điền các trường thay đổi trong "patch".
- Với "add": mỗi câu phải có đúng 4 đáp án hợp lý (không kèm nhãn A./B.), 1 đáp án đúng (correctIndex 0-3) và lời giải thích ngắn.
- Với "delete": ưu tiên dùng "indices" hoặc "ids" đúng với danh sách câu hỏi hiện tại.`;

export async function chatEditQuiz(opts: {
  message: string;
  title?: string;
  description?: string;
  questions: Question[];
  history?: ChatHistoryItem[];
  model?: string;
}): Promise<{ reply: string; operations: ChatOperation[]; usedModel: string }> {
  const ai = getClient();
  const models = getModelsForMode("generate", opts.model);
  const recentHistory = (opts.history ?? []).slice(-4);

  const compactQuestions = opts.questions.map((q, index) => ({
    index,
    id: q.id,
    text: q.text,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    timeLimit: q.timeLimit,
  }));

  const historyText =
    recentHistory.length > 0
      ? `Lịch sử trao đổi gần nhất:\n${recentHistory.map((h) => `${h.role === "user" ? "Người dùng" : "Trợ lý"}: ${h.content}`).join("\n")}\n\n`
      : "";

  const prompt = `Tiêu đề đề: ${opts.title?.trim() || "(chưa đặt)"}
${opts.description?.trim() ? `Mô tả: ${opts.description.trim()}\n` : ""}Danh sách câu hỏi hiện tại (${compactQuestions.length} câu, index bắt đầu từ 0):
${JSON.stringify(compactQuestions)}

${historyText}Yêu cầu mới của người dùng:
"""
${opts.message.trim()}
"""`;

  let lastError: unknown;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    try {
      let formatErr: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await withTimeout(
            ai.models.generateContent({
              model,
              contents: prompt,
              config: {
                systemInstruction: SYSTEM_CHAT_EDIT,
                responseMimeType: "application/json",
                responseSchema: chatEditResponseSchema,
                temperature: 0.4,
              },
            }),
            MODEL_TIMEOUT_MS,
          );
          const raw = res.text;
          if (!raw) throw new Error("empty");
          const parsed = ChatEditResultZ.parse(JSON.parse(raw));
          console.info(`[gemini] mode=chat-edit model=${model} OK (ops=${parsed.operations.length})`);
          return {
            reply: parsed.reply.trim() || "Đã xử lý yêu cầu của bạn.",
            operations: parsed.operations as ChatOperation[],
            usedModel: model,
          };
        } catch (e) {
          formatErr = e;
          const isFormatErr =
            e instanceof SyntaxError || (e as { name?: string })?.name === "ZodError" || (e as Error)?.message === "empty";
          if (!isFormatErr) throw e;
        }
      }
      throw formatErr;
    } catch (e) {
      lastError = e;
      const { reason, fallbackable } = getErrorReason(e);
      const nextModel = models[i + 1];
      if (fallbackable && nextModel) {
        console.warn(`[gemini] mode=chat-edit model=${model} thất bại (${reason}) -> chuyển sang ${nextModel}`);
        continue;
      }
      console.error(`[gemini] mode=chat-edit model=${model} thất bại (${reason}), dừng fallback.`);
      break;
    }
  }

  if (
    lastError instanceof SyntaxError ||
    (lastError as { name?: string })?.name === "ZodError" ||
    (lastError as Error)?.message === "empty"
  ) {
    throw new QuizApiError("AI trả về dữ liệu chỉnh sửa không đúng định dạng. Vui lòng thử lại.", 502);
  }
  throw mapError(lastError);
}

