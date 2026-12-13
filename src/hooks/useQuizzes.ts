"use client";

import { useSyncExternalStore } from "react";
import { getServerSnapshot, getSnapshot, subscribe } from "@/lib/storage";

const noopSubscribe = () => () => {};

/** true sau khi đã hydrate ở client (tránh nhấp nháy "không có đề") */
export function useHydrated() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export function useQuizzes() {
  const quizzes = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const ready = useHydrated();
  return { quizzes, ready };
}
