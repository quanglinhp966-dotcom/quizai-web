export const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB (dưới giới hạn 4.5MB của Vercel Hobby)
export const ALLOWED_EXTENSIONS = ["txt", "pdf", "docx"] as const;

export class FileParseError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function getExtension(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

export async function parseFile(file: File): Promise<{ text: string; markCount: number }> {
  const ext = getExtension(file.name);
  if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
    throw new FileParseError("Chỉ hỗ trợ file .txt, .pdf hoặc .docx.");
  }
  if (file.size === 0) throw new FileParseError("File rỗng.");
  if (file.size > MAX_FILE_SIZE) throw new FileParseError("Tệp quá lớn (tối đa 4MB).", 413);

  const buffer = Buffer.from(await file.arrayBuffer());
  let text = "";
  let markCount = 0;
  try {
    if (ext === "txt") {
      text = buffer.toString("utf-8");
    } else if (ext === "docx") {
      const { docxToMarkedText } = await import("@/lib/docxMarks");
      const result = await docxToMarkedText(buffer);
      text = result.text;
      markCount = result.markCount;
    } else {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const result = await extractText(pdf, { mergePages: true });
      text = Array.isArray(result.text) ? result.text.join("\n") : result.text;
    }
  } catch {
    throw new FileParseError(
      "Không đọc được nội dung file. File có thể bị hỏng hoặc được bảo vệ bằng mật khẩu.",
      422,
    );
  }

  text = text.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) {
    throw new FileParseError(
      ext === "pdf"
        ? "PDF không có văn bản có thể trích xuất (có thể là file scan ảnh). Hãy dán nội dung trực tiếp."
        : "File không có nội dung văn bản.",
      422,
    );
  }
  return { text, markCount };
}
