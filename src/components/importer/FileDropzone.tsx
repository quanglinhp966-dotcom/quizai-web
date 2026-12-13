"use client";

import { useRef, useState } from "react";

const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4MB (tránh giới hạn 4.5MB của Vercel)

export type LoadedFile = { name: string; charCount: number; markCount?: number };

export function FileDropzone({
  onText,
  disabled,
}: {
  onText: (text: string, file: LoadedFile) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleFile(file: File) {
    setError("");
    if (file.size === 0) {
      setError("Tệp rỗng, không có nội dung để đọc.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("Tệp quá lớn (tối đa 4MB). Vui lòng chọn tệp nhỏ hơn hoặc dán văn bản trực tiếp.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/extract-text", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Không đọc được file.");
      onText(data.text, { name: data.fileName ?? file.name, charCount: data.charCount, markCount: data.markCount });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đọc được file.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label="Tải file lên"
        onClick={() => !disabled && !busy && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f && !disabled && !busy) void handleFile(f);
        }}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition ${
          dragging ? "border-white bg-white/15" : "border-white/30 bg-white/5 hover:bg-white/10"
        } ${disabled ? "pointer-events-none opacity-50" : ""}`}
      >
        <div className="text-3xl">📄</div>
        <p className="mt-1 font-bold">{busy ? "Đang đọc file…" : "Kéo thả hoặc bấm để chọn file"}</p>
        <p className="text-sm text-white/60">Hỗ trợ .txt, .pdf, .docx (tối đa 4MB)</p>
        <input
          ref={inputRef}
          type="file"
          accept=".txt,.pdf,.docx"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 rounded-lg bg-ans-red/20 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}
    </div>
  );
}
