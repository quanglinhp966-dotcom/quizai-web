"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuizzes } from "@/hooks/useQuizzes";
import { useAttempts } from "@/hooks/usePlayHooks";
import { bestAttempt } from "@/lib/attempts";
import {
  deleteQuiz,
  emptyTrash,
  exportQuizzesJson,
  importQuizzesJson,
  restoreQuiz,
  softDeleteQuiz,
} from "@/lib/storage";

export function Library() {
  const { quizzes, ready } = useQuizzes();
  const attempts = useAttempts();
  const [tab, setTab] = useState<"active" | "trash">("active");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeQuizzes = quizzes.filter((q) => !q.deletedAt);
  const trashedQuizzes = quizzes.filter((q) => Boolean(q.deletedAt));
  const filtered = activeQuizzes.filter((q) => q.title.toLowerCase().includes(query.trim().toLowerCase()));

  function handleExport() {
    const blob = new Blob([exportQuizzesJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quizai-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImport(file: File) {
    try {
      const n = importQuizzesJson(await file.text());
      setMessage({ type: "ok", text: `Đã nhập ${n} đề thi.` });
    } catch (e) {
      setMessage({ type: "err", text: e instanceof Error ? e.message : "Không thể nhập file." });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function handleSoftDelete(id: string) {
    softDeleteQuiz(id);
    setMessage({ type: "ok", text: "Đã chuyển vào Thùng rác" });
  }

  function handleRestore(id: string) {
    restoreQuiz(id);
    setMessage({ type: "ok", text: "Đã khôi phục đề thi về Thư viện." });
  }

  function handlePermanentDelete(id: string, title: string) {
    if (!window.confirm(`Xóa vĩnh viễn đề "${title}"? Hành động này không thể hoàn tác.`)) return;
    deleteQuiz(id);
    setMessage({ type: "ok", text: "Đã xóa vĩnh viễn đề thi." });
  }

  function handleEmptyTrash() {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa vĩnh viễn toàn bộ ${trashedQuizzes.length} đề trong Thùng rác? Hành động này không thể hoàn tác.`,
      )
    ) {
      return;
    }
    emptyTrash();
    setMessage({ type: "ok", text: "Đã dọn sạch Thùng rác." });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Thư viện đề</h1>
          <p className="text-white/70">Các đề trắc nghiệm của bạn được lưu ngay trên trình duyệt này.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
          <div className="flex rounded-xl bg-white/10 p-1" role="tablist" aria-label="Chế độ xem thư viện">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "active"}
              onClick={() => setTab("active")}
              className={`rounded-lg px-3 py-1.5 transition ${
                tab === "active" ? "bg-white text-brand-700" : "hover:bg-white/10"
              }`}
            >
              📚 Thư viện ({activeQuizzes.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "trash"}
              onClick={() => setTab("trash")}
              className={`rounded-lg px-3 py-1.5 transition ${
                tab === "trash" ? "bg-white text-brand-700" : "hover:bg-white/10"
              }`}
            >
              🗑 Thùng rác ({trashedQuizzes.length})
            </button>
          </div>
          <button onClick={() => fileRef.current?.click()} className="rounded-xl bg-white/10 px-3 py-2 hover:bg-white/20">
            ⬆ Nhập JSON
          </button>
          <button
            onClick={handleExport}
            disabled={activeQuizzes.length === 0}
            className="rounded-xl bg-white/10 px-3 py-2 hover:bg-white/20 disabled:opacity-40"
          >
            ⬇ Xuất JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImport(f);
            }}
          />
        </div>
      </div>

      {message && (
        <p
          role="status"
          className={`rounded-xl px-4 py-2 ${message.type === "ok" ? "bg-ans-green/30" : "bg-ans-red/30"}`}
        >
          {message.text}
        </p>
      )}

      {tab === "active" ? (
        <>
          {activeQuizzes.length > 0 && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="🔍 Tìm đề theo tiêu đề…"
              className="w-full rounded-xl border border-white/15 bg-brand-900/70 px-4 py-3 placeholder:text-white/40 focus:border-white/60 focus:outline-none"
            />
          )}

          {!ready ? (
            <p className="text-white/70">Đang tải…</p>
          ) : activeQuizzes.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-white/5 p-10 text-center">
              <div className="text-5xl">📚</div>
              <p className="mt-3 text-lg font-bold">Thư viện đang trống</p>
              <p className="text-white/70">Hãy tạo đề đầu tiên bằng cách dán văn bản hoặc tải file lên.</p>
              <Link
                href="/import"
                className="mt-4 inline-block rounded-xl bg-ans-green px-5 py-3 font-extrabold hover:brightness-110"
              >
                ✨ Tạo đề bằng AI
              </Link>
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-white/70">Không có đề nào khớp với “{query}”.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((q) => (
                <li key={q.id} className="flex flex-col rounded-2xl border border-white/10 bg-brand-800/80 p-4 shadow-lg">
                  <h2 className="line-clamp-2 text-lg font-extrabold">{q.title}</h2>
                  <p className="mt-1 text-sm text-white/60">
                    {q.questions.length} câu • {new Date(q.createdAt).toLocaleDateString("vi-VN")}
                  </p>
                  {bestAttempt(attempts, q.id) && (
                    <p className="mt-1 text-sm font-bold text-yellow-300">
                      🏆 Điểm cao: {bestAttempt(attempts, q.id)!.score.toLocaleString("vi-VN")} (
                      {bestAttempt(attempts, q.id)!.accuracy}%)
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2 text-sm font-bold">
                    <Link
                      href={`/play/${q.id}`}
                      aria-disabled={q.questions.length === 0}
                      className={`rounded-lg bg-ans-green px-3 py-2 hover:brightness-110 ${
                        q.questions.length === 0 ? "pointer-events-none opacity-50" : ""
                      }`}
                    >
                      ▶ Chơi
                    </Link>
                    <Link href={`/quiz/${q.id}`} className="rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20">
                      ✏️ Sửa
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleSoftDelete(q.id)}
                      className="rounded-lg bg-white/10 px-3 py-2 text-red-300 hover:bg-white/20"
                    >
                      🗑 Xóa
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {trashedQuizzes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-sm text-white/70">
                Các đề trong Thùng rác có thể khôi phục lại Thư viện chính hoặc xóa vĩnh viễn.
              </p>
              <button
                type="button"
                onClick={handleEmptyTrash}
                className="rounded-xl bg-ans-red px-4 py-2 text-sm font-extrabold hover:brightness-110"
              >
                🧹 Dọn sạch thùng rác
              </button>
            </div>
          )}

          {!ready ? (
            <p className="text-white/70">Đang tải…</p>
          ) : trashedQuizzes.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-white/5 p-10 text-center">
              <div className="text-5xl">🗑</div>
              <p className="mt-3 text-lg font-bold">Thùng rác đang trống</p>
              <p className="text-white/70">Các đề bạn xóa khỏi Thư viện chính sẽ xuất hiện tại đây.</p>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {trashedQuizzes.map((q) => (
                <li key={q.id} className="flex flex-col rounded-2xl border border-white/10 bg-brand-800/60 p-4 shadow-lg">
                  <h2 className="line-clamp-2 text-lg font-extrabold">{q.title}</h2>
                  <p className="mt-1 text-sm text-white/60">{q.questions.length} câu hỏi</p>
                  <p className="mt-0.5 text-xs text-white/50">
                    Đã xóa: {q.deletedAt ? new Date(q.deletedAt).toLocaleString("vi-VN") : "—"}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-sm font-bold">
                    <button
                      type="button"
                      onClick={() => handleRestore(q.id)}
                      className="rounded-lg bg-ans-green px-3 py-2 hover:brightness-110"
                    >
                      ♻️ Khôi phục
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePermanentDelete(q.id, q.title)}
                      className="rounded-lg bg-ans-red px-3 py-2 hover:brightness-110"
                    >
                      🗑 Xóa vĩnh viễn
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
