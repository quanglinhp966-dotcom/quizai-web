import { NextResponse } from "next/server";
import { z } from "zod";
import { chatEditQuiz, QuizApiError } from "@/lib/gemini";
import { StoredQuestionSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

const ChatEditRequestSchema = z.object({
  message: z
    .string({ error: "Vui lòng nhập yêu cầu." })
    .trim()
    .min(1, "Vui lòng nhập yêu cầu cho Trợ lý AI.")
    .max(2000, "Yêu cầu quá dài (tối đa 2.000 ký tự)."),
  title: z.string().max(300).optional(),
  description: z.string().max(1000).optional(),
  questions: z.array(StoredQuestionSchema).max(100),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      }),
    )
    .max(10)
    .optional(),
  model: z.string().optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }

  const parsed = ChatEditRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." },
      { status: 400 },
    );
  }

  try {
    const result = await chatEditQuiz({
      message: parsed.data.message,
      title: parsed.data.title,
      description: parsed.data.description,
      questions: parsed.data.questions,
      history: parsed.data.history?.slice(-4),
      model: parsed.data.model,
    });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof QuizApiError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "Đã xảy ra lỗi không xác định khi gọi Trợ lý AI." }, { status: 500 });
  }
}
