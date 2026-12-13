const MUTE_KEY = "quizapp:v1:muted";

type AudioCtor = typeof AudioContext;

/** Mức gain cố định (khoảng 0.25–0.35) cho mọi âm */
const GAIN = 0.3;
const GAIN_SOFT = 0.25;
/** Không bao giờ dùng 0 trong exponentialRampToValueAtTime */
const FLOOR = 0.001;
/** Thời gian chờ tối đa khi gọi ctx.resume() trước khi tự khởi tạo lại */
const RESUME_TIMEOUT_MS = 200;

// Chỉ MỘT AudioContext duy nhất tại một thời điểm cho toàn bộ ứng dụng
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let resuming: Promise<{ c: AudioContext; m: GainNode } | null> | null = null;
let listenersAttached = false;

const listeners = new Set<() => void>();

export function subscribeMuted(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function isMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(value: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* bỏ qua */
  }
  listeners.forEach((l) => l());
}

function getAudioCtor(): AudioCtor | undefined {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
}

function isBrokenState(state: string): boolean {
  return state === "closed" || state === "interrupted";
}

function createFreshContext(): AudioContext | null {
  const Ctor = getAudioCtor();
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.setValueAtTime(1, ctx.currentTime);
  master.connect(ctx.destination);
  return ctx;
}

function recreateContext(): AudioContext | null {
  const old = ctx;
  ctx = null;
  master = null;
  if (old && old.state !== "closed") {
    try {
      void old.close();
    } catch {
      /* bỏ qua */
    }
  }
  return createFreshContext();
}

/** Tạo (nếu chưa có) hoặc khởi tạo lại nếu context đã closed/interrupted. */
function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  attachGlobalListeners();
  if (!ctx || isBrokenState(ctx.state as string)) {
    return recreateContext();
  }
  return ctx;
}

/**
 * Đảm bảo AudioContext ở trạng thái "running" trước khi phát âm thanh.
 * Nếu resume() lỗi, quá 200ms chưa running, hoặc context ở trạng thái closed/interrupted
 * thì tự đóng context cũ và tạo lại AudioContext mới.
 */
async function ensureRunning(): Promise<{ c: AudioContext; m: GainNode } | null> {
  if (typeof window === "undefined") return null;
  const current = getContext();
  if (!current || !master) return null;
  if (current.state === "running") return { c: current, m: master };

  if (resuming) return resuming;

  resuming = (async () => {
    try {
      let c = getContext();
      if (!c) return null;

      if ((c.state as string) !== "running") {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            c.resume(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new Error("resume-timeout")), RESUME_TIMEOUT_MS);
            }),
          ]);
        } catch {
          /* xử lý khôi phục bên dưới */
        } finally {
          if (timer !== undefined) clearTimeout(timer);
        }
      }

      // Nếu vẫn chưa running (hoặc bị closed/interrupted/treo quá 200ms), tự tạo lại context mới
      if (!ctx || (ctx.state as string) !== "running") {
        c = recreateContext();
        if (c && (c.state as string) !== "running") {
          try {
            await Promise.race([
              c.resume(),
              new Promise<void>((resolve) => setTimeout(resolve, RESUME_TIMEOUT_MS)),
            ]);
          } catch {
            /* bỏ qua */
          }
        }
      }

      return ctx && master ? { c: ctx, m: master } : null;
    } finally {
      resuming = null;
    }
  })();

  return resuming;
}

/**
 * Gọi ĐỒNG BỘ bên trong sự kiện của người dùng (onClick / pointerdown / keydown)
 * để Chrome/Edge cho phép phát âm thanh; không dùng cờ chặn unlock 1 lần.
 */
function unlock() {
  const c = getContext();
  if (!c) return;
  if (c.state !== "running") {
    void c.resume().catch(() => {
      recreateContext();
    });
  }
  try {
    const buf = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(c.destination);
    src.start(0);
  } catch {
    /* bỏ qua */
  }
}

function attachGlobalListeners() {
  if (listenersAttached || typeof window === "undefined" || typeof document === "undefined") return;
  listenersAttached = true;

  const recoverIfNeeded = () => {
    if (!ctx) return;
    if ((ctx.state as string) !== "running") {
      void ensureRunning();
    }
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") recoverIfNeeded();
  });
  window.addEventListener("focus", recoverIfNeeded);
  window.addEventListener("pointerdown", unlock, { capture: true, passive: true });
  window.addEventListener("keydown", unlock, { capture: true, passive: true });
}

if (typeof window !== "undefined") {
  attachGlobalListeners();
}

async function tone(
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType = "sine",
  vol = GAIN,
  endFreq?: number,
) {
  if (isMuted()) return;
  const ready = await ensureRunning();
  if (!ready) return;
  const { c, m } = ready;

  const t0 = c.currentTime + 0.02 + start;
  const t1 = t0 + dur;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 1), t1);
  gain.gain.setValueAtTime(FLOOR, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, dur / 3));
  gain.gain.exponentialRampToValueAtTime(FLOOR, t1);
  osc.connect(gain);
  gain.connect(m);
  osc.start(t0);
  osc.stop(t1 + 0.05);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
}

function arpeggio(freqs: number[], step: number, dur: number, type: OscillatorType = "triangle", vol = GAIN) {
  freqs.forEach((f, i) => void tone(f, i * step, dur, type, vol));
}

export const sfx = {
  /** Gọi trong onClick/keydown để mở khóa âm thanh của trình duyệt */
  unlock,
  /** Tiếng bíp ngắn để người dùng kiểm tra âm thanh ngay */
  beep() {
    void tone(880, 0, 0.18, "sine", GAIN);
    void tone(1320, 0.16, 0.22, "sine", GAIN);
  },
  click() {
    void tone(620, 0, 0.08, "sine", GAIN_SOFT);
  },
  correct() {
    arpeggio([523, 659, 784], 0.1, 0.2);
  },
  wrong() {
    void tone(220, 0, 0.4, "sawtooth", GAIN_SOFT, 110);
  },
  timeUp() {
    void tone(330, 0, 0.2, "square", GAIN_SOFT);
    void tone(220, 0.2, 0.35, "square", GAIN_SOFT);
  },
  tick() {
    void tone(900, 0, 0.05, "square", GAIN_SOFT);
  },
  countdown(n: number) {
    if (n > 0) void tone(440, 0, 0.2, "sine", GAIN);
    else arpeggio([660, 880], 0.09, 0.3, "triangle", GAIN);
  },
  streak(level: number) {
    const base = [659, 784, 988, 1319];
    arpeggio(base.slice(0, Math.min(base.length, 2 + Math.floor(level / 3))), 0.08, 0.16, "triangle", GAIN);
  },
  bonus() {
    arpeggio([784, 988, 1175, 1568], 0.09, 0.22, "sine", GAIN);
  },
  powerup() {
    void tone(400, 0, 0.3, "sine", GAIN, 1200);
  },
  finish(good: boolean) {
    if (good) {
      arpeggio([523, 659, 784, 1047], 0.16, 0.25, "triangle", GAIN);
      void tone(1047, 0.65, 0.7, "triangle", GAIN);
    } else {
      arpeggio([392, 349, 330, 262], 0.2, 0.3, "triangle", GAIN_SOFT);
    }
  },
};
