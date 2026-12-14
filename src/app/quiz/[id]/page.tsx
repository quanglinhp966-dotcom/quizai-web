"use client";

import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { QuizEditor } from "@/components/importer/QuizEditor";
import { ThemeButton } from "@/components/ThemeProvider";
import { useQuiz } from "@/hooks/useQuizzes";
import { updateQuiz } from "@/lib/storage";

export default function EditQuizPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { quiz, loading, error, reload } = useQuiz(id);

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
            onClick={() => void reload()}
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
        <p className="text-lg font-bold">Không tìm thấy đề thi này.</p>
        <Link href="/" className="mt-3 inline-block rounded-xl bg-white px-4 py-2 font-bold text-brand-700">
          Về thư viện đề
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Sửa đề thi</h1>
        <ThemeButton />
      </div>
      <QuizEditor
        initialTitle={quiz.title}
        initialQuestions={quiz.questions}
        description={quiz.description}
        saveLabel="Lưu thay đổi"
        onCancel={() => router.push("/")}
        onSave={async (title, questions) => {
          await updateQuiz(quiz.id, { title, description: quiz.description, questions });
          router.push("/");
        }}
      />
    </div>
  );
}
