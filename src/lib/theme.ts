export type ThemeContextKey = "play" | "studio";

export type ThemeColors = {
  bg: string;
  surface: string;
  accent: string;
  text: string;
};

export type ThemePreset = {
  id: string;
  name: string;
  colors: ThemeColors;
};

export type ThemeConfig = {
  syncAll: boolean;
  play: ThemeColors;
  studio: ThemeColors;
};

export const THEME_STORAGE_KEY = "quizai_custom_theme_v1";

export const DEFAULT_THEME_COLORS: ThemeColors = {
  bg: "#1e0a26",
  surface: "#2d1236",
  accent: "#26890c",
  text: "#ffffff",
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "quizizz",
    name: "Tím Quizizz",
    colors: { ...DEFAULT_THEME_COLORS },
  },
  {
    id: "midnight",
    name: "Đêm Xanh",
    colors: { bg: "#0b1120", surface: "#172554", accent: "#2563eb", text: "#f8fafc" },
  },
  {
    id: "light",
    name: "Sáng Giấy",
    colors: { bg: "#f4f1ea", surface: "#ffffff", accent: "#0d9488", text: "#1e293b" },
  },
  {
    id: "emerald",
    name: "Rừng Xanh",
    colors: { bg: "#052e16", surface: "#064e3b", accent: "#10b981", text: "#ecfdf5" },
  },
  {
    id: "sunset",
    name: "Cam Ấm",
    colors: { bg: "#2b1018", surface: "#4a1925", accent: "#ea580c", text: "#fff7ed" },
  },
];

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  syncAll: false,
  play: { ...DEFAULT_THEME_COLORS },
  studio: { ...DEFAULT_THEME_COLORS },
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeColors(raw: unknown, fallback: ThemeColors): ThemeColors {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    bg: typeof obj.bg === "string" && HEX_RE.test(obj.bg) ? obj.bg : fallback.bg,
    surface: typeof obj.surface === "string" && HEX_RE.test(obj.surface) ? obj.surface : fallback.surface,
    accent: typeof obj.accent === "string" && HEX_RE.test(obj.accent) ? obj.accent : fallback.accent,
    text: typeof obj.text === "string" && HEX_RE.test(obj.text) ? obj.text : fallback.text,
  };
}

export function isLightHex(hex: string): boolean {
  if (!HEX_RE.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  // Độ sáng cảm nhận (YIQ)
  return (r * 299 + g * 587 + b * 114) / 1000 >= 150;
}

export function contrastTextFor(bgHex: string): string {
  return isLightHex(bgHex) ? "#1e293b" : "#ffffff";
}

export function contextFromPathname(pathname: string | null): ThemeContextKey {
  return pathname?.startsWith("/play") ? "play" : "studio";
}

export function applyThemeToDocument(colors: ThemeColors) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--quiz-bg", colors.bg);
  root.style.setProperty("--quiz-surface", colors.surface);
  root.style.setProperty("--quiz-accent", colors.accent);
  root.style.setProperty("--quiz-text", colors.text);
  root.dataset.quizLight = isLightHex(colors.bg) ? "true" : "false";
}

const listeners = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cacheValue: ThemeConfig = DEFAULT_THEME_CONFIG;

export function subscribeTheme(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function getThemeSnapshot(): ThemeConfig {
  if (typeof window === "undefined") return DEFAULT_THEME_CONFIG;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return cacheValue;
  }
  if (raw === cacheRaw) return cacheValue;
  cacheRaw = raw;
  if (!raw) {
    cacheValue = DEFAULT_THEME_CONFIG;
    return cacheValue;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ThemeConfig>;
    cacheValue = {
      syncAll: Boolean(parsed.syncAll),
      play: sanitizeColors(parsed.play, DEFAULT_THEME_COLORS),
      studio: sanitizeColors(parsed.studio, DEFAULT_THEME_COLORS),
    };
  } catch {
    cacheValue = DEFAULT_THEME_CONFIG;
  }
  return cacheValue;
}

export function getThemeServerSnapshot(): ThemeConfig {
  return DEFAULT_THEME_CONFIG;
}

export function saveThemeConfig(next: ThemeConfig) {
  const serialized = JSON.stringify(next);
  cacheRaw = serialized;
  cacheValue = next;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, serialized);
  } catch {
    /* bỏ qua nếu localStorage bị chặn */
  }
  listeners.forEach((l) => l());
}
