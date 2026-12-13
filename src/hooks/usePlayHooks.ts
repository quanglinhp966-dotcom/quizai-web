"use client";

import { useSyncExternalStore } from "react";
import {
  getAttemptsServerSnapshot,
  getAttemptsSnapshot,
  subscribeAttempts,
} from "@/lib/attempts";
import { isMuted, setMuted, sfx, subscribeMuted } from "@/lib/sound";

export function useAttempts() {
  return useSyncExternalStore(subscribeAttempts, getAttemptsSnapshot, getAttemptsServerSnapshot);
}

/** `toggle` phải được gọi trực tiếp trong onClick: mở khóa AudioContext và bíp khi bật tiếng */
export function useMuted(): [boolean, () => void] {
  const muted = useSyncExternalStore(subscribeMuted, isMuted, () => false);
  const toggle = () => {
    sfx.unlock(); // đồng bộ trong sự kiện click
    setMuted(!muted);
    if (muted) sfx.beep(); // vừa bật tiếng lại => phát bíp xác nhận
  };
  return [muted, toggle];
}
