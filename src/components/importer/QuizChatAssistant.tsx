"use client";

import { useEffect, useRef, useState } from "react";
import { nanoid } from "nanoid";
import { applyChatOperations, type ChatApplyStats, type ChatOperation } from "@/lib/chatEdit";
import { MODEL_OPTIONS, type AllowedModel } from "@/lib/models";
import type { Question } from "@/types/quiz";

const QUICK_PROMPTS = [
  "Viết giải thích chi tiết hơn",
  "Tăng độ khó các câu dễ",
  "Thêm 5 câu mới cùng chủ đề",
  "Rà soát lỗi chính tả & đáp án",
];

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  usedModel?: string;
  summary?: string;
  prevSnapshot?: Question[];
  undone?: boolean;
};

function formatStats(stats: ChatApplyStats, nextCount: number): string {
  if (stats.replaced) return `Đã thay thế toàn bộ đề (${nextCount} câu)`;
  const parts: string[] = [];
  if (stats.updated > 0) parts.push(`sửa ${stats.updated} câu`);
  if (stats.added > 0) parts.push(`thêm ${stats.added} câu`);
  if (stats.deleted > 0) parts.push(`xóa ${stats.deleted} câu`);
  return parts.length > 0 ? `Đã ${parts.join(", ")}` : "";
}

export function QuizChatAssistant({
  title,
  description,
  questions,
  initialModel = "gemini-3.6-flash",
  onApplyQuestions,
}: {
  title: string;
  description?: string;
  questions: Question[];
  initialModel?: AllowedModel;
  onApplyQuestions: (next: Question[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [model, setModel] = useState<AllowedModel>(initialModel);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError("");
    const userMsg: ChatMessage = { id: nanoid(8), role: "user", content: trimmed };
    const history = messages.slice(-4).map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    const snapshot = questions.map((q) => ({ ...q, options: [...q.options] as Question["options"] }));

    try {
      const res = await fetch("/api/chat-edit-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          title,
          description,
          questions,
          history,
          model,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Không thể gọi Trợ lý AI.");

      const ops = (Array.isArray(data.operations) ? data.operations : []) as ChatOperation[];
      let summary = "";
      let changed = false;

      if (ops.length > 0) {
        const applied = applyChatOperations(snapshot, ops);
        summary = formatStats(applied.stats, applied.questions.length);
        changed = Boolean(summary);
        if (changed) {
          onApplyQuestions(applied.questions);
        }
      }

      const botMsg: ChatMessage = {
        id: nanoid(8),
        role: "assistant",
        content: typeof data.reply === "string" && data.reply.trim() ? data.reply.trim() : "Đã hoàn thành.",
        usedModel: typeof data.usedModel === "string" ? data.usedModel : undefined,
        summary: summary || undefined,
        prevSnapshot: changed ? snapshot : undefined,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Đã xảy ra lỗi khi gọi Trợ lý AI.");
    } finally {
      setLoading(false);
    }
  }

  function handleUndo(msgId: string) {
    const target = messages.find((m) => m.id === msgId);
    if (!target?.prevSnapshot || target.undone) return;
    onApplyQuestions(target.prevSnapshot);
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, undone: true } : m)));
  }

  return (
    <>
      {open && (
        <section
          aria-label="Trợ lý AI chỉnh sửa đề"
          className="fixed bottom-20 right-4 z-40 flex h-[min(72vh,520px)] w-[min(92vw,390px)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-brand-800 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-brand-900/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-lg" aria-hidden>
                ✨
              </span>
              <span className="text-sm font-extrabold">Trợ lý AI</span>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Chọn model AI"
                value={model}
                disabled={loading}
                onChange={(e) => setModel(e.target.value as AllowedModel)}
                className="max-w-[165px] rounded-lg border border-white/15 bg-brand-900 px-2 py-1 text-xs font-bold focus:outline-none"
              >
                {MODEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Thu gọn Trợ lý AI"
                className="rounded-lg bg-white/10 px-2 py-1 text-xs font-bold hover:bg-white/20"
              >
                ✕
              </button>
            </div>
          </div>

          <div ref={listRef} className="flex-1 space-y-2.5 overflow-y-auto p-3 text-sm">
            {messages.length === 0 && (
              <div className="space-y-2">
                <p className="text-xs text-white/70">
                  Ra lệnh để AI sửa câu hỏi, bổ sung giải thích hoặc thêm câu mới trực tiếp vào bản nháp (chỉ lưu lên
                  Supabase khi bạn bấm Lưu).
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={loading}
                      onClick={() => void send(q)}
                      className="rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-left text-xs font-bold hover:bg-white/15 disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl px-3 py-2 ${
                  m.role === "user"
                    ? "ml-8 bg-ans-blue/80 text-white"
                    : "mr-4 border border-white/10 bg-white/10"
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.content}</p>
                {m.role === "assistant" && (m.summary || m.usedModel) && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-1.5 text-[11px]">
                    <span className="text-white/70">
                      {m.summary ? `✅ ${m.summary}` : ""}
                      {m.summary && m.usedModel ? " • " : ""}
                      {m.usedModel ? `🤖 ${m.usedModel}` : ""}
                    </span>
                    {m.prevSnapshot && (
                      <button
                        type="button"
                        disabled={m.undone}
                        onClick={() => handleUndo(m.id)}
                        className={`rounded-lg px-2 py-0.5 font-extrabold transition ${
                          m.undone
                            ? "bg-white/5 text-white/40"
                            : "bg-ans-yellow/90 text-brand-900 hover:brightness-110"
                        }`}
                      >
                        {m.undone ? "Đã hoàn tác" : "↩ Hoàn tác (Undo)"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="mr-4 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/70">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                AI đang xử lý yêu cầu…
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="mx-3 mb-2 rounded-lg bg-ans-red/25 px-2.5 py-1.5 text-xs text-red-100">
              ⚠️ {error}
            </p>
          )}

          {messages.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto border-t border-white/10 px-3 py-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void send(q)}
                  className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold hover:bg-white/20 disabled:opacity-40"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
            className="flex items-center gap-2 border-t border-white/10 bg-brand-900/60 p-2.5"
          >
            <input
              type="text"
              value={input}
              disabled={loading}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Nhập yêu cầu chỉnh sửa đề…"
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-brand-900/80 px-3 py-2 text-sm placeholder:text-white/40 focus:border-white/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="rounded-xl bg-ans-green px-3.5 py-2 text-sm font-extrabold hover:brightness-110 disabled:opacity-40"
            >
              Gửi
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="fixed bottom-5 right-4 z-40 flex items-center gap-2 rounded-full bg-ans-green px-4 py-3 text-sm font-extrabold shadow-xl ring-2 ring-white/20 transition hover:brightness-110"
      >
        <span aria-hidden>✨</span>
        <span>{open ? "Ẩn Trợ lý AI" : "Trợ lý AI"}</span>
      </button>
    </>
  );
}
