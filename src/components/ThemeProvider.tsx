"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  DEFAULT_THEME_COLORS,
  DEFAULT_THEME_CONFIG,
  THEME_PRESETS,
  applyThemeToDocument,
  contextFromPathname,
  contrastTextFor,
  getThemeServerSnapshot,
  getThemeSnapshot,
  saveThemeConfig,
  subscribeTheme,
  type ThemeColors,
  type ThemeConfig,
  type ThemeContextKey,
} from "@/lib/theme";

type ThemeContextValue = {
  config: ThemeConfig;
  activeContext: ThemeContextKey;
  activeColors: ThemeColors;
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  updateColors: (target: ThemeContextKey, patch: Partial<ThemeColors>) => void;
  applyPreset: (target: ThemeContextKey, colors: ThemeColors) => void;
  setSyncAll: (syncAll: boolean, sourceContext: ThemeContextKey) => void;
  resetContext: (target: ThemeContextKey) => void;
};

const ThemeCtx = createContext<ThemeContextValue | null>(null);

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const config = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getThemeServerSnapshot);
  const [isOpen, setIsOpen] = useState(false);

  const activeContext = contextFromPathname(pathname);
  const activeColors = config.syncAll ? config.play : config[activeContext];

  useEffect(() => {
    applyThemeToDocument(activeColors);
  }, [activeColors]);

  const updateColors = (target: ThemeContextKey, patch: Partial<ThemeColors>) => {
    const current = config.syncAll ? config.play : config[target];
    const nextColors: ThemeColors = { ...current, ...patch };
    if (patch.bg && !patch.text) {
      nextColors.text = contrastTextFor(patch.bg);
    }
    if (config.syncAll) {
      saveThemeConfig({ ...config, play: nextColors, studio: nextColors });
    } else {
      saveThemeConfig({ ...config, [target]: nextColors });
    }
  };

  const applyPreset = (target: ThemeContextKey, colors: ThemeColors) => {
    const copy = { ...colors };
    if (config.syncAll) {
      saveThemeConfig({ ...config, play: copy, studio: copy });
    } else {
      saveThemeConfig({ ...config, [target]: copy });
    }
  };

  const setSyncAll = (syncAll: boolean, sourceContext: ThemeContextKey) => {
    if (syncAll) {
      const source = { ...config[sourceContext] };
      saveThemeConfig({ syncAll: true, play: source, studio: source });
    } else {
      saveThemeConfig({ ...config, syncAll: false });
    }
  };

  const resetContext = (target: ThemeContextKey) => {
    if (config.syncAll) {
      saveThemeConfig(DEFAULT_THEME_CONFIG);
    } else {
      saveThemeConfig({ ...config, [target]: { ...DEFAULT_THEME_COLORS } });
    }
  };

  return (
    <ThemeCtx.Provider
      value={{
        config,
        activeContext,
        activeColors,
        isOpen,
        setIsOpen,
        updateColors,
        applyPreset,
        setSyncAll,
        resetContext,
      }}
    >
      {children}
      {isOpen && <ThemeDrawer onClose={() => setIsOpen(false)} />}
    </ThemeCtx.Provider>
  );
}

export function ThemeButton({ compact = false }: { compact?: boolean }) {
  const { setIsOpen } = useTheme();
  return (
    <button
      type="button"
      onClick={() => setIsOpen(true)}
      title="Tùy chỉnh màu giao diện"
      aria-label="Tùy chỉnh màu giao diện"
      className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-sm font-bold transition hover:bg-white/20"
    >
      <span aria-hidden>🎨</span>
      {!compact && <span>Giao diện</span>}
    </button>
  );
}

function ColorPickerRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2 hover:bg-white/10">
      <span className="text-sm font-bold">{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-mono text-xs uppercase opacity-70">{value}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-9 cursor-pointer rounded border border-white/20 bg-transparent p-0"
        />
      </span>
    </label>
  );
}

