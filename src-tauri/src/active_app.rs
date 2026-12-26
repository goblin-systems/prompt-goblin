use serde::Serialize;

/// Information about the currently focused application/window.
#[derive(Debug, Clone, Serialize)]
pub struct ActiveAppInfo {
    /// Human-readable application name, e.g. "Code", "Slack", "Chrome".
    pub name: String,
    /// Executable filename without path or extension, e.g. "code", "slack", "chrome".
    pub exe: String,
    /// Window title — best-effort, may be empty.
    pub title: String,
}

impl ActiveAppInfo {
    fn empty() -> Self {
        Self {
            name: String::new(),
            exe: String::new(),
            title: String::new(),
        }
    }
}

// ── Windows implementation ──────────────────────────────────────────

#[cfg(target_os = "windows")]
#[tauri::command]
pub fn get_foreground_app() -> Result<ActiveAppInfo, String> {
    use std::path::Path;
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, HANDLE};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId,
    };

    unsafe {
        // Step 1: get the foreground window handle
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            // No focused window at all — return empty rather than error
            return Ok(ActiveAppInfo::empty());
        }

        // Step 2: get the window title (best-effort)
        let mut title_buf = [0u16; 512];
        let title_len = GetWindowTextW(hwnd, &mut title_buf);
        let title = if title_len > 0 {
            String::from_utf16_lossy(&title_buf[..title_len as usize])
        } else {
            String::new()
        };

        // Step 3: resolve the process ID from the window handle
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return Ok(ActiveAppInfo {
                name: String::new(),
                exe: String::new(),
                title,
            });
        }

        // Step 4: open the process to query its image path
        let proc: HANDLE = match OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            Ok(h) => h,
            Err(_) => {
                return Ok(ActiveAppInfo {
                    name: String::new(),
                    exe: String::new(),
                    title,
                });
            }
        };

        // Step 5: query the full executable path.
        // QueryFullProcessImageNameW takes a PWSTR (raw *mut u16) and a *mut u32 for the
        // buffer length; we must pass them as raw pointers.
        let mut path_buf = [0u16; 1024];
        let mut path_len: u32 = path_buf.len() as u32;
        let query_result = QueryFullProcessImageNameW(
            proc,
            PROCESS_NAME_WIN32,
            PWSTR(path_buf.as_mut_ptr()),
            &mut path_len,
        );

        let _ = CloseHandle(proc);

        if query_result.is_err() || path_len == 0 {
            return Ok(ActiveAppInfo {
                name: String::new(),
                exe: String::new(),
                title,
            });
        }

        // Step 6: extract filename without extension
        let full_path = String::from_utf16_lossy(&path_buf[..path_len as usize]);
        let exe_stem = Path::new(full_path.as_str())
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_lowercase();

        // Step 7: capitalise the first letter for a human-readable name
        let name = capitalise_first(&exe_stem);

        Ok(ActiveAppInfo {
            name,
            exe: exe_stem,
            title,
        })
    }
}

#[cfg(target_os = "windows")]
fn capitalise_first(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        None => String::new(),
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
    }
}

// ── macOS stub ──────────────────────────────────────────────────────

#[cfg(target_os = "macos")]
#[tauri::command]
pub fn get_foreground_app() -> Result<ActiveAppInfo, String> {
    // macOS implementation is a stub — Windows is the primary target.
    // A full implementation would use NSWorkspace.shared.frontmostApplication
    // via the `objc2-app-kit` crate; that is tracked as a follow-up.
    Ok(ActiveAppInfo::empty())
}

// ── Other platforms stub ────────────────────────────────────────────

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
#[tauri::command]
pub fn get_foreground_app() -> Result<ActiveAppInfo, String> {
    Ok(ActiveAppInfo::empty())
}
