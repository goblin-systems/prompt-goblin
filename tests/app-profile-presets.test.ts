import { describe, expect, test } from "bun:test";
import { APP_PROFILE_PRESETS } from "../src/app-profile-presets";
import { getDefaultSettings, resolveEffectiveSettings } from "../src/settings";

describe("APP_PROFILE_PRESETS", () => {
  test("is a non-empty array", () => {
    expect(Array.isArray(APP_PROFILE_PRESETS)).toBe(true);
    expect(APP_PROFILE_PRESETS.length).toBeGreaterThan(0);
  });

  test("every preset has a non-empty appPattern and label", () => {
    for (const preset of APP_PROFILE_PRESETS) {
      expect(typeof preset.appPattern).toBe("string");
      expect(preset.appPattern.trim().length).toBeGreaterThan(0);
      expect(typeof preset.label).toBe("string");
      expect(preset.label.trim().length).toBeGreaterThan(0);
    }
  });

  test("slack preset has lineBreakMode shift_enter", () => {
    const slack = APP_PROFILE_PRESETS.find((p) => p.appPattern === "slack");
    expect(slack).toBeDefined();
    expect(slack?.lineBreakMode).toBe("shift_enter");
  });

  test("discord preset has lineBreakMode shift_enter and postProcessingProfile chat", () => {
    const discord = APP_PROFILE_PRESETS.find((p) => p.appPattern === "discord");
    expect(discord).toBeDefined();
    expect(discord?.lineBreakMode).toBe("shift_enter");
    expect(discord?.postProcessingProfile).toBe("chat");
  });

  test("VS Code preset has postProcessingProfile code and typingMode all_at_once", () => {
    const vscode = APP_PROFILE_PRESETS.find((p) => p.appPattern === "code");
    expect(vscode).toBeDefined();
    expect(vscode?.postProcessingProfile).toBe("code");
    expect(vscode?.typingMode).toBe("all_at_once");
  });

  test("outlook preset has postProcessingProfile email", () => {
    const outlook = APP_PROFILE_PRESETS.find((p) => p.appPattern === "outlook");
    expect(outlook).toBeDefined();
    expect(outlook?.postProcessingProfile).toBe("email");
  });

  test("all presets have valid appPattern strings with no whitespace padding", () => {
    for (const preset of APP_PROFILE_PRESETS) {
      expect(preset.appPattern).toBe(preset.appPattern.trim());
    }
  });
});

describe("resolveEffectiveSettings with null activeApp", () => {
  test("returns settings unchanged when activeApp is null", () => {
    const settings = getDefaultSettings();
    settings.appProfiles = [
      {
        appPattern: "slack",
        label: "Slack",
        lineBreakMode: "shift_enter",
      },
    ];

    const result = resolveEffectiveSettings(settings, null);

    expect(result).toBe(settings);
  });

  test("returns settings unchanged when activeApp is null and appProfiles is empty", () => {
    const settings = getDefaultSettings();

    const result = resolveEffectiveSettings(settings, null);

    expect(result).toBe(settings);
  });

  test("applies matching profile overrides when activeApp is provided", () => {
    const settings = getDefaultSettings();
    settings.lineBreakMode = "enter";
    settings.appProfiles = [
      {
        appPattern: "slack",
        label: "Slack",
        lineBreakMode: "shift_enter",
        postProcessingProfile: "chat",
      },
    ];

    const result = resolveEffectiveSettings(settings, {
      name: "Slack",
      exe: "slack.exe",
      title: "Slack",
    });

    expect(result).not.toBe(settings);
    expect(result.lineBreakMode).toBe("shift_enter");
    expect(result.postProcessingProfile).toBe("chat");
  });

  test("returns settings unchanged when activeApp does not match any profile", () => {
    const settings = getDefaultSettings();
    settings.appProfiles = [
      {
        appPattern: "slack",
        label: "Slack",
        lineBreakMode: "shift_enter",
      },
    ];

    const result = resolveEffectiveSettings(settings, {
      name: "Notepad",
      exe: "notepad.exe",
      title: "Untitled",
    });

    expect(result).toBe(settings);
  });
});

describe("resolveEffectiveSettings comma-separated patterns", () => {
  test("matches first token of a comma-separated pattern", () => {
    const settings = getDefaultSettings();
    settings.appProfiles = [
      { appPattern: "cmd, powershell, windowsterminal", label: "Terminal" },
    ];
    const result = resolveEffectiveSettings(settings, { name: "cmd", exe: "cmd.exe", title: "" });
    expect(result).not.toBe(settings);
  });

  test("matches second token of a comma-separated pattern", () => {
    const settings = getDefaultSettings();
    settings.appProfiles = [
      { appPattern: "cmd, powershell, windowsterminal", label: "Terminal" },
    ];
    const result = resolveEffectiveSettings(settings, { name: "PowerShell", exe: "powershell.exe", title: "" });
    expect(result).not.toBe(settings);
  });

  test("matches third token of a comma-separated pattern", () => {
    const settings = getDefaultSettings();
    settings.appProfiles = [
      { appPattern: "cmd, powershell, windowsterminal", label: "Terminal" },
    ];
    const result = resolveEffectiveSettings(settings, { name: "Windows Terminal", exe: "windowsterminal.exe", title: "" });
    expect(result).not.toBe(settings);
  });

  test("does not match unrelated exe against comma-separated pattern", () => {
    const settings = getDefaultSettings();
    settings.appProfiles = [
      { appPattern: "cmd, powershell, windowsterminal", label: "Terminal" },
    ];
    const result = resolveEffectiveSettings(settings, { name: "Slack", exe: "slack.exe", title: "" });
    expect(result).toBe(settings);
  });

  test("single-token pattern continues to work unchanged", () => {
    const settings = getDefaultSettings();
    settings.appProfiles = [
      { appPattern: "slack", label: "Slack", lineBreakMode: "shift_enter" },
    ];
    const result = resolveEffectiveSettings(settings, { name: "Slack", exe: "slack.exe", title: "" });
    expect(result).not.toBe(settings);
    expect(result.lineBreakMode).toBe("shift_enter");
  });
});
