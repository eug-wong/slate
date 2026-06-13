use std::sync::Mutex;
use tauri::{Emitter, Manager};

/// Holds a file path that was requested before the frontend was ready to receive it
/// (e.g. when the app is cold-launched by double-clicking a .md file in Finder).
#[derive(Default)]
struct PendingFile(Mutex<Option<String>>);

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_file(path: String, contents: String) -> Result<(), String> {
    std::fs::write(&path, contents).map_err(|e| e.to_string())
}

/// Open a URL in the user's default browser (Cmd-click on a rendered link).
#[tauri::command]
fn open_url(url: String) {
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg(&url).spawn();
    #[cfg(target_os = "windows")]
    let _ = std::process::Command::new("cmd").args(["/C", "start", "", &url]).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let _ = std::process::Command::new("xdg-open").arg(&url).spawn();
}

/// Returns (and clears) any file path queued from launch, so the frontend can open it on boot.
#[tauri::command]
fn take_pending_file(state: tauri::State<'_, PendingFile>) -> Option<String> {
    state.0.lock().ok()?.take()
}

#[tauri::command]
fn write_snapshot(app: tauri::AppHandle, contents: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::write(dir.join("unsaved.md"), contents).map_err(|e| e.to_string())
}

#[tauri::command]
fn read_snapshot(app: tauri::AppHandle) -> Option<String> {
    let dir = app.path().app_data_dir().ok()?;
    std::fs::read_to_string(dir.join("unsaved.md")).ok()
}

#[tauri::command]
fn clear_snapshot(app: tauri::AppHandle) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let p = dir.join("unsaved.md");
    if p.exists() {
        std::fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Route a freshly-requested file to the running window, or queue it if the window isn't ready.
fn deliver_file(app: &tauri::AppHandle, path: String) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_focus();
        let _ = win.emit("open-file", path);
    } else if let Some(state) = app.try_state::<PendingFile>() {
        if let Ok(mut slot) = state.0.lock() {
            *slot = Some(path);
        }
    }
}

/// Pull a Markdown file path out of a list of CLI args (skipping flags and the binary name).
fn first_file_arg(args: &[String]) -> Option<String> {
    args.iter()
        .skip(1)
        .find(|a| !a.starts_with('-') && std::path::Path::new(a).is_file())
        .cloned()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Single-instance must be registered first; on a second launch it forwards the file
    // argument to the already-running window instead of opening a new process.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(path) = first_file_arg(&argv) {
                deliver_file(app, path);
            } else if let Some(win) = app.get_webview_window("main") {
                let _ = win.set_focus();
            }
        }));
    }

    builder
        .plugin(tauri_plugin_dialog::init())
        .manage(PendingFile::default())
        .invoke_handler(tauri::generate_handler![
            read_file,
            write_file,
            open_url,
            take_pending_file,
            write_snapshot,
            read_snapshot,
            clear_snapshot
        ])
        .setup(|app| {
            // Cold launch via CLI argument (Windows/Linux, or `slate file.md`).
            let args: Vec<String> = std::env::args().collect();
            if let Some(path) = first_file_arg(&args) {
                if let Some(state) = app.try_state::<PendingFile>() {
                    if let Ok(mut slot) = state.0.lock() {
                        *slot = Some(path);
                    }
                }
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Slate")
        .run(|app, event| {
            // macOS delivers file-association opens (Finder "Open With") as an Opened event.
            if let tauri::RunEvent::Opened { urls } = event {
                for url in urls {
                    if let Ok(path) = url.to_file_path() {
                        deliver_file(app, path.to_string_lossy().to_string());
                    }
                }
            }
        });
}
