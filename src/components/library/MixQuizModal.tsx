"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  buildManualMixedQuestions,
  buildMixedQuestions,
  parseQuestionRange,
  saveTempMixedQuiz,
  type MixStrategy,
} from "@/lib/mixQuiz";
import { createQuiz } from "@/lib/storage";
import type { Question, Quiz } from "@/types/quiz";

const DEFAULT_MIX_COUNT = 40;

type MixTab = "auto" | "manual";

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

  const [tab, setTab] = useState<MixTab>("auto");

  // --- State Tab 1: Trộn tự động ---
  const [selectedIds, setSelectedIds] = useState<string[]>(() => selectable.map((q) => q.id));
  const [countInput, setCountInput] = useState<number>(() => {
    const total = selectable.reduce((s, q) => s + q.questions.length, 0);
    return Math.min(DEFAULT_MIX_COUNT, total || 1);
  });
  const [strategy, setStrategy] = useState<MixStrategy>("random");

  // --- State Tab 2: Chọn thủ công từng câu ---
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() =>
    selectable.length > 0 ? { [selectable[0].id]: true } : {},
  );
  const [manualPicked, setManualPicked] = useState<Record<string, number[]>>({});
  const [rangeInputs, setRangeInputs] = useState<Record<string, string>>({});

  // --- State dùng chung ---
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [customTitle, setCustomTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Tính toán cho Tab 1
  const selectedQuizzes = useMemo(
    () => selectable.filter((q) => selectedIds.includes(q.id)),
    [selectable, selectedIds],
  );
  const totalAvailable = useMemo(
    () => selectedQuizzes.reduce((sum, q) => sum + q.questions.length, 0),
    [selectedQuizzes],
  );
  const effectiveCount = totalAvailable > 0 ? Math.min(Math.max(1, countInput), totalAvailable) : 0;
  const allSelectedAuto = selectable.length > 0 && selectedIds.length === selectable.length;

  // Tính toán cho Tab 2
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const manualStats = useMemo(() => {
    let totalQuestions = 0;
    let totalQuizzes = 0;
    const collected: Question[] = [];
    for (const q of selectable) {
      const indices = manualPicked[q.id];
      if (!indices || indices.length === 0) continue;
      totalQuizzes += 1;
      for (const idx of indices) {
        const item = q.questions[idx];
        if (item) {
          collected.push(item);
          totalQuestions += 1;
        }
      }
    }
    return { totalQuestions, totalQuizzes, collected };
  }, [selectable, manualPicked]);

  const suggestedTitle =
    tab === "auto"
      ? `Đề trộn tổng hợp (${effectiveCount} câu)`
      : `Đề tự chọn (${manualStats.totalQuestions} câu)`;

  const canSubmit = tab === "auto" ? totalAvailable > 0 && effectiveCount > 0 : manualStats.totalQuestions > 0;

  // --- Handlers Tab 1 ---
  function toggleQuizAuto(id: string) {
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

  function toggleAllAuto() {
    if (allSelectedAuto) {
      setSelectedIds([]);
    } else {
      const allIds = selectable.map((q) => q.id);
      const nextTotal = selectable.reduce((s, q) => s + q.questions.length, 0);
      setSelectedIds(allIds);
      setCountInput((prev) => (prev <= 0 ? Math.min(DEFAULT_MIX_COUNT, nextTotal) : Math.min(prev, nextTotal)));
    }
  }

  // --- Handlers Tab 2 ---
  function toggleExpand(quizId: string) {
    setExpandedIds((prev) => ({ ...prev, [quizId]: !prev[quizId] }));
  }

  function toggleQuestionManual(quizId: string, qIndex: number) {
    setManualPicked((prev) => {
      const current = prev[quizId] ?? [];
      const exists = current.includes(qIndex);
      const next = exists ? current.filter((i) => i !== qIndex) : [...current, qIndex].sort((a, b) => a - b);
      return { ...prev, [quizId]: next };
    });
  }

  function toggleAllInQuizManual(quiz: Quiz) {
    setManualPicked((prev) => {
      const current = prev[quiz.id] ?? [];
      const isAll = current.length === quiz.questions.length;
      return {
        ...prev,
        [quiz.id]: isAll ? [] : quiz.questions.map((_, i) => i),
      };
    });
  }

  function applyRange(quiz: Quiz) {
    const raw = rangeInputs[quiz.id] ?? "";
    const parsed = parseQuestionRange(raw, quiz.questions.length);
    if (parsed.length === 0) {
      setError(`Khoảng câu "${raw}" không hợp lệ (nhập ví dụ: 1-10, 15 trong phạm vi 1–${quiz.questions.length}).`);
      return;
    }
    setError("");
    setManualPicked((prev) => {
      const merged = Array.from(new Set([...(prev[quiz.id] ?? []), ...parsed])).sort((a, b) => a - b);
      return { ...prev, [quiz.id]: merged };
    });
    setRangeInputs((prev) => ({ ...prev, [quiz.id]: "" }));
    setExpandedIds((prev) => ({ ...prev, [quiz.id]: true }));
  }

  function clearAllManual() {
    setManualPicked({});
  }

  // --- Tạo bộ đề đầu ra ---
  function generate() {
    if (tab === "auto") {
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

    if (manualStats.collected.length === 0) {
      setError("Vui lòng chọn ít nhất 1 câu hỏi.");
      return null;
    }
    const questions = buildManualMixedQuestions({
      questions: manualStats.collected,
      shuffleQuestions,
      shuffleOptions,
    });
    const title = customTitle.trim() || `Đề tự chọn (${questions.length} câu)`;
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
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-brand-800 shadow-2xl"
      >
        {/* Header cố định */}
        <div className="shrink-0 space-y-3 border-b border-white/10 p-5 pb-4">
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

          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white/10 p-1" role="tablist" aria-label="Chế độ trộn đề">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "auto"}
              disabled={saving}
              onClick={() => {
                setTab("auto");
                setError("");
              }}
              className={`rounded-xl px-3 py-2 text-sm font-extrabold transition ${
                tab === "auto" ? "bg-white text-brand-700" : "hover:bg-white/10"
              }`}
            >
              🎲 Trộn tự động
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "manual"}
              disabled={saving}
              onClick={() => {
                setTab("manual");
                setError("");
              }}
              className={`rounded-xl px-3 py-2 text-sm font-extrabold transition ${
                tab === "manual" ? "bg-white text-brand-700" : "hover:bg-white/10"
              }`}
            >
              ☑️ Chọn thủ công từng câu
              {manualStats.totalQuestions > 0 ? ` (${manualStats.totalQuestions})` : ""}
            </button>
          </div>
        </div>

        {/* Nội dung cuộn độc lập bên trong */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {tab === "auto" ? (
            <>
              {/* Tab 1: Danh sách chọn đề */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-bold">
                    Chọn bộ đề ({selectedQuizzes.length}/{selectable.length})
                  </span>
                  <button
                    type="button"
                    onClick={toggleAllAuto}
                    disabled={selectable.length === 0 || saving}
                    className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold hover:bg-white/20 disabled:opacity-40"
                  >
                    {allSelectedAuto ? "Bỏ chọn tất cả" : "Chọn tất cả"}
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
                                onChange={() => toggleQuizAuto(q.id)}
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

              {/* Số câu & Chế độ lấy câu */}
              <div className="grid gap-3 sm:grid-cols-[170px_1fr]">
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

                <div>
                  <span className="mb-1 block text-sm font-bold">Chế độ lấy câu</span>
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
                        className={`rounded-xl px-3 py-2.5 text-left text-xs font-extrabold transition ${
                          strategy === id ? "bg-white text-brand-700" : "bg-white/10 hover:bg-white/20"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Tab 2: Tìm kiếm + Thanh tóm tắt */}
              <div className="space-y-2.5">
                <input
                  type="search"
                  value={searchQuery}
                  disabled={saving}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="🔍 Tìm nhanh theo nội dung câu hỏi…"
                  className="w-full rounded-xl border border-white/15 bg-brand-900/70 px-3.5 py-2.5 text-sm placeholder:text-white/40 focus:border-white/60 focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3.5 py-2 text-sm">
                  <span className="font-bold text-yellow-300">
                    ✅ Đã chọn {manualStats.totalQuestions} câu từ {manualStats.totalQuizzes} bộ đề
                  </span>
                  <button
                    type="button"
                    disabled={manualStats.totalQuestions === 0 || saving}
                    onClick={clearAllManual}
                    className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold hover:bg-white/20 disabled:opacity-40"
                  >
                    Bỏ chọn tất cả
                  </button>
                </div>
              </div>

              {/* Accordion danh sách bộ đề */}
              {selectable.length === 0 ? (
                <p className="rounded-xl bg-white/5 p-4 text-sm text-white/70">
                  Chưa có bộ đề nào có câu hỏi để chọn.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectable.map((quiz) => {
                    const pickedArr = manualPicked[quiz.id] ?? [];
                    const pickedSet = new Set(pickedArr);
                    const isAll = pickedArr.length === quiz.questions.length;

                    const matchingItems = quiz.questions
                      .map((q, idx) => ({ q, idx }))
                      .filter(({ q }) => !normalizedQuery || q.text.toLowerCase().includes(normalizedQuery));

                    if (normalizedQuery && matchingItems.length === 0) return null;

                    const isExpanded = normalizedQuery ? true : Boolean(expandedIds[quiz.id]);

                    return (
                      <div key={quiz.id} className="overflow-hidden rounded-2xl border border-white/10 bg-black/20">
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => toggleExpand(quiz.id)}
                            aria-expanded={isExpanded}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <span className="text-xs opacity-70" aria-hidden>
                              {isExpanded ? "▾" : "▸"}
                            </span>
                            <span className="truncate font-extrabold">{quiz.title}</span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                                pickedArr.length > 0 ? "bg-ans-green/80 text-white" : "bg-white/10 text-white/70"
                              }`}
                            >
                              {pickedArr.length}/{quiz.questions.length}
                            </span>
                          </button>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={rangeInputs[quiz.id] ?? ""}
                                disabled={saving}
                                onChange={(e) =>
                                  setRangeInputs((prev) => ({ ...prev, [quiz.id]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    applyRange(quiz);
                                  }
                                }}
                                placeholder="VD: 1-10, 15"
                                aria-label={`Chọn nhanh theo khoảng câu cho ${quiz.title}`}
                                className="w-24 rounded-lg border border-white/15 bg-brand-900/80 px-2 py-1 text-xs placeholder:text-white/40 focus:border-white/60 focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={saving || !(rangeInputs[quiz.id] ?? "").trim()}
                                onClick={() => applyRange(quiz)}
                                className="rounded-lg bg-white/15 px-2 py-1 text-xs font-bold hover:bg-white/25 disabled:opacity-40"
                              >
                                Áp dụng
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => toggleAllInQuizManual(quiz)}
                              className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20 disabled:opacity-40"
                            >
                              {isAll ? "Bỏ chọn" : "Chọn tất cả"}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <ul className="divide-y divide-white/5 border-t border-white/10">
                            {matchingItems.map(({ q, idx }) => {
                              const checked = pickedSet.has(idx);
                              return (
                                <li key={`${quiz.id}-${idx}`}>
                                  <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2 text-sm hover:bg-white/5">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={saving}
                                      onChange={() => toggleQuestionManual(quiz.id, idx)}
                                      className="mt-1 h-4 w-4 shrink-0 accent-green-500"
                                    />
                                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-xs font-extrabold text-white/80">
                                      Câu {idx + 1}
                                    </span>
                                    <span className="min-w-0 flex-1 break-words text-white/90">{q.text}</span>
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                  {normalizedQuery &&
                    selectable.every((q) =>
                      q.questions.every((item) => !item.text.toLowerCase().includes(normalizedQuery)),
                    ) && (
                      <p className="rounded-xl bg-white/5 p-4 text-sm text-white/70">
                        Không tìm thấy câu hỏi nào khớp với “{searchQuery}”.
                      </p>
                    )}
                </div>
              )}
            </>
          )}

          {/* Tên đề & Tùy chọn xáo trộn dùng chung */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-sm">
            <label className="block font-bold">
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
          </div>
        </div>

        {/* Footer cố định ở đáy */}
        <div className="shrink-0 space-y-2 border-t border-white/10 bg-brand-900/60 px-5 py-3.5">
          {error && (
            <p role="alert" className="rounded-xl bg-ans-red/25 px-3 py-2 text-sm text-red-100">
              ⚠️ {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={!canSubmit || saving}
              onClick={handlePlayNow}
              className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-extrabold hover:bg-white/25 disabled:opacity-40"
            >
              ⚡ Chơi ngay (không lưu)
            </button>
            <button
              type="button"
              disabled={!canSubmit || saving}
              onClick={() => void handleSaveAndPlay()}
              className="rounded-xl bg-ans-green px-5 py-2.5 text-sm font-extrabold hover:brightness-110 disabled:opacity-40"
            >
              {saving ? "Đang lưu..." : "💾 Lưu vào thư viện & Chơi"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
