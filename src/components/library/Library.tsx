"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuizzes } from "@/hooks/useQuizzes";
import { useAttempts } from "@/hooks/usePlayHooks";
import { bestAttempt } from "@/lib/attempts";
import { deleteQuiz, exportQuizzesJson, importQuizzesJson } from "@/lib/storage";

export function Library() {
  const { quizzes, ready } = useQuizzes();
  const attempts = useAttempts();
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const filtered = quizzes.filter((q) => q.title.toLowerCase().includes(query.trim().toLowerCase()));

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Thư viện đề</h1>
          <p className="text-white/70">Các đề trắc nghiệm của bạn được lưu ngay trên trình duyệt này.</p>
        </div>
        <div className="flex gap-2 text-sm font-bold">
          <button onClick={() => fileRef.current?.click()} className="rounded-xl bg-white/10 px-3 py-2 hover:bg-white/20">
            ⬆ Nhập JSON
          </button>
          <button
            onClick={handleExport}
            disabled={quizzes.length === 0}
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

      {quizzes.length > 0 && (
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
      ) : quizzes.length === 0 ? (
        <div className="rounded-3xl border border-white/10 bg-white/5 p-10 text-center">
          <div className="text-5xl">📚</div>
          <p className="mt-3 text-lg font-bold">Thư viện đang trống</p>
          <p className="text-white/70">Hãy tạo đề đầu tiên bằng cách dán văn bản hoặc tải file lên.</p>
          <Link href="/import" className="mt-4 inline-block rounded-xl bg-ans-green px-5 py-3 font-extrabold hover:brightness-110">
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
                  🏆 Điểm cao: {bestAttempt(attempts, q.id)!.score.toLocaleString("vi-VN")} ({bestAttempt(attempts, q.id)!.accuracy}%)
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
                {confirmId === q.id ? (
                  <>
                    <button
                      onClick={() => {
                        deleteQuiz(q.id);
                        setConfirmId(null);
                      }}
                      className="rounded-lg bg-ans-red px-3 py-2"
                    >
                      Xác nhận xóa
                    </button>
                    <button onClick={() => setConfirmId(null)} className="rounded-lg bg-white/10 px-3 py-2">
                      Hủy
                    </button>
                  </>
                ) : (
                  <button onClick={() => setConfirmId(q.id)} className="rounded-lg bg-white/10 px-3 py-2 text-red-300 hover:bg-white/20">
                    🗑 Xóa
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
