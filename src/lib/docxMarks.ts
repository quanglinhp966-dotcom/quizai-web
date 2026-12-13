import JSZip from "jszip";
import { MARK_TAG } from "@/lib/answerKey";

const NEUTRAL = new Set(["", "auto", "000000", "ffffff", "none"]);
const RUN = /<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g;

/**
 * mammoth không đọc được màu chữ / màu nền, nên ta quét document.xml:
 * các đoạn chữ có màu (hoặc nền) khác màu chủ đạo của tài liệu sẽ được gắn
 * thuộc tính "highlight" để mammoth chuyển thành <mark>.
 */
export async function tagColoredRuns(buffer: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer);
  const entry = zip.file("word/document.xml");
  if (!entry) return buffer;
  const xml = await entry.async("string");

  type Info = { color: string; fill: string; len: number; highlighted: boolean };
  const infoOf = (run: string): Info => {
    const color = (/<w:color\b[^>]*w:val="([0-9A-Fa-f]{6}|auto)"/.exec(run)?.[1] ?? "").toLowerCase();
    const fill = (/<w:shd\b[^>]*w:fill="([0-9A-Fa-f]{6}|auto)"/.exec(run)?.[1] ?? "").toLowerCase();
    let len = 0;
    for (const m of run.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)) len += m[1].trim().length;
    return { color, fill, len, highlighted: /<w:highlight\b[^>]*w:val="(?!none)/.test(run) };
  };

  // Màu chủ đạo (theo số ký tự)
  const colorChars = new Map<string, number>();
  const fillChars = new Map<string, number>();
  let total = 0;
  for (const m of xml.matchAll(RUN)) {
    const i = infoOf(m[0]);
    if (!i.len) continue;
    total += i.len;
    colorChars.set(i.color, (colorChars.get(i.color) ?? 0) + i.len);
    fillChars.set(i.fill, (fillChars.get(i.fill) ?? 0) + i.len);
  }
  if (total === 0) return buffer;
  const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const domColor = top(colorChars);
  const domFill = top(fillChars);

  const shouldMark = (i: Info) =>
    i.len > 0 &&
    !i.highlighted &&
    ((!NEUTRAL.has(i.color) && i.color !== domColor) || (!NEUTRAL.has(i.fill) && i.fill !== domFill));

  let markedChars = 0;
  for (const m of xml.matchAll(RUN)) {
    const i = infoOf(m[0]);
    if (shouldMark(i)) markedChars += i.len;
  }
  if (markedChars === 0 || markedChars > total * 0.5) return buffer;

  const out = xml.replace(RUN, (run) => {
    if (!shouldMark(infoOf(run))) return run;
    const hl = '<w:highlight w:val="yellow"/>';
    if (/<w:rPr\s*\/>/.test(run)) return run.replace(/<w:rPr\s*\/>/, `<w:rPr>${hl}</w:rPr>`);
    if (/<w:rPr>/.test(run)) return run.replace("<w:rPr>", `<w:rPr>${hl}`);
    return run.replace(/^(<w:r(?:\s[^>]*)?>)/, `$1<w:rPr>${hl}</w:rPr>`);
  });
  zip.file("word/document.xml", out);
  return zip.generateAsync({ type: "nodebuffer" });
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");
}

type Seg = { t: string; m: boolean };
type Line = { plain: string; tagged: string; option: boolean; marked: boolean };

const LABEL_START = /^\s*(?:(?:câu|question|bài)\s*)?\d{1,3}\s*[.):]|^\s*\(?[A-Da-d]\s*[.):]/iu;
const OPTION_START = /^\s*\(?[A-Da-d]\s*[.):]\s*\S/;
const OPTION_INLINE = /(?:^|\s)\(?[A-Da-d]\s*[.):]\s*\S/g;
const MARK_TAGS = new Set(["strong", "b", "u", "mark"]);
const BLOCK_TAGS = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "br", "table", "blockquote"]);

/**
 * Chuyển HTML (từ mammoth) thành văn bản thuần, đồng thời gắn [ĐÁNH DẤU]
 * trước các phần in đậm/gạch chân/tô màu nằm trong dòng phương án A/B/C/D.
 */
