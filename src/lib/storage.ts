import { nanoid } from "nanoid";
import { StoredQuizListSchema } from "@/lib/schemas";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { Question, Quiz } from "@/types/quiz";

const TABLE = "quizzes";
const COLUMNS = "id, title, description, questions, created_at, updated_at, deleted_at";

type QuizRow = {
  id: string;
  title: string;
  description: string | null;
  questions: Question[] | null;
  created_at: string | number | null;
  updated_at: string | number | null;
  deleted_at: string | null;
};

function ensureConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Chưa cấu hình kết nối Supabase (thiếu NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_ANON_KEY).",
    );
  }
}

function toTimestamp(value: string | number | null | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
    const asNumber = Number(value);
    if (Number.isFinite(asNumber)) return asNumber;
  }
  return Date.now();
}

function toIsoString(value: number | string | undefined): string {
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  return new Date().toISOString();
}

function fromRow(row: QuizRow): Quiz {
  const createdAt = toTimestamp(row.created_at);
  const updatedAt = row.updated_at != null ? toTimestamp(row.updated_at) : createdAt;
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? undefined,
    questions: Array.isArray(row.questions) ? row.questions : [],
    createdAt,
    updatedAt,
    deletedAt: row.deleted_at ?? null,
  };
}

function toError(err: unknown, fallback: string): Error {
  const message =
    err && typeof err === "object" && "message" in err && typeof err.message === "string"
      ? err.message
      : err instanceof Error
        ? err.message
        : "";
  const code =
    err && typeof err === "object" && "code" in err && typeof err.code === "string" ? err.code : "";

  if (/failed to fetch|networkerror|fetch failed|load failed/i.test(message)) {
    return new Error(
      "Không thể kết nối tới Supabase. Vui lòng kiểm tra kết nối mạng hoặc cấu hình NEXT_PUBLIC_SUPABASE_URL.",
    );
  }
  if (/invalid api key|jwt|apikey/i.test(message)) {
    return new Error("Sai cấu hình khóa truy cập Supabase (NEXT_PUBLIC_SUPABASE_ANON_KEY).");
  }
  if (code === "42P01" || /could not find the table/i.test(message)) {
    return new Error("Không tìm thấy bảng 'quizzes' trên Supabase. Vui lòng kiểm tra lại cơ sở dữ liệu.");
  }
  return new Error(message ? `${fallback}: ${message}` : fallback);
}

export async function listQuizzes(): Promise<Quiz[]> {
  ensureConfigured();
  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw toError(error, "Không thể tải danh sách đề thi");
  return ((data ?? []) as QuizRow[]).map(fromRow);
}

export async function getQuiz(id: string): Promise<Quiz | null> {
  ensureConfigured();
  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw toError(error, "Không thể tải đề thi");
  return data ? fromRow(data as QuizRow) : null;
}

export async function createQuiz(input: {
  title: string;
  description?: string;
  questions: Question[];
}): Promise<Quiz> {
  ensureConfigured();
  const nowIso = new Date().toISOString();
  const row: QuizRow = {
    id: nanoid(10),
    title: input.title.trim(),
    description: input.description?.trim() || null,
    questions: input.questions,
    created_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  };

  const { data, error } = await supabase
    .from(TABLE)
    .insert(row)
    .select(COLUMNS)
    .single();

  if (error) throw toError(error, "Không thể lưu đề thi mới");
  return fromRow(data as QuizRow);
}

export async function updateQuiz(
  id: string,
  input: { title: string; description?: string; questions: Question[] },
): Promise<Quiz> {
  ensureConfigured();
  const { data, error } = await supabase
    .from(TABLE)
    .update({
      title: input.title.trim(),
      description: input.description?.trim() || null,
      questions: input.questions,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(COLUMNS)
    .single();

  if (error) throw toError(error, "Không thể cập nhật đề thi");
  return fromRow(data as QuizRow);
}

export async function softDeleteQuiz(id: string): Promise<void> {
  ensureConfigured();
  const { error } = await supabase
    .from(TABLE)
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw toError(error, "Không thể chuyển đề thi vào Thùng rác");
}

export async function restoreQuiz(id: string): Promise<void> {
  ensureConfigured();
  const { error } = await supabase
    .from(TABLE)
    .update({ deleted_at: null })
    .eq("id", id);

  if (error) throw toError(error, "Không thể khôi phục đề thi");
}

export async function deleteQuiz(id: string): Promise<void> {
  ensureConfigured();
  const { error } = await supabase.from(TABLE).delete().eq("id", id);

  if (error) throw toError(error, "Không thể xóa vĩnh viễn đề thi");
}

export async function emptyTrash(): Promise<void> {
  ensureConfigured();
  const { error } = await supabase.from(TABLE).delete().not("deleted_at", "is", null);

  if (error) throw toError(error, "Không thể dọn sạch Thùng rác");
}

export function exportQuizzesJson(quizzes: Quiz[]): string {
  const active = quizzes.filter((q) => !q.deletedAt);
  return JSON.stringify({ version: 1, quizzes: active }, null, 2);
}

/** Nhập đề từ file JSON sao lưu lên Supabase. Trả về số đề đã nhập. */
export async function importQuizzesJson(json: string): Promise<number> {
  ensureConfigured();

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("File JSON không hợp lệ.");
  }

  const candidate = Array.isArray(data) ? data : (data as { quizzes?: unknown })?.quizzes;
  const parsed = StoredQuizListSchema.safeParse(candidate);
  if (!parsed.success) throw new Error("File không đúng định dạng đề thi của ứng dụng.");

  if (parsed.data.length === 0) return 0;

  const { data: existingRows, error: fetchError } = await supabase.from(TABLE).select("id");
  if (fetchError) throw toError(fetchError, "Không thể kiểm tra danh sách đề hiện có");

  const existing = new Set(((existingRows ?? []) as { id: string }[]).map((r) => r.id));
  const rows: QuizRow[] = (parsed.data as Quiz[]).map((q) => {
    let id = q.id;
    while (!id || existing.has(id)) {
      id = nanoid(10);
    }
    existing.add(id);
    return {
      id,
      title: q.title.trim(),
      description: q.description?.trim() || null,
      questions: q.questions,
      created_at: toIsoString(q.createdAt),
      updated_at: toIsoString(q.updatedAt),
      deleted_at: null,
    };
  });

  const { error: insertError } = await supabase.from(TABLE).insert(rows);
  if (insertError) throw toError(insertError, "Không thể nhập đề thi lên Supabase");

  return rows.length;
}
