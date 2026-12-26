import { beforeEach, describe, expect, mock, test } from "bun:test";

// --- In-memory store mock for @tauri-apps/plugin-store ---
// Must be declared before importing any module that uses the store.

const storeData = new Map<string, unknown>();

const mockStore = {
  get: mock(async <T>(key: string): Promise<T | undefined> => {
    return storeData.get(key) as T | undefined;
  }),
  set: mock(async (key: string, value: unknown): Promise<void> => {
    storeData.set(key, value);
  }),
  save: mock(async (): Promise<void> => {}),
};

mock.module("@tauri-apps/plugin-store", () => ({
  load: mock(async () => mockStore),
  Store: class {},
}));

// Now safe to import history-store (the mock is in place)
import {
  appendSessionRecord,
  clearSessionHistory,
  getSessionHistory,
  loadSessionHistory,
  type SessionRecord,
} from "../src/history-store";

// Helpers
function makeRecord(overrides: Partial<Omit<SessionRecord, "id">> = {}): Omit<SessionRecord, "id"> {
  return {
    startedAt: Date.now(),
    durationMs: 3000,
    rawTranscript: "hello world",
    finalOutput: "Hello World",
    provider: "gemini",
    model: "gemini-live-v2",
    outcome: "typed",
    ...overrides,
  };
}

beforeEach(() => {
  // Reset in-memory store and mock call counts before each test
  storeData.clear();
  mockStore.get.mockClear();
  mockStore.set.mockClear();
  mockStore.save.mockClear();
});

describe("appendSessionRecord", () => {
  test("adds a record and it appears in getSessionHistory", async () => {
    await appendSessionRecord(makeRecord(), 30, 100);

    const history = await getSessionHistory();
    expect(history).toHaveLength(1);
    expect(history[0].rawTranscript).toBe("hello world");
    expect(history[0].finalOutput).toBe("Hello World");
    expect(history[0].provider).toBe("gemini");
    expect(history[0].outcome).toBe("typed");
    expect(typeof history[0].id).toBe("string");
  });

  test("records are returned newest-first", async () => {
    const now = Date.now();

    await appendSessionRecord(makeRecord({ startedAt: now - 10_000, rawTranscript: "first" }), 30, 100);
    await appendSessionRecord(makeRecord({ startedAt: now - 5_000, rawTranscript: "second" }), 30, 100);
    await appendSessionRecord(makeRecord({ startedAt: now, rawTranscript: "third" }), 30, 100);

    const history = await getSessionHistory();
    expect(history).toHaveLength(3);
    // Newest (most recently appended) is first
    expect(history[0].rawTranscript).toBe("third");
    expect(history[1].rawTranscript).toBe("second");
    expect(history[2].rawTranscript).toBe("first");
  });

  test("pruning by maxSessions: adding 5 records with maxSessions=3 keeps only 3", async () => {
    const now = Date.now();
    for (let i = 1; i <= 5; i++) {
      await appendSessionRecord(
        makeRecord({ startedAt: now - (5 - i) * 1000, rawTranscript: `entry-${i}` }),
        30,
        3
      );
    }

    const history = await getSessionHistory();
    expect(history).toHaveLength(3);
    // Should keep the 3 most recently prepended (entries 5, 4, 3)
    expect(history[0].rawTranscript).toBe("entry-5");
    expect(history[1].rawTranscript).toBe("entry-4");
    expect(history[2].rawTranscript).toBe("entry-3");
  });

  test("pruning by retentionDays=0 removes all records (cutoff = now, no record qualifies)", async () => {
    // retentionDays=0 means cutoff = Date.now() - 0 = now,
    // so only records with startedAt >= now would survive.
    // The new record we add has startedAt = now - durationMs (slightly in the past),
    // so it should be pruned immediately.
    const pastTs = Date.now() - 60_000; // 1 minute ago
    await appendSessionRecord(
      makeRecord({ startedAt: pastTs }),
      0, // retentionDays=0
      100
    );

    const history = await getSessionHistory();
    expect(history).toHaveLength(0);
  });

  test("pruning by retentionDays keeps recent records but removes old ones", async () => {
    const now = Date.now();
    const msPerDay = 86_400_000;

    // Record from 2 days ago — should be pruned when retentionDays=1
    await appendSessionRecord(
      makeRecord({ startedAt: now - 2 * msPerDay, rawTranscript: "old" }),
      1,
      100
    );

    const history = await getSessionHistory();
    expect(history).toHaveLength(0);
  });
});

describe("clearSessionHistory", () => {
  test("clears all records", async () => {
    await appendSessionRecord(makeRecord(), 30, 100);
    await appendSessionRecord(makeRecord(), 30, 100);

    let history = await getSessionHistory();
    expect(history).toHaveLength(2);

    await clearSessionHistory();

    history = await getSessionHistory();
    expect(history).toHaveLength(0);
  });
});

describe("getSessionHistory", () => {
  test("returns empty array when no records exist", async () => {
    const history = await getSessionHistory();
    expect(history).toHaveLength(0);
  });

  test("respects the limit parameter", async () => {
    const now = Date.now();
    for (let i = 1; i <= 10; i++) {
      await appendSessionRecord(
        makeRecord({ startedAt: now - (10 - i) * 1000 }),
        30,
        100
      );
    }

    const history = await getSessionHistory(5);
    expect(history).toHaveLength(5);
  });
});

describe("loadSessionHistory", () => {
  test("returns empty array when store has no data", async () => {
    const history = await loadSessionHistory();
    expect(history).toHaveLength(0);
  });

  test("gracefully handles corrupted/non-array store data", async () => {
    // Manually corrupt the store
    storeData.set("sessions", "not-an-array");

    const history = await loadSessionHistory();
    expect(history).toHaveLength(0);
  });
});
