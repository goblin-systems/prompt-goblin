import { load, Store } from "@tauri-apps/plugin-store";

export interface SessionRecord {
  id: string;
  /** Unix ms timestamp */
  startedAt: number;
  durationMs: number;
  rawTranscript: string;
  finalOutput: string;
  provider: string;
  model: string;
  outcome: string;
}

const STORE_KEY = "sessions";
const DEFAULT_LIMIT = 50;

let store: Store | null = null;

async function getStore(): Promise<Store> {
  if (!store) {
    store = await load("history.json", { autoSave: true, defaults: {} });
  }
  return store;
}

export async function loadSessionHistory(): Promise<SessionRecord[]> {
  const s = await getStore();
  const raw = await s.get<unknown[]>(STORE_KEY);
  return toSessionRecords(raw);
}

export async function appendSessionRecord(
  record: Omit<SessionRecord, "id">,
  retentionDays: number,
  maxSessions: number
): Promise<void> {
  const s = await getStore();
  const history = await loadSessionHistory();

  const newRecord: SessionRecord = {
    id: String(Date.now()),
    ...record,
  };

  // Prepend so history is newest-first
  let updated = [newRecord, ...history];

  // Prune by retention days
  const cutoff = Date.now() - retentionDays * 86_400_000;
  updated = updated.filter((r) => r.startedAt >= cutoff);

  // Truncate to max sessions
  if (updated.length > maxSessions) {
    updated = updated.slice(0, maxSessions);
  }

  await s.set(STORE_KEY, updated);
  await s.save();
}

export async function clearSessionHistory(): Promise<void> {
  const s = await getStore();
  await s.set(STORE_KEY, []);
  await s.save();
}

export async function getSessionHistory(limit: number = DEFAULT_LIMIT): Promise<SessionRecord[]> {
  const history = await loadSessionHistory();
  return history.slice(0, limit);
}

// --- internal helpers ---

function toSessionRecords(value: unknown): SessionRecord[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item): SessionRecord | null => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const maybe = item as {
        id?: unknown;
        startedAt?: unknown;
        durationMs?: unknown;
        rawTranscript?: unknown;
        finalOutput?: unknown;
        provider?: unknown;
        model?: unknown;
        outcome?: unknown;
      };

      if (typeof maybe.id !== "string" || !maybe.id) {
        return null;
      }
      if (typeof maybe.startedAt !== "number" || !Number.isFinite(maybe.startedAt)) {
        return null;
      }
      if (typeof maybe.durationMs !== "number" || !Number.isFinite(maybe.durationMs)) {
        return null;
      }
      if (typeof maybe.rawTranscript !== "string") {
        return null;
      }
      if (typeof maybe.finalOutput !== "string") {
        return null;
      }
      if (typeof maybe.provider !== "string") {
        return null;
      }
      if (typeof maybe.model !== "string") {
        return null;
      }
      if (typeof maybe.outcome !== "string") {
        return null;
      }

      return {
        id: maybe.id,
        startedAt: maybe.startedAt,
        durationMs: maybe.durationMs,
        rawTranscript: maybe.rawTranscript,
        finalOutput: maybe.finalOutput,
        provider: maybe.provider,
        model: maybe.model,
        outcome: maybe.outcome,
      };
    })
    .filter((record): record is SessionRecord => record !== null);
}
