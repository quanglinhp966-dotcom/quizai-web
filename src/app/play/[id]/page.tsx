"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { PlayClient } from "@/components/play/PlayClient";
import { useQuizzes } from "@/hooks/useQuizzes";

export default function PlayPage() {
  const { id } = useParams<{ id: string }>();
  const { quizzes, ready } = useQuizzes();

  if (!ready) return <p className="text-white/70">Đang tải…</p>;

  const quiz = quizzes.find((q) => q.id === id);
  if (!quiz) {
    return (
      <div className="rounded-2xl bg-white/5 p-8 text-center">
        <p className="text-lg font-bold">Không tìm thấy đề thi này.</p>
        <Link href="/" className="mt-3 inline-block rounded-xl bg-white px-4 py-2 font-bold text-brand-700">
          Về thư viện đề
        </Link>
      </div>
    );
  }
  return <PlayClient quiz={quiz} />;
}
