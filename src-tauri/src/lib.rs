use macexplorer_core::{
    self as core, BatchUndoCheck, ConflictStrategy, CopyRedoItem, CopyUndoItem, CreateUndoCheck,
    DefaultFileViewerStatus, DirectoryListing, DriveInfo, ExtractZipResult, FileChecksums,
    FileEntry, FilePreview, ItemProperties, RedoCopyBatchResult, SearchQuery, SubfolderItem,
    SystemOverview, TerminalAppInfo, TransferResult, TransferredPair, TrashResult,
    UndoCopyBatchResult, UndoTargetSnapshot,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

#[tauri::command]
fn get_system_overview() -> SystemOverview {
    core::get_system_overview()
}

#[tauri::command]
fn list_drives() -> Vec<DriveInfo> {
    core::list_drives()
}

#[tauri::command]
fn list_directory(path: Option<String>, include_hidden: Option<bool>) -> Result<DirectoryListing, String> {
    core::list_directory(
        &path.unwrap_or_else(|| "~".to_string()),
        include_hidden.unwrap_or(false),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_subfolders(path: Option<String>, include_hidden: Option<bool>) -> Result<Vec<SubfolderItem>, String> {
    core::list_subfolders(
        &path.unwrap_or_else(|| "/".to_string()),
        include_hidden.unwrap_or(false),
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn stat_entry(path: String) -> Result<FileEntry, String> {
    let resolved = core::resolve_input_path(&path);
    core::build_file_entry(&resolved).map_err(|e| e.to_string())
}

#[tauri::command]
fn find_existing_ancestor(path: String) -> String {
    core::find_existing_ancestor(&path)
}

#[tauri::command]
fn snapshot_undo_target(path: String) -> Result<UndoTargetSnapshot, String> {
    core::snapshot_undo_target(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn check_undo_targets(targets: Vec<UndoTargetSnapshot>) -> Result<BatchUndoCheck, String> {
    core::check_undo_targets(&targets).map_err(|e| e.to_string())
}

#[tauri::command]
fn undo_copy_batch(items: Vec<CopyUndoItem>) -> Result<UndoCopyBatchResult, String> {
    core::undo_copy_batch(&items).map_err(|e| e.to_string())
}

#[tauri::command]
fn redo_copy_batch(items: Vec<CopyRedoItem>) -> Result<RedoCopyBatchResult, String> {
    core::redo_copy_batch(&items).map_err(|e| e.to_string())
}

#[tauri::command]
fn restore_undo_backups(backup_ids: Vec<String>) -> Result<Vec<String>, String> {
    core::restore_undo_backups(&backup_ids).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_folder(parent_dir: String, base_name: Option<String>) -> Result<FileEntry, String> {
    core::create_folder(&parent_dir, base_name.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_file(
    parent_dir: String,
    file_name: String,
    initial_content: Option<String>,
) -> Result<FileEntry, String> {
    core::create_file(&parent_dir, &file_name, initial_content.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
fn rename_item(source_path: String, new_name: String) -> Result<FileEntry, String> {
    core::rename_item(&source_path, &new_name).map_err(|e| e.to_string())
}

#[tauri::command]
fn transfer_items(
    sources: Vec<String>,
    dest_dir: String,
    is_move: bool,
    strategy: Option<ConflictStrategy>,
) -> Result<TransferResult, String> {
    core::transfer_items(&sources, &dest_dir, is_move, strategy.unwrap_or_default())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn transfer_pairs(
    pairs: Vec<TransferredPair>,
    is_move: bool,
    strategy: Option<ConflictStrategy>,
) -> Result<TransferResult, String> {
    core::transfer_pairs(&pairs, is_move, strategy.unwrap_or_default())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn check_undo_create(
    path: String,
    expected_inode: u64,
    expected_dev: u64,
    expected_is_dir: bool,
    expected_size: u64,
    expected_modified_ms: Option<i64>,
) -> Result<CreateUndoCheck, String> {
    core::check_undo_create(
        &path,
        expected_inode,
        expected_dev,
        expected_is_dir,
        expected_size,
        expected_modified_ms,
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn trash_items(paths: Vec<String>, permanent: Option<bool>) -> Result<TrashResult, String> {
    core::trash_items(&paths, permanent.unwrap_or(false)).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_trash() -> Result<Vec<FileEntry>, String> {
    core::list_trash().map_err(|e| e.to_string())
}

#[tauri::command]
fn restore_trash_items(trash_ids: Vec<String>) -> Result<Vec<TransferredPair>, String> {
    core::restore_trash_items(&trash_ids).map_err(|e| e.to_string())
}

#[tauri::command]
fn empty_trash() -> Result<Value, String> {
    core::empty_trash()
        .map(|n| json!({ "deletedCount": n }))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_readonly(path: String, readonly: bool) -> Result<FileEntry, String> {
    core::set_readonly(&path, readonly).map_err(|e| e.to_string())
}

#[tauri::command]
fn preview_file(path: String) -> Result<FilePreview, String> {
    core::preview_file(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_properties(path: String) -> Result<ItemProperties, String> {
    core::get_properties(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn compute_checksums(path: String) -> Result<FileChecksums, String> {
    core::compute_checksums(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn compress_to_zip(sources: Vec<String>, dest_zip: Option<String>) -> Result<FileEntry, String> {
    core::compress_to_zip(&sources, dest_zip.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
fn extract_zip(
    zip_path: String,
    dest_dir: Option<String>,
    strategy: Option<ConflictStrategy>,
) -> Result<ExtractZipResult, String> {
    core::extract_zip(&zip_path, dest_dir.as_deref(), strategy.unwrap_or_default())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn search_files(
    root_path: String,
    query: String,
    recursive: bool,
    include_hidden: bool,
    category_filter: Option<String>,
    max_results: Option<usize>,
) -> Result<Vec<FileEntry>, String> {
    core::search_files(&SearchQuery {
        root_path,
        query,
        recursive,
        include_hidden,
        category_filter,
        max_results,
    })
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_gallery_images() -> Result<Vec<FileEntry>, String> {
    core::list_gallery_images().map_err(|e| e.to_string())
}

#[tauri::command]
fn list_recent_files() -> Result<Vec<FileEntry>, String> {
    core::list_recent_files().map_err(|e| e.to_string())
}

#[tauri::command]
fn open_with_system(path: String) -> Result<Value, String> {
    core::open_with_system(&path)
        .map(|m| json!({ "message": m }))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn reveal_in_finder(path: String) -> Result<Value, String> {
    core::reveal_in_finder(&path)
        .map(|m| json!({ "message": m }))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn list_terminal_apps() -> Vec<TerminalAppInfo> {
    core::list_terminal_apps()
}

#[tauri::command]
fn open_in_terminal(path: String, terminal_app: Option<String>) -> Result<Value, String> {
    core::open_in_terminal(&path, terminal_app.as_deref())
        .map(|m| json!({ "message": m }))
        .map_err(|e| e.to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RevealBatch {
    pub paths: Vec<String>,
    pub select_in_parent: bool,
}

#[derive(Default)]
struct RevealState {
    frontend_ready: Mutex<bool>,
    pending: Mutex<Vec<RevealBatch>>,
    last_dispatched: Mutex<Option<(Instant, Vec<String>)>>,
}

#[tauri::command]
fn set_default_file_viewer(enable: bool) -> Result<Value, String> {
    core::set_default_file_viewer(enable)
        .map(|m| json!({ "message": m }))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_default_file_viewer_status() -> Result<DefaultFileViewerStatus, String> {
    core::get_default_file_viewer_status().map_err(|e| e.to_string())
}

#[tauri::command]
fn take_pending_reveal_paths(state: State<'_, RevealState>) -> Vec<RevealBatch> {
    if let Ok(mut ready) = state.frontend_ready.lock() {
        *ready = true;
    }
    if let Ok(mut queue) = state.pending.lock() {
        std::mem::take(&mut *queue)
    } else {
        Vec::new()
    }
}

pub(crate) fn handle_incoming_reveal(
    app: &AppHandle,
    raw_paths: Vec<String>,
    select_in_parent: bool,
    from_external_apple_event: bool,
) {
    let mut cleaned: Vec<String> = Vec::new();
    for raw in raw_paths {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        let resolved = core::resolve_input_path(trimmed);
        let p_str = resolved.to_string_lossy().to_string();
        if !cleaned.contains(&p_str) {
            cleaned.push(p_str);
        }
    }
    if cleaned.is_empty() {
        return;
    }

    if let Some(state) = app.try_state::<RevealState>() {
        if let Ok(mut last) = state.last_dispatched.lock() {
            if let Some((ts, prev_paths)) = &*last {
                if ts.elapsed() < Duration::from_millis(450) && *prev_paths == cleaned {
                    return;
                }
            }
            *last = Some((Instant::now(), cleaned.clone()));
        }

        // If the user restored macOS Finder as default viewer, an already-running third-party app
        // (such as VS Code) may still hold a cached in-memory NSFileViewer value until it restarts.
        // Forward directly to Finder so "Reveal in Finder" immediately opens Finder without needing a restart.
        #[cfg(target_os = "macos")]
        if from_external_apple_event && !core::is_macexplorer_default_file_viewer() {
            let _ = core::reveal_paths_in_finder(&cleaned);
            return;
        }

        #[cfg(not(target_os = "macos"))]
        let _ = from_external_apple_event;

        if let Some(win) = app.get_webview_window("main") {
            let _ = win.unminimize();
            let _ = win.show();
            let _ = win.set_focus();
        }
        #[cfg(target_os = "macos")]
        macos_ae::activate_app_foreground();

        let batch = RevealBatch {
            paths: cleaned,
            select_in_parent,
        };

        let is_ready = state
            .frontend_ready
            .lock()
            .map(|g| *g)
            .unwrap_or(false);
        if is_ready {
            let _ = app.emit("explorer://reveal-paths", &batch);
        } else if let Ok(mut queue) = state.pending.lock() {
            queue.push(batch);
        }
    }
}

#[cfg(target_os = "macos")]
mod macos_ae {
    use objc2::{
        define_class, msg_send,
        rc::Retained,
        runtime::{AnyClass, AnyObject, Bool, NSObject, NSObjectProtocol},
        sel, MainThreadMarker, MainThreadOnly,
    };
    use objc2_foundation::{NSString, NSURL};
    use std::sync::OnceLock;
    use tauri::AppHandle;

    static GLOBAL_APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();

    define_class!(
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[name = "MacExplorerAppleEventHandler"]
        pub struct AppleEventHandler;

        unsafe impl NSObjectProtocol for AppleEventHandler {}

        impl AppleEventHandler {
            #[unsafe(method(handleRevealAppleEvent:withReplyEvent:))]
            fn handle_reveal_event(&self, event: &AnyObject, _reply: &AnyObject) {
                let mut paths = Vec::new();
                unsafe {
                    // keyDirectObject = '----' = 0x2d2d2d2d
                    let direct: Option<Retained<AnyObject>> =
                        msg_send![event, paramDescriptorForKeyword: 0x2d2d2d2d_u32];
                    if let Some(desc) = direct {
                        extract_descriptor_paths(&desc, &mut paths);
                    }
                }
                if !paths.is_empty() {
                    if let Some(app) = GLOBAL_APP_HANDLE.get() {
                        super::handle_incoming_reveal(app, paths, true, true);
                    }
                }
            }
        }
    );

    unsafe fn extract_descriptor_paths(desc: &AnyObject, out: &mut Vec<String>) {
        let count: isize = msg_send![desc, numberOfItems];
        if count > 0 {
            for idx in 1..=count {
                let item: Option<Retained<AnyObject>> = msg_send![desc, descriptorAtIndex: idx];
                if let Some(sub) = item {
                    extract_descriptor_paths(&sub, out);
                }
            }
            return;
        }

        let file_url: Option<Retained<NSURL>> = msg_send![desc, fileURLValue];
        if let Some(nsurl) = file_url {
            let ns_path: Option<Retained<NSString>> = msg_send![&*nsurl, path];
            if let Some(p) = ns_path {
                let s = p.to_string();
                if !s.is_empty() {
                    out.push(s);
                    return;
                }
            }
        }

        // Fallback coercion to typeFileURL ('furl' = 0x6675726c)
        let coerced: Option<Retained<AnyObject>> =
            msg_send![desc, coerceToDescriptorType: 0x6675726c_u32];
        if let Some(c) = coerced {
            let c_url: Option<Retained<NSURL>> = msg_send![&*c, fileURLValue];
            if let Some(nsurl) = c_url {
                let ns_path: Option<Retained<NSString>> = msg_send![&*nsurl, path];
                if let Some(p) = ns_path {
                    let s = p.to_string();
                    if !s.is_empty() {
                        out.push(s);
                        return;
                    }
                }
            }
        }

        let str_val: Option<Retained<NSString>> = msg_send![desc, stringValue];
        if let Some(ns_str) = str_val {
            let raw = ns_str.to_string();
            if raw.starts_with("file://") {
                if let Ok(u) = url::Url::parse(&raw) {
                    if let Ok(pb) = u.to_file_path() {
                        out.push(pb.to_string_lossy().to_string());
                        return;
                    }
                }
            } else if raw.starts_with('/') {
                out.push(raw);
            }
        }
    }

    pub fn register_reveal_apple_events(app_handle: AppHandle) {
        let _ = GLOBAL_APP_HANDLE.set(app_handle);
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        unsafe {
            let handler: Retained<AppleEventHandler> = msg_send![AppleEventHandler::alloc(mtm), init];
            if let Some(mgr_cls) = AnyClass::get(c"NSAppleEventManager") {
                let mgr: *mut AnyObject = msg_send![mgr_cls, sharedAppleEventManager];
                if !mgr.is_null() {
                    // kAEMiscStandards ('misc' = 0x6d697363) / kAEMakeObjectsVisible ('mvis' = 0x6d766973)
                    let _: () = msg_send![
                        mgr,
                        setEventHandler: &*handler,
                        andSelector: sel!(handleRevealAppleEvent:withReplyEvent:),
                        forEventClass: 0x6d697363_u32,
                        andEventID: 0x6d766973_u32
                    ];
                    // kAEFinderSuite ('fndr' = 0x666e6472) / kAEMakeObjectsVisible ('mvis' = 0x6d766973)
                    let _: () = msg_send![
                        mgr,
                        setEventHandler: &*handler,
                        andSelector: sel!(handleRevealAppleEvent:withReplyEvent:),
                        forEventClass: 0x666e6472_u32,
                        andEventID: 0x6d766973_u32
                    ];
                }
            }
            // Keep singleton alive for the entire process lifetime
            std::mem::forget(handler);
        }
    }

    pub fn activate_app_foreground() {
        unsafe {
            if let Some(app_cls) = AnyClass::get(c"NSApplication") {
                let ns_app: *mut AnyObject = msg_send![app_cls, sharedApplication];
                if !ns_app.is_null() {
                    let _: () = msg_send![ns_app, activateIgnoringOtherApps: Bool::YES];
                }
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(RevealState::default())
        .setup(|app| {
            #[cfg(target_os = "macos")]
            macos_ae::register_reveal_apple_events(app.handle().clone());

            // Capture any CLI file/folder path arguments passed on launch
            let mut cli_paths = Vec::new();
            for arg in std::env::args().skip(1) {
                if arg.starts_with('-') {
                    continue;
                }
                if arg.starts_with("file://") {
                    if let Ok(u) = url::Url::parse(&arg) {
                        if let Ok(pb) = u.to_file_path() {
                            cli_paths.push(pb.to_string_lossy().to_string());
                        }
                    }
                } else {
                    let p = core::resolve_input_path(&arg);
                    if p.exists() || p.symlink_metadata().is_ok() {
                        cli_paths.push(p.to_string_lossy().to_string());
                    }
                }
            }
            if !cli_paths.is_empty() {
                handle_incoming_reveal(app.handle(), cli_paths, false, false);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_system_overview,
            list_drives,
            list_directory,
            list_subfolders,
            stat_entry,
            find_existing_ancestor,
            snapshot_undo_target,
            check_undo_targets,
            undo_copy_batch,
            redo_copy_batch,
            restore_undo_backups,
            create_folder,
            create_file,
            rename_item,
            transfer_items,
            transfer_pairs,
            check_undo_create,
            trash_items,
            list_trash,
            restore_trash_items,
            empty_trash,
            set_readonly,
            preview_file,
            get_properties,
            compute_checksums,
            compress_to_zip,
            extract_zip,
            search_files,
            list_gallery_images,
            list_recent_files,
            open_with_system,
            reveal_in_finder,
            list_terminal_apps,
            open_in_terminal,
            set_default_file_viewer,
            get_default_file_viewer_status,
            take_pending_reveal_paths,
        ])
        .build(tauri::generate_context!())
        .expect("error while building MacExplorer Tauri application");

    app.run(|app_handle, event| {
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        if let tauri::RunEvent::Opened { urls } = event {
            let mut opened_paths = Vec::new();
            for u in urls {
                if u.scheme() == "file" {
                    if let Ok(pb) = u.to_file_path() {
                        opened_paths.push(pb.to_string_lossy().to_string());
                    }
                }
            }
            if !opened_paths.is_empty() {
                handle_incoming_reveal(app_handle, opened_paths, false, true);
            }
        }
        #[cfg(not(any(target_os = "macos", target_os = "ios")))]
        let _ = (app_handle, event);
    });
}
