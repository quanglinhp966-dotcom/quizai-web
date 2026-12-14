import { nanoid } from "nanoid";
import { DEFAULT_TIME_LIMIT, type Question } from "@/types/quiz";

export type ChatHistoryItem = {
  role: "user" | "assistant";
  content: string;
};

export type ChatQuestionPayload = {
  text: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation?: string;
  timeLimit?: number;
};

export type ChatQuestionPatch = {
  text?: string;
  options?: [string, string, string, string];
  correctIndex?: 0 | 1 | 2 | 3;
  explanation?: string;
  timeLimit?: number;
};

export type ChatOperation =
  | {
      type: "update";
      index?: number;
      id?: string;
      patch: ChatQuestionPatch;
    }
  | {
      type: "add";
      questions: ChatQuestionPayload[];
    }
  | {
      type: "delete";
      index?: number;
      id?: string;
      indices?: number[];
      ids?: string[];
    }
  | {
      type: "replace_all";
      questions: ChatQuestionPayload[];
    };

export type ChatApplyStats = {
  added: number;
  updated: number;
  deleted: number;
  replaced: boolean;
};

const LABEL_PREFIX = /^\s*(?:\(?[A-Da-d]\s*[.):\-]|\(?[1-4]\s*[.):])\s+/;

function toQuestion(q: ChatQuestionPayload): Question {
  const options = q.options.map((o) => o.replace(LABEL_PREFIX, "").trim()) as Question["options"];
  const timeLimit =
    typeof q.timeLimit === "number" && Number.isFinite(q.timeLimit)
      ? Math.min(300, Math.max(5, Math.round(q.timeLimit)))
      : DEFAULT_TIME_LIMIT;
  return {
    id: nanoid(10),
    text: q.text.trim(),
    options,
    correctIndex: q.correctIndex,
    explanation: (q.explanation ?? "").trim(),
    timeLimit,
    confidence: "high",
  };
}

export function applyChatOperations(
  current: Question[],
  operations: ChatOperation[],
): { questions: Question[]; stats: ChatApplyStats } {
  let list = current.map((q) => ({ ...q, options: [...q.options] as Question["options"] }));
  const stats: ChatApplyStats = { added: 0, updated: 0, deleted: 0, replaced: false };

  for (const op of operations) {
    if (op.type === "replace_all") {
      if (op.questions.length > 0) {
        list = op.questions.map(toQuestion);
        stats.replaced = true;
      }
      continue;
    }

    if (op.type === "update") {
      let targetIdx = -1;
      if (op.id) targetIdx = list.findIndex((q) => q.id === op.id);
      if (targetIdx < 0 && typeof op.index === "number" && op.index >= 0 && op.index < list.length) {
        targetIdx = op.index;
      }
      if (targetIdx < 0) continue;

      const prev = list[targetIdx];
      const patch = op.patch;
      const next: Question = {
        ...prev,
        text: patch.text !== undefined && patch.text.trim() ? patch.text.trim() : prev.text,
        options:
          patch.options && patch.options.length === 4
            ? (patch.options.map((o) => o.replace(LABEL_PREFIX, "").trim()) as Question["options"])
            : prev.options,
        correctIndex: patch.correctIndex !== undefined ? patch.correctIndex : prev.correctIndex,
        explanation: patch.explanation !== undefined ? patch.explanation.trim() : prev.explanation,
        timeLimit:
          typeof patch.timeLimit === "number" && Number.isFinite(patch.timeLimit)
            ? Math.min(300, Math.max(5, Math.round(patch.timeLimit)))
            : prev.timeLimit,
        confidence: "high",
        confidenceNote: undefined,
      };
      list[targetIdx] = next;
      stats.updated += 1;
      continue;
    }

    if (op.type === "add") {
      const added = op.questions.map(toQuestion);
      list = [...list, ...added];
      stats.added += added.length;
      continue;
    }

    if (op.type === "delete") {
      const idSet = new Set<string>([...(op.id ? [op.id] : []), ...(op.ids ?? [])]);
      const idxSet = new Set<number>([
        ...(typeof op.index === "number" ? [op.index] : []),
        ...(op.indices ?? []),
      ]);
      const before = list.length;
      list = list.filter((q, idx) => !idSet.has(q.id) && !idxSet.has(idx));
      stats.deleted += before - list.length;
    }
  }

  return { questions: list, stats };
}
