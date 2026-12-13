"use client";

import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { QuizEditor } from "@/components/importer/QuizEditor";
import { useQuizzes } from "@/hooks/useQuizzes";
import { updateQuiz } from "@/lib/storage";

export default function EditQuizPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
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

  return (
    <div>
      <h1 className="mb-4 text-2xl font-extrabold">Sửa đề thi</h1>
      <QuizEditor
        initialTitle={quiz.title}
        initialQuestions={quiz.questions}
        saveLabel="Lưu thay đổi"
        onCancel={() => router.push("/")}
        onSave={(title, questions) => {
          updateQuiz(quiz.id, { title, description: quiz.description, questions });
          router.push("/");
        }}
      />
    </div>
  );
}