function ThemeDrawer({ onClose }: { onClose: () => void }) {
  const { config, activeContext, updateColors, applyPreset, setSyncAll, resetContext } = useTheme();
  const [editingTab, setEditingTab] = useState<ThemeContextKey>(activeContext);

  const target: ThemeContextKey = config.syncAll ? "play" : editingTab;
  const colors = config.syncAll ? config.play : config[editingTab];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs" onClick={onClose}>
      <aside
        role="dialog"
        aria-label="Tùy chỉnh màu giao diện"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-sm flex-col gap-4 overflow-y-auto border-l border-white/15 bg-brand-800 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">🎨 Giao diện cá nhân</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng giao diện"
            className="rounded-lg bg-white/10 px-2.5 py-1 text-sm font-bold hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        <p className="text-xs opacity-70">
          Cấu hình chỉ lưu cục bộ trên trình duyệt này, không ảnh hưởng người dùng khác.
        </p>

        <button
          type="button"
          role="switch"
          aria-checked={config.syncAll}
          onClick={() => setSyncAll(!config.syncAll, editingTab)}
          className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2.5 text-left hover:bg-white/10"
        >
          <span className="text-sm font-bold">Áp dụng chung cho toàn web</span>
          <span
            className={`relative h-6 w-11 shrink-0 rounded-full transition ${
              config.syncAll ? "bg-ans-green" : "bg-white/20"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${
                config.syncAll ? "left-5" : "left-0.5"
              }`}
            />
          </span>
        </button>

        {!config.syncAll && (
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/5 p-1" role="tablist">
            {(
              [
                ["play", "🎮 Làm bài thi"],
                ["studio", "📝 Tạo / Sửa đề"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={editingTab === k}
                onClick={() => setEditingTab(k)}
                className={`rounded-lg px-2.5 py-2 text-xs font-extrabold transition ${
                  editingTab === k ? "bg-white text-brand-900" : "hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide opacity-60">Bảng màu dựng sẵn</h3>
          <div className="grid grid-cols-2 gap-2">
            {THEME_PRESETS.map((p) => {
              const selected =
                p.colors.bg.toLowerCase() === colors.bg.toLowerCase() &&
                p.colors.surface.toLowerCase() === colors.surface.toLowerCase() &&
                p.colors.accent.toLowerCase() === colors.accent.toLowerCase();
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(target, p.colors)}
                  className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-extrabold transition ${
                    selected ? "border-white bg-white/15 ring-2 ring-white/40" : "border-white/10 bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <span className="flex shrink-0 -space-x-1">
                    <span className="h-4 w-4 rounded-full border border-white/30" style={{ backgroundColor: p.colors.bg }} />
                    <span
                      className="h-4 w-4 rounded-full border border-white/30"
                      style={{ backgroundColor: p.colors.surface }}
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-white/30"
                      style={{ backgroundColor: p.colors.accent }}
                    />
                  </span>
                  <span className="truncate">{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide opacity-60">Tùy chỉnh màu</h3>
          <ColorPickerRow label="Màu nền chính" value={colors.bg} onChange={(bg) => updateColors(target, { bg })} />
          <ColorPickerRow
            label="Màu khung thẻ"
            value={colors.surface}
            onChange={(surface) => updateColors(target, { surface })}
          />
          <ColorPickerRow
            label="Màu nút nhấn"
            value={colors.accent}
            onChange={(accent) => updateColors(target, { accent })}
          />
          <ColorPickerRow
            label="Màu chữ"
            value={colors.text}
            onChange={(text) => updateColors(target, { text })}
          />
        </div>

        <div className="mt-auto pt-2">
          <button
            type="button"
            onClick={() => resetContext(target)}
            className="w-full rounded-xl bg-white/10 px-4 py-2.5 text-sm font-extrabold hover:bg-white/20"
          >
            ↺ Khôi phục mặc định
          </button>
        </div>
      </aside>
    </div>
  );
}
