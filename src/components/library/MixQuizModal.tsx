"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { buildMixedQuestions, saveTempMixedQuiz, type MixStrategy } from "@/lib/mixQuiz";
import { createQuiz } from "@/lib/storage";
import type { Quiz } from "@/types/quiz";

const DEFAULT_MIX_COUNT = 40;

export function MixQuizModal({
  quizzes,
  onClose,
  onSavedToLibrary,
}: {
  quizzes: Quiz[];
  onClose: () => void;
  onSavedToLibrary: (quiz: Quiz) => void;
}) {
  const router = useRouter();
  const selectable = useMemo(() => quizzes.filter((q) => q.questions.length > 0), [quizzes]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() => selectable.map((q) => q.id));
  const [countInput, setCountInput] = useState<number>(() => {
    const total = selectable.reduce((s, q) => s + q.questions.length, 0);
    return Math.min(DEFAULT_MIX_COUNT, total || 1);
  });
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [strategy, setStrategy] = useState<MixStrategy>("random");
  const [customTitle, setCustomTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedQuizzes = useMemo(
    () => selectable.filter((q) => selectedIds.includes(q.id)),
    [selectable, selectedIds],
  );
  const totalAvailable = useMemo(
    () => selectedQuizzes.reduce((sum, q) => sum + q.questions.length, 0),
    [selectedQuizzes],
  );

  const effectiveCount = totalAvailable > 0 ? Math.min(Math.max(1, countInput), totalAvailable) : 0;
  const suggestedTitle = `Đề trộn tổng hợp (${effectiveCount} câu)`;
  const allSelected = selectable.length > 0 && selectedIds.length === selectable.length;

  function toggleQuiz(id: string) {
    setSelectedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      const nextTotal = selectable
        .filter((q) => next.includes(q.id))
        .reduce((sum, q) => sum + q.questions.length, 0);
      if (nextTotal > 0 && countInput > nextTotal) {
        setCountInput(nextTotal);
      } else if (nextTotal > 0 && countInput <= 0) {
        setCountInput(Math.min(DEFAULT_MIX_COUNT, nextTotal));
      }
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      const allIds = selectable.map((q) => q.id);
      const nextTotal = selectable.reduce((s, q) => s + q.questions.length, 0);
      setSelectedIds(allIds);
      setCountInput((prev) => (prev <= 0 ? Math.min(DEFAULT_MIX_COUNT, nextTotal) : Math.min(prev, nextTotal)));
    }
  }

  function generate() {
    if (selectedQuizzes.length === 0 || effectiveCount <= 0) {
      setError("Vui lòng chọn ít nhất 1 bộ đề có câu hỏi.");
      return null;
    }
    const questions = buildMixedQuestions({
      quizzes: selectedQuizzes,
      count: effectiveCount,
      strategy,
      shuffleQuestions,
      shuffleOptions,
    });
    if (questions.length === 0) {
      setError("Không có câu hỏi nào để trộn.");
      return null;
    }
    const title = customTitle.trim() || `Đề trộn tổng hợp (${questions.length} câu)`;
    return { title, questions };
  }

  function handlePlayNow() {
    setError("");
    const built = generate();
    if (!built) return;
    try {
      const temp = saveTempMixedQuiz(built.title, built.questions);
      onClose();
      router.push(`/play/${temp.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể tạo đề trộn tạm thời.");
    }
  }

  async function handleSaveAndPlay() {
    setError("");
    const built = generate();
    if (!built) return;
    setSaving(true);
    try {
      const created = await createQuiz({ title: built.title, questions: built.questions });
      onSavedToLibrary(created);
      onClose();
      router.push(`/play/${created.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể lưu bộ đề trộn lên Supabase.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Trộn đề từ thư viện"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded-3xl border border-white/15 bg-brand-800 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold">🔀 Trộn đề từ thư viện</h2>
            <p className="text-sm text-white/70">Ghép nhiều bộ đề đang hoạt động thành một đề thi mới.</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Đóng hộp thoại trộn đề"
            className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-bold hover:bg-white/20 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {/* Danh sách chọn đề */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-bold">
              Chọn bộ đề ({selectedQuizzes.length}/{selectable.length})
            </span>
            <button
              type="button"
              onClick={toggleAll}
              disabled={selectable.length === 0 || saving}
              className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold hover:bg-white/20 disabled:opacity-40"
            >
              {allSelected ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </button>
          </div>

          {selectable.length === 0 ? (
            <p className="rounded-xl bg-white/5 p-4 text-sm text-white/70">
              Chưa có bộ đề nào có câu hỏi để trộn.
            </p>
          ) : (
            <ul className="max-h-48 space-y-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/20 p-2">
              {selectable.map((q) => {
                const checked = selectedIds.includes(q.id);
                return (
                  <li key={q.id}>
                    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-white/10">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={saving}
                          onChange={() => toggleQuiz(q.id)}
                          className="h-4 w-4 shrink-0 accent-green-500"
                        />
                        <span className="truncate font-bold">{q.title}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold text-white/80">
                        {q.questions.length} câu
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="text-sm font-bold text-yellow-300">
            📊 Tổng số câu hiện có từ các đề đã chọn: {totalAvailable} câu
          </p>
        </div>

        {/* Số câu & Tên đề */}
        <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
          <label className="block text-sm font-bold">
            Số câu muốn lấy
            <input
              type="number"
              min={1}
              max={Math.max(1, totalAvailable)}
              disabled={totalAvailable === 0 || saving}
              value={totalAvailable === 0 ? "" : effectiveCount}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!Number.isFinite(v)) return;
                setCountInput(Math.min(totalAvailable, Math.max(1, Math.floor(v))));
              }}
              className="mt-1 w-full rounded-xl border border-white/15 bg-brand-900/70 px-3 py-2 font-extrabold focus:border-white/60 focus:outline-none disabled:opacity-50"
            />
          </label>
          <label className="block text-sm font-bold">
            Tên bộ đề trộn
            <input
              type="text"
              disabled={saving}
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={suggestedTitle}
              className="mt-1 w-full rounded-xl border border-white/15 bg-brand-900/70 px-3 py-2 font-bold placeholder:text-white/40 focus:border-white/60 focus:outline-none"
            />
          </label>
        </div>

        {/* Tùy chọn trộn */}
        <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-sm">
          <div className="flex flex-wrap gap-4">
            <label className="flex cursor-pointer items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                disabled={saving}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="h-4 w-4 accent-green-500"
              />
              Xáo trộn thứ tự câu hỏi
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={shuffleOptions}
                disabled={saving}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="h-4 w-4 accent-green-500"
              />
              Xáo trộn thứ tự đáp án A/B/C/D
            </label>
          </div>

          <div className="pt-1">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-white/60">
              Chế độ lấy câu
            </span>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Chế độ lấy câu">
              {(
                [
                  ["random", "🎲 Ngẫu nhiên hoàn toàn"],
                  ["proportional", "⚖️ Chia đều tỷ lệ giữa các đề"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={strategy === id}
                  disabled={saving}
                  onClick={() => setStrategy(id)}
                  className={`rounded-xl px-3 py-2 text-left text-xs font-extrabold transition ${
                    strategy === id ? "bg-white text-brand-700" : "bg-white/10 hover:bg-white/20"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-ans-red/25 px-3 py-2 text-sm text-red-100">
            ⚠️ {error}
          </p>
        )}

        {/* Hành động */}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={totalAvailable === 0 || saving}
            onClick={handlePlayNow}
            className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-extrabold hover:bg-white/25 disabled:opacity-40"
          >
            ⚡ Chơi ngay (không lưu)
          </button>
          <button
            type="button"
            disabled={totalAvailable === 0 || saving}
            onClick={() => void handleSaveAndPlay()}
            className="rounded-xl bg-ans-green px-5 py-2.5 text-sm font-extrabold hover:brightness-110 disabled:opacity-40"
          >
            {saving ? "Đang lưu..." : "💾 Lưu vào thư viện & Chơi"}
          </button>
        </div>
      </div>
    </div>
  );
}