export function htmlToMarkedText(html: string): { text: string; markCount: number } {
  const tokens = html.split(/(<[^>]+>)/);
  const lines: Line[] = [];
  let segs: Seg[] = [];
  let markDepth = 0;
  const lists: { ordered: boolean; n: number }[] = [];
  let pending: { label: string; option: boolean } | null = null;

  const flush = () => {
    const plainRaw = segs.map((s) => s.t).join("");
    if (!plainRaw.trim()) {
      segs = [];
      return;
    }
    let prefix = "";
    let optionHint = false;
    if (pending) {
      if (!LABEL_START.test(plainRaw)) prefix = pending.label;
      optionHint = pending.option;
      pending = null;
    }
    const plain = (prefix + plainRaw.replace(/[ \t]+/g, " ")).trim();
    const optionCount = (plain.match(OPTION_INLINE) ?? []).length;
    const option = optionHint || OPTION_START.test(plain) || optionCount >= 2;

    let tagged = prefix;
    let marked = false;
    let inMark = false;
    for (const s of segs) {
      if (s.m && option && s.t.trim()) {
        if (!inMark) {
          tagged += `${MARK_TAG} `;
          inMark = true;
          marked = true;
        }
      } else if (s.t.trim()) {
        inMark = false;
      }
      tagged += s.t;
    }
    lines.push({ plain, tagged: tagged.replace(/[ \t]+/g, " ").trim(), option, marked });
    segs = [];
  };

  for (const tok of tokens) {
    if (!tok) continue;
    if (!tok.startsWith("<")) {
      segs.push({ t: decodeEntities(tok), m: markDepth > 0 });
      continue;
    }
    const m = /^<(\/?)\s*([a-z0-9]+)/i.exec(tok);
    if (!m) continue;
    const closing = m[1] === "/";
    const name = m[2].toLowerCase();

    if (MARK_TAGS.has(name)) {
      markDepth = Math.max(0, markDepth + (closing ? -1 : 1));
    } else if (name === "ol" || name === "ul") {
      flush();
      if (closing) lists.pop();
      else lists.push({ ordered: name === "ol", n: 0 });
    } else if (name === "li") {
      flush();
      if (!closing) {
        const top = lists[lists.length - 1];
        if (top) {
          top.n++;
          const depth = lists.length;
          if (top.ordered) {
            const label = depth >= 2 && top.n <= 26 ? `${String.fromCharCode(64 + top.n)}. ` : `${top.n}. `;
            pending = { label, option: depth >= 2 };
          } else {
            pending = { label: "- ", option: false };
          }
        }
      }
    } else if (name === "td" || name === "th") {
      if (closing) segs.push({ t: "\t", m: false });
    } else if (name === "tr") {
      if (closing) flush();
    } else if (BLOCK_TAGS.has(name)) {
      flush();
    }
  }
  flush();

  // Bỏ nhãn nếu mọi dòng trong nhóm phương án đều được đánh dấu (không mang thông tin)
  const optionLines = lines.filter((l) => l.option);
  const markedOptionLines = optionLines.filter((l) => l.marked);
  const allUninformative = optionLines.length >= 8 && markedOptionLines.length / optionLines.length > 0.85;

  let i = 0;
  while (i < lines.length) {
    if (!lines[i].option) {
      i++;
      continue;
    }
    let j = i;
    while (j < lines.length && lines[j].option) j++;
    const group = lines.slice(i, j);
    if (allUninformative || (group.length >= 2 && group.every((l) => l.marked))) {
      for (const l of group) l.tagged = l.plain;
      for (const l of group) l.marked = false;
    }
    i = j;
  }

  const out: string[] = [];
  let markCount = 0;
  lines.forEach((l, idx) => {
    if (idx > 0 && !l.option && lines[idx - 1].option) out.push("");
    if (l.marked) markCount += (l.tagged.match(/\[ĐÁNH DẤU\]/g) ?? []).length;
    out.push(l.tagged);
  });
  return { text: out.join("\n"), markCount };
}

/** Đọc .docx giữ lại dấu hiệu in đậm / gạch chân / tô màu bằng nhãn [ĐÁNH DẤU] */
export async function docxToMarkedText(buffer: Buffer): Promise<{ text: string; markCount: number }> {
  const mammoth = (await import("mammoth")).default;

  let prepared = buffer;
  try {
    prepared = await tagColoredRuns(buffer);
  } catch {
    prepared = buffer;
  }

  const { value: html } = await mammoth.convertToHtml(
    { buffer: prepared },
    { styleMap: ["u => u", "highlight => mark"] },
  );
  const result = htmlToMarkedText(html);
  if (result.text.trim()) return result;

  const raw = await mammoth.extractRawText({ buffer });
  return { text: raw.value, markCount: 0 };
}
