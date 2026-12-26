import { describe, expect, test } from "bun:test";
import { buildMemoryContextBlock, type MemoryEntry } from "../src/memory-store";

// buildMemoryContextBlock is a pure function — no store access needed.

function makeEntry(overrides: Partial<MemoryEntry> = {}): MemoryEntry {
  return {
    id: "test-id",
    term: "TypeScript",
    aliases: [],
    addedAt: Date.now(),
    usedCount: 0,
    ...overrides,
  };
}

describe("buildMemoryContextBlock", () => {
  test("returns empty string for empty entries array", () => {
    expect(buildMemoryContextBlock([])).toBe("");
  });

  test("formats a single term with no aliases", () => {
    const result = buildMemoryContextBlock([makeEntry({ term: "TypeScript", aliases: [] })]);
    expect(result).toBe("Known terms and corrections: TypeScript");
  });

  test("formats multiple terms with no aliases", () => {
    const entries = [
      makeEntry({ id: "1", term: "TypeScript", aliases: [] }),
      makeEntry({ id: "2", term: "JavaScript", aliases: [] }),
    ];
    const result = buildMemoryContextBlock(entries);
    expect(result).toBe("Known terms and corrections: TypeScript, JavaScript");
  });

  test("formats aliases with arrow syntax: alias→term", () => {
    const entry = makeEntry({ term: "TypeScript", aliases: ["type script", "typescript"] });
    const result = buildMemoryContextBlock([entry]);
    expect(result).toBe("Known terms and corrections: type script→TypeScript, typescript→TypeScript");
  });

  test("uses term directly when aliases array is empty", () => {
    const entry = makeEntry({ term: "Bun", aliases: [] });
    const result = buildMemoryContextBlock([entry]);
    expect(result).toBe("Known terms and corrections: Bun");
  });

  test("mixes aliased and non-aliased entries correctly", () => {
    const entries = [
      makeEntry({ id: "1", term: "Bun", aliases: [] }),
      makeEntry({ id: "2", term: "Tauri", aliases: ["tori", "touri"] }),
    ];
    const result = buildMemoryContextBlock(entries);
    expect(result).toBe(
      "Known terms and corrections: Bun, tori→Tauri, touri→Tauri"
    );
  });

  test("an entry with multiple aliases produces one part per alias", () => {
    const entry = makeEntry({ term: "React", aliases: ["rect", "re-act", "reach"] });
    const result = buildMemoryContextBlock([entry]);
    expect(result).toBe("Known terms and corrections: rect→React, re-act→React, reach→React");
  });
});
