import type { MainDom } from "./dom";
import type { Settings } from "../settings";
import { APP_PROFILE_PRESETS } from "../app-profile-presets";
import type { AppProfile } from "../settings";
import { loadMemoryEntries, addMemoryEntry, deleteMemoryEntry } from "../memory-store";
import { getSessionHistory, clearSessionHistory } from "../history-store";
import { applyIcons } from "@goblin-systems/goblin-design-system";

// --- App Profiles Controller ---
export class AppProfilesController {
  private editingIndex: number | null = null;

  constructor(
    private dom: MainDom,
    private getCurrentSettings: () => Settings,
    private onProfilesChanged: (profiles: AppProfile[]) => void
  ) {}

  init() {
    this.dom.addAppProfileBtn.addEventListener("click", () => this.openForm(null));
    this.dom.loadPresetsBtn.addEventListener("click", () => this.loadPresets());
    this.dom.saveAppProfileBtn.addEventListener("click", () => this.saveProfile());
    this.dom.cancelAppProfileBtn.addEventListener("click", () => this.closeForm());
    this.renderProfiles();
  }

  renderProfiles() {
    const profiles = this.getCurrentSettings().appProfiles;
    if (profiles.length === 0) {
      this.dom.appProfilesList.textContent = "No app profiles configured.";
      return;
    }
    this.dom.appProfilesList.innerHTML = "";
    profiles.forEach((profile, index) => {
      const row = document.createElement("div");
      row.className = "profile-row";
      row.style.cssText =
        "display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08);";
      row.innerHTML = `
        <span style="flex:1;font-weight:600;">${escapeHtml(profile.label)}</span>
        <span class="hint" style="margin:0;">${escapeHtml(profile.appPattern)}</span>
        <button class="icon-btn edit-profile-btn" data-index="${index}" type="button" title="Edit"><i data-lucide="pencil"></i></button>
        <button class="icon-btn delete-profile-btn" data-index="${index}" type="button" title="Delete"><i data-lucide="trash-2"></i></button>
      `;
      row
        .querySelector<HTMLButtonElement>(".edit-profile-btn")
        ?.addEventListener("click", () => this.openForm(index));
      row
        .querySelector<HTMLButtonElement>(".delete-profile-btn")
        ?.addEventListener("click", () => this.deleteProfile(index));
      this.dom.appProfilesList.appendChild(row);
    });
    reinitLucideIcons();
  }

  private openForm(index: number | null) {
    this.editingIndex = index;
    this.dom.appProfileForm.hidden = false;
    if (index !== null) {
      const profile = this.getCurrentSettings().appProfiles[index];
      this.dom.profileAppPattern.value = profile.appPattern;
      this.dom.profileLabel.value = profile.label;
      this.dom.profileTypingMode.value = profile.typingMode ?? "";
      this.dom.profilePostProcessing.value = profile.postProcessingProfile ?? "";
      this.dom.profileLineBreakMode.value = profile.lineBreakMode ?? "";
    } else {
      this.dom.profileAppPattern.value = "";
      this.dom.profileLabel.value = "";
      this.dom.profileTypingMode.value = "";
      this.dom.profilePostProcessing.value = "";
      this.dom.profileLineBreakMode.value = "";
    }
  }

  private closeForm() {
    this.editingIndex = null;
    this.dom.appProfileForm.hidden = true;
  }

  private saveProfile() {
    const rawPattern = this.dom.profileAppPattern.value;
    const pattern = rawPattern
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .join(", ");
    const label = this.dom.profileLabel.value.trim();
    if (!pattern || !label) return;

    const profile: AppProfile = {
      appPattern: pattern,
      label,
      typingMode: this.dom.profileTypingMode.value
        ? (this.dom.profileTypingMode.value as AppProfile["typingMode"])
        : undefined,
      postProcessingProfile: this.dom.profilePostProcessing.value
        ? (this.dom.profilePostProcessing.value as AppProfile["postProcessingProfile"])
        : undefined,
      lineBreakMode: this.dom.profileLineBreakMode.value
        ? (this.dom.profileLineBreakMode.value as AppProfile["lineBreakMode"])
        : undefined,
    };

    const profiles = [...this.getCurrentSettings().appProfiles];
    if (this.editingIndex !== null) {
      profiles[this.editingIndex] = profile;
    } else {
      profiles.push(profile);
    }
    this.onProfilesChanged(profiles);
    this.closeForm();
    this.renderProfiles();
  }

  private deleteProfile(index: number) {
    const profiles = [...this.getCurrentSettings().appProfiles];
    profiles.splice(index, 1);
    this.onProfilesChanged(profiles);
    this.renderProfiles();
  }

  private loadPresets() {
    const existing = this.getCurrentSettings().appProfiles;
    const existingPatterns = new Set(existing.map((p) => p.appPattern));
    const toAdd = APP_PROFILE_PRESETS.filter((p) => !existingPatterns.has(p.appPattern));
    if (toAdd.length === 0) {
      return; // all presets already present
    }
    this.onProfilesChanged([...existing, ...toAdd]);
    this.renderProfiles();
  }
}

// --- Dictionary Controller ---
export class DictionaryController {
  constructor(private dom: MainDom, private onToast: (msg: string) => void) {}

