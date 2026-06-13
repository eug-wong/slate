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

/// Build the native macOS menu. Custom items carry no accelerator (the keys are owned by the
/// editor's keymap); clicking them emits a `menu` event the frontend maps to a command.
fn build_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
    let item = |id: &str, label: &str| MenuItemBuilder::with_id(id, label).build(app);

    let app_menu = SubmenuBuilder::new(app, "Slate")
        .item(&PredefinedMenuItem::about(app, None, None)?)
        .separator()
        .item(&PredefinedMenuItem::hide(app, None)?)
        .item(&PredefinedMenuItem::quit(app, None)?)
        .build()?;

    let file = SubmenuBuilder::new(app, "File")
        .item(&item("file.new", "New  ⌘N")?)
        .item(&item("file.open", "Open…  ⌘O")?)
        .separator()
        .item(&item("file.save", "Save  ⌘S")?)
        .item(&item("file.saveAs", "Save As…  ⇧⌘S")?)
        .separator()
        .item(&PredefinedMenuItem::close_window(app, None)?)
        .build()?;

    let edit = SubmenuBuilder::new(app, "Edit")
        .item(&item("edit.undo", "Undo  ⌘Z")?)
        .item(&item("edit.redo", "Redo  ⇧⌘Z")?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, None)?)
        .item(&PredefinedMenuItem::copy(app, None)?)
        .item(&PredefinedMenuItem::paste(app, None)?)
        .item(&item("edit.selectAll", "Select All  ⌘A")?)
        .build()?;

    let format = SubmenuBuilder::new(app, "Format")
        .item(&item("format.bold", "Bold  ⌘B")?)
        .item(&item("format.italic", "Italic  ⌘I")?)
        .item(&item("format.code", "Code  ⌘E")?)
        .item(&item("format.link", "Link…  ⇧⌘K")?)
        .separator()
        .item(&item("format.h1", "Heading 1  ⌘1")?)
        .item(&item("format.h2", "Heading 2  ⌘2")?)
        .item(&item("format.h3", "Heading 3  ⌘3")?)
        .item(&item("format.paragraph", "Paragraph  ⌘0")?)
        .separator()
        .item(&item("format.bullet", "Bullet List  ⇧⌘8")?)
        .item(&item("format.ordered", "Ordered List  ⇧⌘7")?)
        .item(&item("format.quote", "Quote  ⇧⌘9")?)
        .build()?;

    let view = SubmenuBuilder::new(app, "View")
        .item(&item("view.palette", "Command Palette…  ⌘K")?)
        .separator()
        .item(&item("view.theme", "Toggle Theme  ⇧⌘L")?)
        .item(&item("view.focus", "Focus Mode  ⇧⌘F")?)
        .item(&item("view.typewriter", "Typewriter Scrolling  ⇧⌘T")?)
        .build()?;

    let help = SubmenuBuilder::new(app, "Help")
        .item(&item("help.shortcuts", "Keyboard Shortcuts  ⌘/")?)
        .build()?;

    MenuBuilder::new(app)
        .items(&[&app_menu, &file, &edit, &format, &view, &help])
        .build()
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
        .menu(|handle| build_menu(handle))
        .on_menu_event(|app, event| {
            let id = event.id().0.clone();
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.emit("menu", id);
            }
        })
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
