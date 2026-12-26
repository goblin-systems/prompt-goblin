import { load, Store } from "@tauri-apps/plugin-store";

export interface MemoryEntry {
  id: string;
  /** The canonical form (how it should appear in text) */
  term: string;
  /** Other spoken forms that map to this term */
  aliases: string[];
  /** Unix ms timestamp */
  addedAt: number;
  usedCount: number;
}

const STORE_KEY = "entries";

let store: Store | null = null;

async function getStore(): Promise<Store> {
  if (!store) {
    store = await load("memory.json", { autoSave: true, defaults: {} });
  }
  return store;
}

export async function loadMemoryEntries(): Promise<MemoryEntry[]> {
  const s = await getStore();
  const raw = await s.get<unknown[]>(STORE_KEY);
  return toMemoryEntries(raw);
}

export async function saveMemoryEntries(entries: MemoryEntry[]): Promise<void> {
  const s = await getStore();
  await s.set(STORE_KEY, entries);
  await s.save();
}

export async function addMemoryEntry(term: string, aliases: string[] = []): Promise<MemoryEntry> {
  const entries = await loadMemoryEntries();
  const entry: MemoryEntry = {
    id: String(Date.now()),
    term: term.trim(),
    aliases: aliases.map((a) => a.trim()).filter(Boolean),
    addedAt: Date.now(),
    usedCount: 0,
  };
  entries.push(entry);
  await saveMemoryEntries(entries);
  return entry;
}

export async function updateMemoryEntry(
  id: string,
  updates: Partial<Pick<MemoryEntry, "term" | "aliases">>
): Promise<void> {
  const entries = await loadMemoryEntries();
  const index = entries.findIndex((e) => e.id === id);
  if (index === -1) {
    return;
  }
  const existing = entries[index];
  entries[index] = {
    ...existing,
    ...(updates.term !== undefined ? { term: updates.term.trim() } : {}),
    ...(updates.aliases !== undefined
      ? { aliases: updates.aliases.map((a) => a.trim()).filter(Boolean) }
      : {}),
  };
  await saveMemoryEntries(entries);
}

export async function deleteMemoryEntry(id: string): Promise<void> {
  const entries = await loadMemoryEntries();
  const filtered = entries.filter((e) => e.id !== id);
  await saveMemoryEntries(filtered);
}

export function buildMemoryContextBlock(entries: MemoryEntry[]): string {
  if (entries.length === 0) {
    return "";
  }

  const parts: string[] = [];
  for (const entry of entries) {
    if (entry.aliases.length > 0) {
      for (const alias of entry.aliases) {
        parts.push(`${alias}→${entry.term}`);
      }
    } else {
      parts.push(entry.term);
    }
  }

  return `Known terms and corrections: ${parts.join(", ")}`;
}

// --- internal helpers ---

function toMemoryEntries(value: unknown): MemoryEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item): MemoryEntry | null => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const maybe = item as {
        id?: unknown;
        term?: unknown;
        aliases?: unknown;
        addedAt?: unknown;
        usedCount?: unknown;
      };

      if (typeof maybe.id !== "string" || !maybe.id) {
        return null;
      }
      if (typeof maybe.term !== "string" || !maybe.term.trim()) {
        return null;
      }
      if (typeof maybe.addedAt !== "number" || !Number.isFinite(maybe.addedAt)) {
        return null;
      }

      const aliases = Array.isArray(maybe.aliases)
        ? maybe.aliases.filter((a): a is string => typeof a === "string" && !!a.trim())
        : [];

      const usedCount =
        typeof maybe.usedCount === "number" && Number.isFinite(maybe.usedCount)
          ? Math.max(0, Math.floor(maybe.usedCount))
          : 0;

      return {
        id: maybe.id,
        term: maybe.term.trim(),
        aliases,
        addedAt: maybe.addedAt,
        usedCount,
      };
    })
    .filter((entry): entry is MemoryEntry => entry !== null);
}
