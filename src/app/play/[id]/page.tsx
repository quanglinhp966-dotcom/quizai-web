"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PlayClient } from "@/components/play/PlayClient";
import { useQuiz } from "@/hooks/useQuizzes";
import { isMixedId, loadTempMixedQuiz } from "@/lib/mixQuiz";
import type { Quiz } from "@/types/quiz";

export default function PlayPage() {
  const { id } = useParams<{ id: string }>();
  const isTempMixed = isMixedId(id);

  // Không truy vấn Supabase nếu là đề trộn tạm (mixed-...)
  const remote = useQuiz(isTempMixed ? undefined : id);

  const [tempQuiz, setTempQuiz] = useState<Quiz | null>(null);
  const [tempChecked, setTempChecked] = useState(false);

  useEffect(() => {
    if (!isTempMixed || !id) return;
    setTempQuiz(loadTempMixedQuiz(id));
    setTempChecked(true);
  }, [id, isTempMixed]);

  const loading = isTempMixed ? !tempChecked : remote.loading;
  const error = isTempMixed ? null : remote.error;
  const quiz = isTempMixed ? tempQuiz : remote.quiz;

  if (loading) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-6 text-white/80" role="status">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        <span className="font-bold">Đang tải đề thi...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-2xl border border-red-400/30 bg-ans-red/20 p-8 text-center text-red-100">
        <p className="text-lg font-bold">⚠️ {error}</p>
        <div className="mt-4 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => void remote.reload()}
            className="rounded-xl bg-white/15 px-4 py-2 font-bold hover:bg-white/25"
          >
            🔄 Thử lại
          </button>
          <Link href="/" className="rounded-xl bg-white px-4 py-2 font-bold text-brand-700">
            Về thư viện đề
          </Link>
        </div>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="rounded-2xl bg-white/5 p-8 text-center">
        <p className="text-lg font-bold">
          {isTempMixed
            ? "Đề trộn tạm thời không còn tồn tại trong phiên trình duyệt này."
            : "Không tìm thấy đề thi này."}
        </p>
        <Link href="/" className="mt-3 inline-block rounded-xl bg-white px-4 py-2 font-bold text-brand-700">
          Về thư viện đề
        </Link>
      </div>
    );
  }

  return <PlayClient quiz={quiz} />;
}
