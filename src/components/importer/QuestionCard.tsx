"use client";

import { nanoid } from "nanoid";
import { OPTION_LABELS, DEFAULT_TIME_LIMIT, type Question } from "@/types/quiz";

const OPTION_COLORS = ["bg-ans-red", "bg-ans-blue", "bg-ans-yellow", "bg-ans-green"];

export function newQuestion(): Question {
  return {
    id: nanoid(10),
    text: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    explanation: "",
    timeLimit: DEFAULT_TIME_LIMIT,
  };
}

const inputCls =
  "w-full rounded-lg border border-white/15 bg-brand-900/70 px-3 py-2 text-white placeholder:text-white/40 focus:border-white/60 focus:outline-none";

export function QuestionCard({
  index,
  total,
  question,
  onChange,
  onDelete,
  onDuplicate,
  onMove,
}: {
  index: number;
  total: number;
  question: Question;
  onChange: (q: Question) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const setOption = (i: number, value: string) => {
    const options = [...question.options] as Question["options"];
    options[i] = value;
    onChange({ ...question, options });
  };

  const btn = "rounded-lg bg-white/10 px-2.5 py-1.5 text-sm font-bold hover:bg-white/20 disabled:opacity-30";

  return (
    <section className="rounded-2xl border border-white/10 bg-brand-800/80 p-4 shadow-lg">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-extrabold">Câu {index + 1}</h3>
        <div className="flex gap-1.5">
          <button type="button" className={btn} disabled={index === 0} onClick={() => onMove(-1)} aria-label="Chuyển lên">
            ↑
          </button>
          <button type="button" className={btn} disabled={index === total - 1} onClick={() => onMove(1)} aria-label="Chuyển xuống">
            ↓
          </button>
          <button type="button" className={btn} onClick={onDuplicate}>
            Nhân bản
          </button>
          <button type="button" className={`${btn} text-red-300`} onClick={onDelete}>
            Xóa
          </button>
        </div>
      </div>

      {question.confidence === "low" && (
        <p className="mb-3 rounded-lg bg-ans-yellow/20 px-3 py-2 text-sm text-yellow-200">
          ⚠️ AI không chắc chắn về đáp án đúng của câu này
          {question.confidenceNote ? ` — Lý do: ${question.confidenceNote}` : ""}. Hãy kiểm tra và chọn lại đáp án đúng.
        </p>
      )}

      <textarea
        className={`${inputCls} min-h-[72px]`}
        placeholder="Nội dung câu hỏi"
        value={question.text}
        onChange={(e) => onChange({ ...question, text: e.target.value })}
      />

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {question.options.map((opt, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg font-extrabold ${OPTION_COLORS[i]}`}>
              {OPTION_LABELS[i]}
            </span>
            <input
              className={inputCls}
              placeholder={`Đáp án ${OPTION_LABELS[i]}`}
              value={opt}
              onChange={(e) => setOption(i, e.target.value)}
            />
            <label className="flex shrink-0 cursor-pointer items-center gap-1 text-xs font-bold" title="Đáp án đúng">
              <input
                type="radio"
                name={`correct-${question.id}`}
                checked={question.correctIndex === i}
                onChange={() =>
                  onChange({ ...question, correctIndex: i as Question["correctIndex"], confidence: "high", confidenceNote: undefined })
                }
                className="h-4 w-4 accent-green-500"
              />
              Đúng
            </label>
          </div>
        ))}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_140px]">
        <input
          className={inputCls}
          placeholder="Lời giải thích (tùy chọn)"
          value={question.explanation}
          onChange={(e) => onChange({ ...question, explanation: e.target.value })}
        />
        <label className="flex items-center gap-2 text-sm font-bold">
          <span className="shrink-0">Thời gian</span>
          <select
            className={inputCls}
            value={question.timeLimit}
            onChange={(e) => onChange({ ...question, timeLimit: Number(e.target.value) })}
          >
            {[10, 15, 20, 30, 45, 60, 90, 120].map((t) => (
              <option key={t} value={t}>
                {t}s
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}
