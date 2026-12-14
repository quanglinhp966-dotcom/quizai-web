"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_TEXT_LENGTH, MAX_QUESTION_COUNT } from "@/lib/schemas";
import { MODEL_OPTIONS, defaultModelForMode, type AllowedModel } from "@/lib/models";
import { runBatches, type Progress } from "@/lib/batchRunner";
import { createQuiz } from "@/lib/storage";
import type { ImportMode, Question } from "@/types/quiz";
import { FileDropzone, type LoadedFile } from "./FileDropzone";
import { QuizEditor } from "./QuizEditor";
import { ThemeButton } from "@/components/ThemeProvider";

const MODES: { id: ImportMode; title: string; desc: string; icon: string }[] = [
  {
    id: "extract",
    icon: "🧩",
    title: "Bóc tách đề có sẵn",
    desc: "Nhận diện câu hỏi, đáp án A/B/C/D và đáp án đúng từ đề hoặc đề cương lộn xộn.",
  },
  {
    id: "generate",
    icon: "✨",
    title: "Tạo trắc nghiệm từ thông tin",
    desc: "Từ đoạn văn hoặc câu hỏi tự luận, AI tự sinh câu 4 đáp án kèm lời giải thích.",
  },
];

export function ImporterClient() {
  const router = useRouter();
  const [mode, setMode] = useState<ImportMode>("extract");
  const [model, setModel] = useState<AllowedModel>(() => defaultModelForMode("extract"));
  const [text, setText] = useState("");
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [count, setCount] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<{
    title: string;
    questions: Question[];
    usedModels?: string[];
    notice?: string;
    remainingText?: string;
  } | null>(null);

  function switchMode(next: ImportMode) {
    setMode(next);
    setModel(defaultModelForMode(next));
  }
  const [part, setPart] = useState(1);
  const [progress, setProgress] = useState<Progress | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  async function handleGenerate(overrideText?: string, partNo = 1) {
    const source = overrideText ?? text;
    setError("");
    if (source.trim().length < 20) {
      setError("Vui lòng nhập hoặc tải lên nội dung (tối thiểu 20 ký tự).");
      return;
    }
    if (source.length > MAX_TEXT_LENGTH) {
      setError(`Nội dung quá dài (tối đa ${MAX_TEXT_LENGTH.toLocaleString("vi-VN")} ký tự). Hãy rút gọn văn bản.`);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setProgress(null);
    try {
      const result = await runBatches({
        mode,
        text: source,
        count,
        model,
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (result.questions.length > 0) {
        setPart(partNo);
        setDraft({
          title: partNo > 1 ? `${result.title} (Phần ${partNo})` : result.title,
          questions: result.questions,
          usedModels: result.usedModels,
          notice: result.notice,
          remainingText: result.remainingText,
        });
      } else if (result.error) {
        setError(result.error);
      }
      // đã hủy và chưa có câu nào: quay về màn hình nhập
    } finally {
      abortRef.current = null;
      setLoading(false);
      setProgress(null);
    }
  }

  if (draft) {
    const remaining = draft.remainingText;
    return (
      <div>
        <h1 className="mb-1 text-2xl font-extrabold">Duyệt & chỉnh sửa câu hỏi{part > 1 ? ` — Phần ${part}` : ""}</h1>
        <p className="mb-2 text-white/70">Kiểm tra lại nội dung, sửa nếu cần rồi lưu vào thư viện đề.</p>
        {draft.usedModels && draft.usedModels.length > 0 && (
          <p className="mb-4 text-xs text-white/60">
            🤖 Đã tạo bằng model: <span className="font-bold text-white/90">{draft.usedModels.join(", ")}</span>
          </p>
        )}
        <QuizEditor
          initialTitle={draft.title}
          initialQuestions={draft.questions}
          initialModel={model}
          notice={draft.notice}
          cancelLabel="← Quay lại"
          onCancel={() => setDraft(null)}
          onSave={async (title, questions) => {
            await createQuiz({ title, questions });
            router.push("/");
          }}
          continueLabel={`➡ Lưu Phần ${part} & lấy tiếp Phần ${part + 1}`}
          onSaveAndContinue={
            remaining
              ? async (title, questions) => {
                  const t = part === 1 && !/phần\s*1/i.test(title) ? `${title} (Phần 1)` : title;
                  await createQuiz({ title: t, questions });
                  setText(remaining);
                  setFile(null);
                  setDraft(null);
                  void handleGenerate(remaining, part + 1);
                }
              : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Tạo đề bằng AI</h1>
          <p className="text-white/70">
            Dán văn bản hoặc tải file, chọn chế độ rồi để Gemini xử lý. Tối đa {MAX_QUESTION_COUNT} câu mỗi lượt, tự chia
            đợt (mỗi đợt ≤ 25 câu, nghỉ 4 giây giữa các đợt để tránh giới hạn tốc độ của Free tier).
          </p>
        </div>
        <ThemeButton />
      </div>

      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Chế độ">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => switchMode(m.id)}
            className={`rounded-2xl border-2 p-4 text-left transition ${
              mode === m.id ? "border-white bg-white/15" : "border-white/15 bg-white/5 hover:bg-white/10"
            }`}
          >
            <div className="text-2xl">{m.icon}</div>
            <div className="font-extrabold">{m.title}</div>
            <div className="text-sm text-white/70">{m.desc}</div>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-white/60">Model AI ưu tiên</div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Chọn model AI">
          {MODEL_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={model === opt.id}
              disabled={loading}
              onClick={() => setModel(opt.id)}
              className={`rounded-xl px-3 py-2 text-sm font-bold transition ${
                model === opt.id
                  ? "bg-white text-brand-700"
                  : "bg-white/10 text-white/85 hover:bg-white/20"
              } disabled:opacity-50`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <FileDropzone
        disabled={loading}
        onText={(t, f) => {
          setText(t);
          setFile(f);
          setError("");
        }}
      />

      <div>
        <div className="mb-1 flex items-center justify-between text-sm">
          <label htmlFor="source-text" className="font-bold">
            Nội dung văn bản {file && <span className="font-normal text-white/60">• từ file {file.name}</span>}
          </label>
          <span className={text.length > MAX_TEXT_LENGTH ? "text-red-300" : "text-white/60"}>
            {text.length.toLocaleString("vi-VN")} / {MAX_TEXT_LENGTH.toLocaleString("vi-VN")} ký tự
          </span>
        </div>
        {file?.markCount ? (
          <p className="mb-1 text-xs text-green-300">
            ✓ Phát hiện {file.markCount} phương án được in đậm/gạch chân/tô màu (đã gắn nhãn [ĐÁNH DẤU] để AI nhận làm đáp án đúng).
          </p>
        ) : null}
        <textarea
          id="source-text"
          value={text}
          disabled={loading}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            mode === "extract"
              ? "Dán đề trắc nghiệm có sẵn vào đây…"
              : "Dán đoạn văn, ghi chú hoặc danh sách câu hỏi tự luận vào đây…"
          }
          className="min-h-[220px] w-full rounded-2xl border border-white/15 bg-brand-900/70 p-4 text-white placeholder:text-white/40 focus:border-white/60 focus:outline-none"
        />
      </div>

      {mode === "generate" && (
        <label className="flex items-center gap-3 font-bold">
          Số câu hỏi cần tạo
          <input
            type="number"
            min={1}
            max={MAX_QUESTION_COUNT}
            value={count}
            onChange={(e) => setCount(Math.min(MAX_QUESTION_COUNT, Math.max(1, Number(e.target.value) || 1)))}
            className="w-24 rounded-lg border border-white/15 bg-brand-900/70 px-3 py-2"
          />
        </label>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-ans-red/20 px-4 py-3 text-red-100">
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-4" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-extrabold">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              {progress
                ? `Đang xử lý đợt ${progress.batch}/${progress.total}${
                    progress.have > 0 ? ` (đã có ${progress.have} câu)` : ""
                  }…`
                : "Đang chuẩn bị…"}
            </span>
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="rounded-xl bg-ans-red px-4 py-2 font-bold hover:brightness-110"
            >
              Hủy
            </button>
          </div>
          {progress && (
            <div className="h-3 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-ans-green transition-all duration-500"
                style={{ width: `${Math.max(8, ((progress.batch - 1) / progress.total) * 100)}%` }}
              />
            </div>
          )}
          {progress?.note && <p className="text-sm text-yellow-200">{progress.note}</p>}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => handleGenerate()}
          className="w-full rounded-2xl bg-ans-green px-6 py-4 text-lg font-extrabold shadow-lg hover:brightness-110 sm:w-auto"
        >
          ✨ Tạo câu hỏi bằng AI
        </button>
      )}
    </div>
  );
}
