import type { ImportMode } from "@/types/quiz";

export const ALLOWED_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
] as const;

export type AllowedModel = (typeof ALLOWED_MODELS)[number];

export const MODEL_OPTIONS: { id: AllowedModel; label: string }[] = [
  { id: "gemini-3.5-flash-lite", label: "Nhanh (3.5 Flash-Lite)" },
  { id: "gemini-3.6-flash", label: "Chính xác (3.6 Flash)" },
  { id: "gemini-3.1-flash-lite", label: "Dự phòng nhẹ (3.1 Flash-Lite)" },
];

export const DEFAULT_MODELS_BY_MODE: Record<ImportMode, readonly AllowedModel[]> = {
  extract: ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.1-flash-lite"],
  generate: ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
};

export function isAllowedModel(value: unknown): value is AllowedModel {
  return typeof value === "string" && (ALLOWED_MODELS as readonly string[]).includes(value);
}

export function defaultModelForMode(mode: ImportMode): AllowedModel {
  return DEFAULT_MODELS_BY_MODE[mode][0];
}
