import { z } from "zod";
import type { Question } from "@/types/quiz";
import { DEFAULT_TIME_LIMIT } from "@/types/quiz";

export const MAX_TEXT_LENGTH = 150000;
export const MIN_TEXT_LENGTH = 20;
/** Tổng số câu tối đa mỗi lượt (cả Mode A và Mode B) */
export const MAX_QUESTION_COUNT = 50;
/** Số câu tối đa cho mỗi lần gọi API (mỗi đợt) */
export const BATCH_SIZE = 25;

export const GenerateRequestSchema = z.object({
  mode: z.enum(["extract", "generate"], { error: "Chế độ không hợp lệ." }),
  text: z
    .string({ error: "Thiếu nội dung văn bản." })
    .trim()
    .min(MIN_TEXT_LENGTH, `Nội dung quá ngắn (tối thiểu ${MIN_TEXT_LENGTH} ký tự).`)
    .max(MAX_TEXT_LENGTH, `Nội dung quá dài (tối đa ${MAX_TEXT_LENGTH.toLocaleString("vi-VN")} ký tự).`),
  count: z
    .number()
    .int()
    .min(1)
    .max(BATCH_SIZE, `Mỗi đợt chỉ xử lý tối đa ${BATCH_SIZE} câu.`)
    .optional(),
  /** Danh sách câu đã tạo ở các đợt trước để tránh tạo trùng (chỉ Mode B) */
  avoid: z.array(z.string().max(300)).max(MAX_QUESTION_COUNT).optional(),
  /** Model AI ưu tiên do người dùng chọn (kiểm tra whitelist ở server) */
  model: z.string().optional(),
});

/** Cấu trúc câu hỏi do AI trả về */
export const AiQuestionSchema = z.object({
  text: z.string(),
  options: z.array(z.string()).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().optional().default(""),
  confidence: z.enum(["high", "low"]).optional().default("high"),
  confidenceNote: z.string().optional().default(""),
});

export const AiQuizSchema = z.object({
  title: z.string().optional().default(""),
  questions: z.array(AiQuestionSchema),
});

/** Cấu trúc đề đã lưu (dùng khi nhập file JSON / đọc LocalStorage) */
export const StoredQuestionSchema = z.object({
  id: z.string(),
  text: z.string(),
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  explanation: z.string().optional().default(""),
  timeLimit: z.number().int().min(5).max(300).optional().default(DEFAULT_TIME_LIMIT),
  confidenceNote: z.string().optional(),
  confidence: z.enum(["high", "low"]).optional(),
});

export const StoredQuizSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  questions: z.array(StoredQuestionSchema),
  createdAt: z.number(),
  updatedAt: z.number(),
  deletedAt: z.string().nullable().optional(),
});

export const StoredQuizListSchema = z.array(StoredQuizSchema);

/** Kiểm tra đề trước khi lưu. Trả về danh sách lỗi (tiếng Việt). */
export function validateQuiz(title: string, questions: Question[]): string[] {
  const errors: string[] = [];
  if (!title.trim()) errors.push("Vui lòng nhập tiêu đề đề thi.");
  if (questions.length === 0) errors.push("Đề thi cần có ít nhất 1 câu hỏi.");
  questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.text.trim()) errors.push(`Câu ${n}: chưa có nội dung câu hỏi.`);
    if (q.options.some((o) => !o.trim())) errors.push(`Câu ${n}: có đáp án bị để trống.`);
    else {
      const set = new Set(q.options.map((o) => o.trim().toLowerCase()));
      if (set.size < 4) errors.push(`Câu ${n}: các đáp án không được trùng nhau.`);
    }
  });
  return errors;
}