  init() {
    this.dom.addTermBtn.addEventListener("click", () => void this.addTerm());
    this.dom.newTermInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") void this.addTerm();
    });
    this.dom.exportDictionaryBtn.addEventListener("click", () => void this.exportDictionary());
    this.dom.importDictionaryBtn.addEventListener("click", () =>
      this.dom.importDictionaryInput.click()
    );
    this.dom.importDictionaryInput.addEventListener("change", () => this.importDictionary());
    void this.renderEntries();
  }

  async renderEntries() {
    const entries = await loadMemoryEntries();
    if (entries.length === 0) {
      this.dom.dictionaryList.innerHTML = '<p class="hint">No terms yet. Add one below.</p>';
      return;
    }
    this.dom.dictionaryList.innerHTML = "";
    entries.forEach((entry) => {
      const row = document.createElement("div");
      row.style.cssText =
        "display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08);";
      row.innerHTML = `
        <span style="flex:1;">${escapeHtml(entry.term)}</span>
        <button class="icon-btn delete-term-btn" type="button" title="Delete term"><i data-lucide="trash-2"></i></button>
      `;
      row
        .querySelector<HTMLButtonElement>(".delete-term-btn")
        ?.addEventListener("click", async () => {
          await deleteMemoryEntry(entry.id);
          void this.renderEntries();
        });
      this.dom.dictionaryList.appendChild(row);
    });
    reinitLucideIcons();
  }

  private async addTerm() {
    const term = this.dom.newTermInput.value.trim();
    if (!term) return;
    await addMemoryEntry(term);
    this.dom.newTermInput.value = "";
    void this.renderEntries();
  }

  private async exportDictionary() {
    const entries = await loadMemoryEntries();
    const json = JSON.stringify(entries, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "prompt-goblin-dictionary.json";
    a.click();
    URL.revokeObjectURL(url);
    this.onToast("Dictionary exported");
  }

  private importDictionary() {
    const file = this.dom.importDictionaryInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target?.result as string) as unknown[];
        if (!Array.isArray(data)) throw new Error("Invalid format");
        const existing = await loadMemoryEntries();
        const existingTerms = new Set(existing.map((entry) => entry.term.toLowerCase()));
        let added = 0;
        for (const item of data) {
          if (
            item &&
            typeof item === "object" &&
            "term" in item &&
            typeof (item as { term: unknown }).term === "string"
          ) {
            const term = ((item as { term: string }).term).trim();
            if (term && !existingTerms.has(term.toLowerCase())) {
              await addMemoryEntry(term);
              existingTerms.add(term.toLowerCase());
              added++;
            }
          }
        }
        void this.renderEntries();
        this.onToast(`Imported ${added} term${added === 1 ? "" : "s"}`);
      } catch {
        this.onToast("Import failed: invalid file");
      }
    };
    reader.readAsText(file);
    this.dom.importDictionaryInput.value = "";
  }
}

// --- History Controller ---
export class HistoryController {
  constructor(
    private dom: MainDom,
    private getCurrentSettings: () => Settings,
    private onToast: (msg: string) => void
  ) {}

  init() {
    this.dom.historyEnabledCheckbox.addEventListener("change", () => {
      this.dom.historyControls.hidden = !this.dom.historyEnabledCheckbox.checked;
    });
    this.dom.clearHistoryBtn.addEventListener("click", async () => {
      await clearSessionHistory();
      void this.renderHistory();
      this.onToast("History cleared");
    });
    this.dom.refreshHistoryBtn.addEventListener("click", () => void this.renderHistory());
    void this.renderHistory();
  }

  async renderHistory() {
    if (!this.getCurrentSettings().historyEnabled) {
      this.dom.historyList.innerHTML = "";
      return;
    }
    const sessions = await getSessionHistory(50);
    if (sessions.length === 0) {
      this.dom.historyList.innerHTML = '<p class="hint">No sessions recorded yet.</p>';
      return;
    }
    this.dom.historyList.innerHTML = "";
    sessions.forEach((session) => {
      const row = document.createElement("div");
      row.style.cssText = "padding:8px;border-bottom:1px solid rgba(255,255,255,0.08);";
      const date = new Date(session.startedAt);
      const timeStr = date.toLocaleString();
      const preview =
        session.finalOutput.slice(0, 80) + (session.finalOutput.length > 80 ? "…" : "");
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <span class="hint" style="margin:0;flex:1;">${escapeHtml(timeStr)} · ${Math.round(session.durationMs / 1000)}s · ${escapeHtml(session.provider)}</span>
          <button class="icon-btn copy-session-btn" type="button" title="Copy to clipboard"><i data-lucide="copy"></i></button>
        </div>
        <div style="font-size:0.85em;opacity:0.75;">${escapeHtml(preview)}</div>
      `;
      row
        .querySelector<HTMLButtonElement>(".copy-session-btn")
        ?.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(session.finalOutput);
            this.onToast("Copied to clipboard");
          } catch {
            this.onToast("Copy failed");
          }
        });
      this.dom.historyList.appendChild(row);
    });
    reinitLucideIcons();
  }
}

function reinitLucideIcons() {
  applyIcons();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
