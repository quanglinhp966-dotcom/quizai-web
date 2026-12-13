export type Confidence = "high" | "low";

export type Question = {
  id: string;
  text: string;
  /** Đúng 4 đáp án A, B, C, D */
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  /** Thời gian trả lời (giây) */
  timeLimit: number;
  /** "low" = AI không chắc chắn về đáp án đúng, cần người dùng kiểm tra */
  confidence?: Confidence;
  /** Lý do ngắn gọn khi confidence = "low" */
  confidenceNote?: string;
};

export type Quiz = {
  id: string;
  title: string;
  description?: string;
  questions: Question[];
  createdAt: number;
  updatedAt: number;
  deletedAt?: string | null;
};

export type ImportMode = "extract" | "generate";

export const DEFAULT_TIME_LIMIT = 20;
export const OPTION_LABELS = ["A", "B", "C", "D"] as const;
