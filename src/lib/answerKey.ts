/** Nhãn đánh dấu phương án được in đậm / gạch chân / tô màu trong file .docx */
export const MARK_TAG = "[ĐÁNH DẤU]";

/** Dòng ngăn cách giữa nội dung đề và bảng đáp án tổng hợp khi gửi lên API */
export const ANSWER_KEY_MARKER = "=== BẢNG ĐÁP ÁN TỔNG HỢP (đối chiếu theo số thứ tự câu) ===";

const PAIR = /(\d{1,3})\s*[.\-:)]?\s*([A-Da-d])(?![\p{L}\d])/gu;
const KEY_HEADER = /^[ \t]*(?:bảng[ \t]+)?(?:đáp[ \t]*án|dap[ \t]*an|answer[ \t]*key|key)\b[^\n]*$/gimu;

export function countPairs(text: string): number {
  return [...text.matchAll(PAIR)].length;
}

/** Một dòng chỉ gồm các cặp "số + chữ cái" (và dấu ngăn cách) => dòng của bảng đáp án */
function isKeyLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  const rest = t
    .replace(PAIR, "")
    .replace(/(?:câu|cau|question|đáp\s*án|dap\s*an)/giu, "")
    .replace(/[\s,;:.\-–—→=|\t()]+/g, "");
  return rest.length === 0 && countPairs(t) > 0;
}

/**
 * Tách bảng đáp án tổng hợp ở cuối văn bản (dạng "1A 2B", "1.A 2.B", "Câu 1: A"...).
 * Trả về phần nội dung đề và bảng đáp án (rỗng nếu không phát hiện).
 */
export function extractAnswerKey(text: string): { body: string; key: string } {
  const trimmed = text.trim();

  // 1) Có tiêu đề "Đáp án" / "Bảng đáp án" ở phần cuối
  const headers = [...trimmed.matchAll(KEY_HEADER)];
  for (let i = headers.length - 1; i >= 0; i--) {
    const idx = headers[i].index ?? 0;
    if (idx < trimmed.length * 0.5) break;
    const tail = trimmed.slice(idx);
    if (tail.length <= 8000 && countPairs(tail) >= 3) {
      return { body: trimmed.slice(0, idx).trim(), key: tail.trim() };
    }
  }

  // 2) Không có tiêu đề: gom các dòng "kiểu đáp án" liên tiếp ở cuối văn bản
  const lines = trimmed.split("\n");
  let end = lines.length;
  while (end > 0 && !lines[end - 1].trim()) end--;
  let start = end;
  let pairs = 0;
  while (start > 0) {
    const line = lines[start - 1];
    if (!line.trim()) {
      start--;
      continue;
    }
    if (!isKeyLine(line)) break;
    pairs += countPairs(line);
    start--;
  }
  while (start < end && !lines[start].trim()) start++;
  if (pairs >= 5 && lines.slice(start, end).join("\n").length <= 8000) {
    // gồm cả dòng tiêu đề ngắn ngay phía trên (nếu có)
    return {
      body: lines.slice(0, start).join("\n").trim(),
      key: lines.slice(start, end).join("\n").trim(),
    };
  }
  return { body: trimmed, key: "" };
}

/** Ghép nội dung đề với bảng đáp án để gửi lên API */
export function attachAnswerKey(body: string, key: string): string {
  return key ? `${body}\n\n${ANSWER_KEY_MARKER}\n${key}` : body;
}

/** Tách ngược nội dung đề và bảng đáp án đã được ghép bằng attachAnswerKey */
export function splitAttachedKey(text: string): { body: string; key: string } {
  const i = text.indexOf(ANSWER_KEY_MARKER);
  if (i < 0) return { body: text, key: "" };
  return { body: text.slice(0, i).trim(), key: text.slice(i + ANSWER_KEY_MARKER.length).trim() };
}
