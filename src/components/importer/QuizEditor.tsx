"use client";

import { useState } from "react";
import { nanoid } from "nanoid";
import { validateQuiz } from "@/lib/schemas";
import type { AllowedModel } from "@/lib/models";
import type { Question } from "@/types/quiz";
import { newQuestion, QuestionCard } from "./QuestionCard";
import { QuizChatAssistant } from "./QuizChatAssistant";

export function QuizEditor({
  initialTitle,
  initialQuestions,
  description,
  initialModel,
  saveLabel = "Lưu vào thư viện",
  onSave,
  onCancel,
  cancelLabel = "Hủy",
  notice,
  continueLabel,
  onSaveAndContinue,
}: {
  continueLabel?: string;
  onSaveAndContinue?: (title: string, questions: Question[]) => void | Promise<void>;
  notice?: string;
  description?: string;
  initialModel?: AllowedModel;
  initialTitle: string;
  initialQuestions: Question[];
  saveLabel?: string;
  onSave: (title: string, questions: Question[]) => void | Promise<void>;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [questions, setQuestions] = useState<Question[]>(initialQuestions);
  const [errors, setErrors] = useState<string[]>([]);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const update = (i: number, q: Question) => setQuestions((qs) => qs.map((x, k) => (k === i ? q : x)));
  const remove = (i: number) => setQuestions((qs) => qs.filter((_, k) => k !== i));
  const duplicate = (i: number) =>
    setQuestions((qs) => {
      const copy = { ...qs[i], id: nanoid(10), options: [...qs[i].options] as Question["options"] };
      return [...qs.slice(0, i + 1), copy, ...qs.slice(i + 1)];
    });
  const move = (i: number, dir: -1 | 1) =>
    setQuestions((qs) => {
      const j = i + dir;
      if (j < 0 || j >= qs.length) return qs;
      const next = [...qs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  async function handleSave(cb: (title: string, questions: Question[]) => void | Promise<void> = onSave) {
    const errs = validateQuiz(title, questions);
    setErrors(errs);
    setSaveError("");
    if (errs.length) return;
    setSaving(true);
    try {
      await cb(title, questions);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Không thể lưu đề.");
    } finally {
      setSaving(false);
    }
  }

  const lowCount = questions.filter((q) => q.confidence === "low").length;
  const filterActive = onlyFlagged && lowCount > 0;

  return (
    <div className="space-y-4">
      {notice && (
        <p role="status" className="rounded-xl bg-ans-yellow/20 px-4 py-3 text-sm text-yellow-100">
          ⚠️ {notice}
        </p>
      )}
      <div className="rounded-2xl border border-white/10 bg-brand-800/80 p-4">
        <label className="mb-1 block text-sm font-bold text-white/70" htmlFor="quiz-title">
          Tiêu đề đề thi
        </label>
        <input
          id="quiz-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ví dụ: Ôn tập Lịch sử lớp 10"
          className="w-full rounded-lg border border-white/15 bg-brand-900/70 px-3 py-2 text-lg font-bold focus:border-white/60 focus:outline-none"
        />
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/60">
          <span>{questions.length} câu hỏi</span>
          {lowCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlyFlagged((v) => !v)}
              aria-pressed={filterActive}
              className={`rounded-full px-3 py-1 font-bold transition ${
                filterActive
                  ? "bg-ans-yellow text-brand-900"
                  : "bg-ans-yellow/20 text-yellow-200 hover:bg-ans-yellow/30"
              }`}
            >
              ⚠️ {lowCount} câu cần kiểm tra lại đáp án {filterActive ? "— bấm để hiện tất cả" : "— bấm để chỉ xem các câu này"}
            </button>
          )}
        </p>
      </div>

      {questions.map((q, i) =>
        filterActive && q.confidence !== "low" ? null : (
          <QuestionCard
            key={q.id}
            index={i}
            total={questions.length}
            question={q}
            onChange={(nq) => update(i, nq)}
            onDelete={() => remove(i)}
            onDuplicate={() => duplicate(i)}
            onMove={(d) => move(i, d)}
          />
        ),
      )}

      <button
        type="button"
        onClick={() => setQuestions((qs) => [...qs, newQuestion()])}
        className="w-full rounded-2xl border-2 border-dashed border-white/30 py-4 font-bold hover:bg-white/10"
      >
        ＋ Thêm câu hỏi
      </button>

      {(errors.length > 0 || saveError) && (
        <div role="alert" className="rounded-xl bg-ans-red/20 p-3 text-sm text-red-100">
          <ul className="list-disc space-y-0.5 pl-5">
            {errors.slice(0, 8).map((e) => (
              <li key={e}>{e}</li>
            ))}
            {errors.length > 8 && <li>… và {errors.length - 8} lỗi khác.</li>}
            {saveError && <li>{saveError}</li>}
          </ul>
        </div>
      )}

      <div className="sticky bottom-3 z-10 flex justify-end gap-2 rounded-2xl border border-white/10 bg-brand-900/90 p-3 backdrop-blur">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-xl bg-white/10 px-4 py-2.5 font-bold hover:bg-white/20 disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        {onSaveAndContinue && (
          <button
            type="button"
            onClick={() => void handleSave(onSaveAndContinue)}
            disabled={saving}
            className="rounded-xl bg-ans-blue px-5 py-2.5 font-extrabold hover:brightness-110 disabled:opacity-50"
          >
            {saving ? "Đang lưu…" : (continueLabel ?? "Lưu & tiếp tục")}
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="rounded-xl bg-ans-green px-5 py-2.5 font-extrabold hover:brightness-110 disabled:opacity-50"
        >
          {saving ? "⏳ Đang lưu…" : `💾 ${saveLabel}`}
        </button>
      </div>

      <QuizChatAssistant
        title={title}
        description={description}
        questions={questions}
        initialModel={initialModel}
        onApplyQuestions={setQuestions}
      />
    </div>
  );
}
