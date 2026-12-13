"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getQuiz, listQuizzes } from "@/lib/storage";
import type { Quiz } from "@/types/quiz";

const noopSubscribe = () => () => {};

/** true sau khi đã hydrate ở client */
export function useHydrated() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export function useQuizzes() {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listQuizzes();
      setQuizzes(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể tải ngân hàng đề từ Supabase.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    listQuizzes()
      .then((data) => {
        if (!cancelled) setQuizzes(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Không thể tải ngân hàng đề từ Supabase.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { quizzes, setQuizzes, loading, ready: !loading, error, reload };
}

export function useQuiz(id: string | undefined) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!id) {
      setQuiz(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getQuiz(id);
      setQuiz(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể tải đề thi từ Supabase.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) {
      setQuiz(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getQuiz(id)
      .then((data) => {
        if (!cancelled) setQuiz(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Không thể tải đề thi từ Supabase.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  return { quiz, loading, ready: !loading, error, reload };
}
