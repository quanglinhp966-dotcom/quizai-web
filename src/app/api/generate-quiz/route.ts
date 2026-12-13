import { NextResponse } from "next/server";
import { generateQuiz, QuizApiError } from "@/lib/gemini";
import { GenerateRequestSchema } from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }

  const parsed = GenerateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  try {
    const result = await generateQuiz(parsed.data);
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof QuizApiError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "Đã xảy ra lỗi không xác định." }, { status: 500 });
  }
}
