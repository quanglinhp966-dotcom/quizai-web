import { NextResponse } from "next/server";
import { FileParseError, parseFile } from "@/lib/fileParsers";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Chưa chọn file." }, { status: 400 });
    }
    const { text, markCount } = await parseFile(file);
    return NextResponse.json({ text, charCount: text.length, fileName: file.name, markCount });
  } catch (e) {
    if (e instanceof FileParseError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    console.error("[extract-text]", e);
    return NextResponse.json({ error: "Đã xảy ra lỗi khi xử lý file." }, { status: 500 });
  }
}
