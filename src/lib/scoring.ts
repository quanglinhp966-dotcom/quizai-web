export const BASE_POINTS = 1000;
/** Điểm cố định mỗi câu đúng khi tắt đếm giờ */
export const UNTIMED_POINTS = 800;
export const EXTRA_TIME_SECONDS = 10;
/** Mỗi câu đúng liên tiếp (từ câu thứ 2) cộng 5% điểm, tối đa +50% */
export const STREAK_STEP = 0.05;
export const STREAK_MAX_BONUS = 0.5;
/** Đạt chuỗi này sẽ được thưởng thêm 1 lượt dùng power-up */
export const STREAK_BONUS_AT = 3;

export function streakMultiplier(streak: number): number {
  return 1 + Math.min(STREAK_MAX_BONUS, STREAK_STEP * Math.max(0, streak - 1));
}

/** Điểm theo tốc độ: 50%–100% của 1000 tùy thời gian còn lại */
export function speedPoints(remainingMs: number, limitMs: number): number {
  if (limitMs <= 0) return UNTIMED_POINTS;
  const ratio = Math.min(1, Math.max(0, remainingMs / limitMs));
  return Math.round(BASE_POINTS * (0.5 + 0.5 * ratio));
}

export function computePoints(opts: {
  remainingMs: number;
  limitMs: number;
  /** Chuỗi đúng liên tiếp SAU khi tính câu hiện tại */
  streak: number;
  doubled: boolean;
}): { points: number; base: number; multiplier: number } {
  const base = speedPoints(opts.remainingMs, opts.limitMs);
  const multiplier = streakMultiplier(opts.streak);
  const points = Math.round(base * multiplier * (opts.doubled ? 2 : 1));
  return { points, base, multiplier };
}
