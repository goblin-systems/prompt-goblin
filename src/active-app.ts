import { invoke } from "@tauri-apps/api/core";

export interface ActiveAppInfo {
  name: string;
  exe: string;
  title: string;
}

export async function getForegroundApp(): Promise<ActiveAppInfo> {
  try {
    return await invoke<ActiveAppInfo>("get_foreground_app");
  } catch {
    return { name: "", exe: "", title: "" };
  }
}
