import { describe, expect, test } from "bun:test";
import { buildCorrectionUserPrompt, buildCorrectionPromptParts } from "../src/correction/prompt";

describe("buildCorrectionUserPrompt — profile instructions", () => {
  test("chat profile includes 'conversational'", () => {
    const result = buildCorrectionUserPrompt("hey what's up", "auto", "", "", "chat");
    expect(result).toContain("conversational");
  });

  test("email profile includes 'professional'", () => {
    const result = buildCorrectionUserPrompt("hi thanks for your message", "auto", "", "", "email");
    expect(result).toContain("professional");
  });

  test("code profile includes 'code editor'", () => {
    const result = buildCorrectionUserPrompt("const foo equals bar", "auto", "", "", "code");
    expect(result).toContain("code editor");
  });

  test("plain profile (default) includes 'minimal'", () => {
    const result = buildCorrectionUserPrompt("hello world", "auto", "", "", "plain");
    expect(result).toContain("minimal");
  });

  test("translation profile includes 'translation'", () => {
    const result = buildCorrectionUserPrompt("bonjour monde", "auto", "English", "", "translation");
    expect(result).toContain("translation");
  });

  test("memoryContext still appears in output when provided", () => {
    const result = buildCorrectionUserPrompt(
      "i work at goblin corp",
      "auto",
      "",
      "GoblinCorp, Prompt Goblin",
      "plain"
    );
    expect(result).toContain("GoblinCorp");
    expect(result).toContain("Prompt Goblin");
  });

  test("profile defaults to 'plain' when omitted (backward compatible)", () => {
    const withDefault = buildCorrectionUserPrompt("hello world");
    const withExplicitPlain = buildCorrectionUserPrompt("hello world", "auto", "", "", "plain");
    expect(withDefault).toBe(withExplicitPlain);
  });
});

describe("buildCorrectionPromptParts — profile instructions injected first", () => {
  test("profile instruction is the first sentence in instructions", () => {
    const parts = buildCorrectionPromptParts("hello", "auto", "", "", "email");
    // The professional polish instruction should appear before the general cleanup line
    const professionalIdx = parts.instructions.indexOf("professional");
    const cleanUpIdx = parts.instructions.indexOf("You clean up speech-to-text");
    expect(professionalIdx).toBeGreaterThanOrEqual(0);
    expect(cleanUpIdx).toBeGreaterThan(professionalIdx);
  });

  test("plain profile instruction precedes general instructions", () => {
    const parts = buildCorrectionPromptParts("hello", "auto", "", "", "plain");
    const minimalIdx = parts.instructions.indexOf("minimal");
    const cleanUpIdx = parts.instructions.indexOf("You clean up speech-to-text");
    expect(minimalIdx).toBeGreaterThanOrEqual(0);
    expect(cleanUpIdx).toBeGreaterThan(minimalIdx);
  });
});
