use macexplorer_core::{
    self as core, BatchUndoCheck, ConflictStrategy, CopyRedoItem, CopyUndoItem, CreateUndoCheck,
    DefaultFileViewerStatus, DirectoryListing, DriveInfo, ExtractZipResult, FileChecksums,
    FileEntry, FilePreview, FsChangeEvent, ItemProperties, RedoCopyBatchResult, SearchQuery,
    SubfolderItem, SystemOverview, TerminalAppInfo, TextDocumentPayload, TransferResult,
    TransferredPair, TrashResult, UndoCopyBatchResult, UndoTargetSnapshot, UpdateCheckResult,
    UpdateInstallResult,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{
    menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu, HELP_SUBMENU_ID, WINDOW_SUBMENU_ID},
    AppHandle, Emitter, Manager, State, Wry,
};

static EXPLICIT_QUIT_IN_PROGRESS: AtomicBool = AtomicBool::new(false);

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
fn read_text_file(path: String) -> Result<TextDocumentPayload, String> {
    core::read_text_file(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_text_file(
    path: String,
    content: String,
    line_ending: Option<String>,
) -> Result<FileEntry, String> {
    core::save_text_file(&path, &content, line_ending.as_deref()).map_err(|e| e.to_string())
}

#[derive(Default)]
struct WatcherState {
    watcher: OnceLock<core::DirectoryWatcher>,
}

#[tauri::command]
fn watch_directories(
    app: AppHandle,
    state: State<'_, WatcherState>,
    paths: Vec<String>,
) -> Result<Value, String> {
    let watcher = state.watcher.get_or_init(|| {
        let app_for_cb = app.clone();
        core::DirectoryWatcher::new(move |changed_paths| {
            let _ = app_for_cb.emit(
                "explorer://fs-changed",
                &FsChangeEvent {
                    paths: changed_paths,
                },
            );
        })
    });
    watcher.set_watched_directories(&paths);
    Ok(json!({ "ok": true }))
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
    last_dispatched: Mutex<Option<(Instant, Vec<String>, bool)>>,
}

use core::is_redundant_parent_dir_batch;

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

pub(crate) fn show_and_focus_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
    #[cfg(target_os = "macos")]
    macos_ae::activate_app_foreground();
    let _ = app.emit("explorer://window-reopened", ());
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
            if let Some((ts, prev_paths, prev_select)) = &*last {
                let elapsed = ts.elapsed();
                if elapsed < Duration::from_millis(450)
                    && *prev_paths == cleaned
                    && *prev_select == select_in_parent
                {
                    return;
                }
                // Never allow a trailing folder-only 'odoc' event to clobber a specific file-selection
                // reveal event for an item inside that exact folder.
                if elapsed < Duration::from_millis(900)
                    && is_redundant_parent_dir_batch(
                        &cleaned,
                        select_in_parent,
                        prev_paths,
                        *prev_select,
                    )
                {
                    return;
                }
            }
            *last = Some((Instant::now(), cleaned.clone(), select_in_parent));
        }

        // If the user restored macOS Finder as default viewer, an already-running third-party app
        // (such as VS Code or Edge) may still hold a cached in-memory NSFileViewer value until it restarts.
        // Forward directly to Finder so reveal/open immediately opens Finder without needing a restart.
        #[cfg(target_os = "macos")]
        if from_external_apple_event && !core::is_macexplorer_default_file_viewer() {
            if !select_in_parent
                && cleaned
                    .iter()
                    .all(|p| std::path::Path::new(p).is_dir())
            {
                let _ = core::open_folders_in_finder(&cleaned);
            } else {
                let _ = core::reveal_paths_in_finder(&cleaned);
            }
            return;
        }

        #[cfg(not(target_os = "macos"))]
        let _ = from_external_apple_event;

        show_and_focus_main_window(app);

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
            // If an earlier cold-launch entry was only the parent directory of this specific
            // file-reveal batch, replace it so startup directly selects the target file.
            if let Some(prev_batch) = queue.last() {
                if is_redundant_parent_dir_batch(
                    &prev_batch.paths,
                    prev_batch.select_in_parent,
                    &batch.paths,
                    batch.select_in_parent,
                ) {
                    queue.pop();
                }
            }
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
    use std::path::Path;
    use std::sync::OnceLock;
    use tauri::AppHandle;

    static GLOBAL_APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();

    const KW_DIRECT_OBJECT: u32 = 0x2d2d_2d2d; // '----' (keyDirectObject)
    const KW_FINDER_SELECTION: u32 = 0x6673_656c; // 'fsel' (keyOldFinderItems)
    const KW_PROP_DATA: u32 = 0x7072_6474; // 'prdt' (keyAEPropData)
    const KW_KEY_DATA: u32 = 0x7365_6c64; // 'seld' (keyAEKeyData)
    const KW_CONTAINER: u32 = 0x6672_6f6d; // 'from' (keyAEContainer)
    const KW_AE_DATA: u32 = 0x6461_7461; // 'data' (keyAEData)

    const DESC_AE_LIST: u32 = 0x6c69_7374; // 'list' (typeAEList)
    const DESC_OBJ_SPECIFIER: u32 = 0x6f62_6a20; // 'obj ' (typeObjectSpecifier)
    const DESC_FILE_URL: u32 = 0x6675_726c; // 'furl' (typeFileURL)
    const DESC_BOOKMARK: u32 = 0x626d_726b; // 'bmrk' (typeBookmarkData)

    define_class!(
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[name = "MacExplorerAppleEventHandler"]
        pub struct AppleEventHandler;

        unsafe impl NSObjectProtocol for AppleEventHandler {}

        impl AppleEventHandler {
            #[unsafe(method(handleRevealAppleEvent:withReplyEvent:))]
            fn handle_reveal_event(&self, event: &AnyObject, _reply: &AnyObject) {
                let paths = unsafe { extract_paths_from_apple_event(event) };
                if !paths.is_empty() {
                    if let Some(app) = GLOBAL_APP_HANDLE.get() {
                        super::handle_incoming_reveal(app, paths, true, true);
                    }
                }
            }
        }
    );

    fn push_unique_path(out: &mut Vec<String>, candidate: String) {
        let trimmed = candidate.trim();
        if !trimmed.is_empty() && !out.iter().any(|p| p == trimmed) {
            out.push(trimmed.to_string());
        }
    }

    unsafe fn try_extract_single_url_or_path(desc: &AnyObject) -> Option<String> {
        let file_url: Option<Retained<NSURL>> = msg_send![desc, fileURLValue];
        if let Some(nsurl) = file_url {
            let ns_path: Option<Retained<NSString>> = msg_send![&*nsurl, path];
            if let Some(p) = ns_path {
                let s = p.to_string();
                if !s.is_empty() {
                    return Some(s);
                }
            }
        }

        // Resolve bookmark data ('bmrk') explicitly if direct fileURLValue returned nil
        let desc_type: u32 = msg_send![desc, descriptorType];
        if desc_type == DESC_BOOKMARK {
            let raw_data: Option<Retained<AnyObject>> = msg_send![desc, data];
            if let Some(nsdata) = raw_data {
                if let Some(url_cls) = AnyClass::get(c"NSURL") {
                    // NSURLBookmarkResolutionWithoutUI (1<<8) | NSURLBookmarkResolutionWithoutMounting (1<<9)
                    let opts: usize = (1usize << 8) | (1usize << 9);
                    let null_url: *const AnyObject = std::ptr::null();
                    let null_stale: *mut Bool = std::ptr::null_mut();
                    let null_err: *mut *mut AnyObject = std::ptr::null_mut();
                    let resolved_url: Option<Retained<NSURL>> = msg_send![
                        url_cls,
                        URLByResolvingBookmarkData: &*nsdata,
                        options: opts,
                        relativeToURL: null_url,
                        bookmarkDataIsStale: null_stale,
                        error: null_err
                    ];
                    if let Some(nsurl) = resolved_url {
                        let ns_path: Option<Retained<NSString>> = msg_send![&*nsurl, path];
                        if let Some(p) = ns_path {
                            let s = p.to_string();
                            if !s.is_empty() {
                                return Some(s);
                            }
                        }
                    }
                }
            }
        }

        // Coerce descriptor (e.g. alias, FSRef, bookmark, object specifier) to typeFileURL ('furl')
        let coerced: Option<Retained<AnyObject>> =
            msg_send![desc, coerceToDescriptorType: DESC_FILE_URL];
        if let Some(c) = coerced {
            let c_url: Option<Retained<NSURL>> = msg_send![&*c, fileURLValue];
            if let Some(nsurl) = c_url {
                let ns_path: Option<Retained<NSString>> = msg_send![&*nsurl, path];
                if let Some(p) = ns_path {
                    let s = p.to_string();
                    if !s.is_empty() {
                        return Some(s);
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
                        return Some(pb.to_string_lossy().to_string());
                    }
                }
            } else if raw.starts_with('/') {
                return Some(raw);
            }
        }

        None
    }

    unsafe fn extract_descriptor_paths(desc: &AnyObject, out: &mut Vec<String>) {
        let desc_type: u32 = msg_send![desc, descriptorType];

        // 1. AEList ('list'): iterate all list items in order
        if desc_type == DESC_AE_LIST {
            let count: isize = msg_send![desc, numberOfItems];
            for idx in 1..=count {
                let item: Option<Retained<AnyObject>> = msg_send![desc, descriptorAtIndex: idx];
                if let Some(sub) = item {
                    extract_descriptor_paths(&sub, out);
                }
            }
            return;
        }

        // 2. Try resolving descriptor directly as a file URL / bookmark / alias / POSIX path first
        if let Some(single) = try_extract_single_url_or_path(desc) {
            push_unique_path(out, single);
            return;
        }

        // 3. Object Specifier ('obj '): e.g. `file "foo.html" of folder "file:///Users/hans/Downloads/"`
        //    Note: In NSAppleEventDescriptor, object specifiers have `numberOfItems > 0` because they are
        //    record-like (`want`, `from`, `form`, `seld`). Reconstruct `container / name` cleanly!
        let is_record: Bool = msg_send![desc, isRecordDescriptor];
        if desc_type == DESC_OBJ_SPECIFIER || is_record.as_bool() {
            let mut sel_paths = Vec::new();
            let fsel_desc: Option<Retained<AnyObject>> =
                msg_send![desc, descriptorForKeyword: KW_FINDER_SELECTION];
            if let Some(fsel) = fsel_desc {
                extract_descriptor_paths(&fsel, &mut sel_paths);
            }
            if !sel_paths.is_empty() {
                for p in sel_paths {
                    push_unique_path(out, p);
                }
                return;
            }

            let from_desc: Option<Retained<AnyObject>> =
                msg_send![desc, descriptorForKeyword: KW_CONTAINER];
            let seld_desc: Option<Retained<AnyObject>> =
                msg_send![desc, descriptorForKeyword: KW_KEY_DATA];

            let mut container_paths = Vec::new();
            if let Some(f) = from_desc {
                extract_descriptor_paths(&f, &mut container_paths);
            }

            if let Some(s) = seld_desc {
                let before = out.len();
                extract_descriptor_paths(&s, out);
                if out.len() > before {
                    return;
                }
                // Relative child name inside `seld` paired with parent folder in `from`
                let child_str: Option<Retained<NSString>> = msg_send![&*s, stringValue];
                if let Some(ns_child) = child_str {
                    let name = ns_child.to_string();
                    let trimmed = name.trim();
                    if !trimmed.is_empty() && !trimmed.starts_with('/') {
                        if let Some(base_dir) = container_paths.first() {
                            let joined = Path::new(base_dir).join(trimmed);
                            push_unique_path(out, joined.to_string_lossy().to_string());
                            return;
                        }
                    }
                }
            }

            if !container_paths.is_empty() {
                for cp in container_paths {
                    push_unique_path(out, cp);
                }
                return;
            }

            let count: isize = msg_send![desc, numberOfItems];
            for idx in 1..=count {
                let item: Option<Retained<AnyObject>> = msg_send![desc, descriptorAtIndex: idx];
                if let Some(sub) = item {
                    extract_descriptor_paths(&sub, out);
                }
            }
        }
    }

    unsafe fn extract_paths_from_apple_event(event: &AnyObject) -> Vec<String> {
        let mut selection_paths = Vec::new();

        // 1. Check explicit selection parameters ('fsel', 'prdt', 'seld', 'data') first so when an
        //    event specifies both a root folder in '----' and target file(s) in 'fsel', we select the file(s).
        for kw in [KW_FINDER_SELECTION, KW_KEY_DATA, KW_AE_DATA] {
            let param: Option<Retained<AnyObject>> = msg_send![event, paramDescriptorForKeyword: kw];
            if let Some(desc) = param {
                extract_descriptor_paths(&desc, &mut selection_paths);
            }
        }

        let prdt: Option<Retained<AnyObject>> =
            msg_send![event, paramDescriptorForKeyword: KW_PROP_DATA];
        if let Some(prdt_desc) = prdt {
            let nested_fsel: Option<Retained<AnyObject>> =
                msg_send![&*prdt_desc, paramDescriptorForKeyword: KW_FINDER_SELECTION];
            if let Some(nf) = nested_fsel {
                extract_descriptor_paths(&nf, &mut selection_paths);
            }
            let nested_direct: Option<Retained<AnyObject>> =
                msg_send![&*prdt_desc, paramDescriptorForKeyword: KW_DIRECT_OBJECT];
            if let Some(nd) = nested_direct {
                extract_descriptor_paths(&nd, &mut selection_paths);
            }
            if selection_paths.is_empty() {
                extract_descriptor_paths(&prdt_desc, &mut selection_paths);
            }
        }

        if !selection_paths.is_empty() {
            return selection_paths;
        }

        // 2. Standard keyDirectObject ('----')
        let mut direct_paths = Vec::new();
        let direct: Option<Retained<AnyObject>> =
            msg_send![event, paramDescriptorForKeyword: KW_DIRECT_OBJECT];
        if let Some(desc) = direct {
            extract_descriptor_paths(&desc, &mut direct_paths);
        }
        direct_paths
    }

    /// Inspects the live AppleEvent during `tauri::RunEvent::Opened` (`'aevt'/'odoc'`) in case
    /// `NSWorkspace` passed a root folder in `urls` (`'----'`) while attaching the target file(s)
    /// to select in `'fsel'` or `'prdt'`.
    pub fn refine_opened_paths_from_current_event(opened_paths: Vec<String>) -> (Vec<String>, bool) {
        unsafe {
            let Some(mgr_cls) = AnyClass::get(c"NSAppleEventManager") else {
                return (opened_paths, false);
            };
            let mgr: *mut AnyObject = msg_send![mgr_cls, sharedAppleEventManager];
            if mgr.is_null() {
                return (opened_paths, false);
            }
            let curr_ev: Option<Retained<AnyObject>> = msg_send![mgr, currentAppleEvent];
            let Some(ev) = curr_ev else {
                return (opened_paths, false);
            };

            let mut explicit_sel = Vec::new();
            for kw in [KW_FINDER_SELECTION, KW_KEY_DATA, KW_AE_DATA] {
                let param: Option<Retained<AnyObject>> =
                    msg_send![&*ev, paramDescriptorForKeyword: kw];
                if let Some(desc) = param {
                    extract_descriptor_paths(&desc, &mut explicit_sel);
                }
            }
            let prdt: Option<Retained<AnyObject>> =
                msg_send![&*ev, paramDescriptorForKeyword: KW_PROP_DATA];
            if let Some(prdt_desc) = prdt {
                let nested_fsel: Option<Retained<AnyObject>> =
                    msg_send![&*prdt_desc, paramDescriptorForKeyword: KW_FINDER_SELECTION];
                if let Some(nf) = nested_fsel {
                    extract_descriptor_paths(&nf, &mut explicit_sel);
                }
                let nested_direct: Option<Retained<AnyObject>> =
                    msg_send![&*prdt_desc, paramDescriptorForKeyword: KW_DIRECT_OBJECT];
                if let Some(nd) = nested_direct {
                    extract_descriptor_paths(&nd, &mut explicit_sel);
                }
            }

            if !explicit_sel.is_empty() {
                // If explicit_sel contains relative names and opened_paths[0] is their directory, join them
                let resolved: Vec<String> = explicit_sel
                    .into_iter()
                    .map(|p| {
                        if p.starts_with('/') {
                            p
                        } else if let Some(base) = opened_paths.first() {
                            Path::new(base).join(&p).to_string_lossy().to_string()
                        } else {
                            p
                        }
                    })
                    .collect();
                return (resolved, true);
            }

            // Also check if any of the opened_paths themselves are files (or bundles): when MacExplorer
            // is invoked as NSFileViewer via 'aevt'/'odoc' for a file, it should always select the file
            // in its parent folder.
            let any_non_dir = opened_paths
                .iter()
                .any(|p| !Path::new(p).is_dir() || p.to_ascii_lowercase().ends_with(".app"));
            (opened_paths, any_non_dir)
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
                    // Cover all reveal & select AppleEvents sent by NSWorkspace, Chromium/Edge, Electron, and Finder suites:
                    // Classes: 'misc' (0x6d697363), 'fndr' (0x666e6472), 'FNDR' (0x464e4452)
                    // IDs:     'mvis' (0x6d766973), 'slct' (0x736c6374), 'selo' (0x73656c6f)
                    let event_pairs: &[(u32, u32)] = &[
                        (0x6d697363, 0x6d766973), // 'misc' / 'mvis' (kAEMiscStandards / kAEMakeObjectsVisible)
                        (0x6d697363, 0x736c6374), // 'misc' / 'slct' (kAEMiscStandards / kAESelect)
                        (0x666e6472, 0x6d766973), // 'fndr' / 'mvis' (kAEFinderSuite / kAEMakeObjectsVisible)
                        (0x666e6472, 0x736c6374), // 'fndr' / 'slct' (kAEFinderSuite / kAESelect)
                        (0x666e6472, 0x73656c6f), // 'fndr' / 'selo' (kAEFinderSuite / select-open)
                        (0x464e4452, 0x6d766973), // 'FNDR' / 'mvis' (kAEFinderEvents / kAEMakeObjectsVisible)
                        (0x464e4452, 0x736c6374), // 'FNDR' / 'slct' (kAEFinderEvents / kAESelect)
                        (0x464e4452, 0x73656c6f), // 'FNDR' / 'selo' (kAEFinderEvents / select-open)
                    ];
                    for &(ev_class, ev_id) in event_pairs {
                        let _: () = msg_send![
                            mgr,
                            setEventHandler: &*handler,
                            andSelector: sel!(handleRevealAppleEvent:withReplyEvent:),
                            forEventClass: ev_class,
                            andEventID: ev_id
                        ];
                    }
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

#[derive(Default)]
struct MenuLocaleState {
    check_updates_app: Mutex<Option<MenuItem<Wry>>>,
    open_settings_app: Mutex<Option<MenuItem<Wry>>>,
    check_updates_help: Mutex<Option<MenuItem<Wry>>>,
    open_releases_help: Mutex<Option<MenuItem<Wry>>>,
    show_window_file: Mutex<Option<MenuItem<Wry>>>,
    close_tab_file: Mutex<Option<MenuItem<Wry>>>,
    close_window_file: Mutex<Option<MenuItem<Wry>>>,
}

fn localized_menu_labels(
    lang: &str,
) -> (
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
) {
    match lang {
        "zh-CN" => (
            "检查更新…",
            "设置…",
            "前往 GitHub Releases 下载页…",
            "显示主窗口",
            "关闭标签页",
            "关闭窗口",
        ),
        "zh-TW" => (
            "檢查更新…",
            "設定…",
            "前往 GitHub Releases 下載頁…",
            "顯示主視窗",
            "關閉分頁",
            "關閉視窗",
        ),
        "ja-JP" => (
            "アップデートを確認…",
            "設定…",
            "GitHub Releases ページを開く…",
            "メインウィンドウを表示",
            "タブを閉じる",
            "ウィンドウを閉じる",
        ),
        "ko-KR" => (
            "업데이트 확인…",
            "설정…",
            "GitHub Releases 페이지 열기…",
            "메인 창 표시",
            "탭 닫기",
            "창 닫기",
        ),
        "de-DE" => (
            "Nach Updates suchen…",
            "Einstellungen…",
            "GitHub Releases öffnen…",
            "Hauptfenster anzeigen",
            "Tab schließen",
            "Fenster schließen",
        ),
        "fr-FR" => (
            "Rechercher des mises à jour…",
            "Paramètres…",
            "Ouvrir GitHub Releases…",
            "Afficher la fenêtre principale",
            "Fermer l’onglet",
            "Fermer la fenêtre",
        ),
        "es-ES" => (
            "Buscar actualizaciones…",
            "Configuración…",
            "Abrir GitHub Releases…",
            "Mostrar ventana principal",
            "Cerrar pestaña",
            "Cerrar ventana",
        ),
        _ => (
            "Check for Updates…",
            "Settings…",
            "Open GitHub Releases Page…",
            "Show Main Window",
            "Close Tab",
            "Close Window",
        ),
    }
}

#[tauri::command]
fn sync_menu_language(state: State<'_, MenuLocaleState>, language: String) -> Result<Value, String> {
    let (chk_label, settings_label, rel_label, show_win_label, close_tab_label, close_win_label) =
        localized_menu_labels(&language);
    if let Ok(guard) = state.check_updates_app.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_text(chk_label);
        }
    }
    if let Ok(guard) = state.open_settings_app.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_text(settings_label);
        }
    }
    if let Ok(guard) = state.check_updates_help.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_text(chk_label);
        }
    }
    if let Ok(guard) = state.open_releases_help.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_text(rel_label);
        }
    }
    if let Ok(guard) = state.show_window_file.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_text(show_win_label);
        }
    }
    if let Ok(guard) = state.close_tab_file.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_text(close_tab_label);
        }
    }
    if let Ok(guard) = state.close_window_file.lock() {
        if let Some(item) = guard.as_ref() {
            let _ = item.set_text(close_win_label);
        }
    }
    Ok(json!({ "ok": true }))
}

#[tauri::command]
fn open_external_url(url: String) -> Result<Value, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Only http/https URLs are supported".to_string());
    }
    #[cfg(target_os = "macos")]
    std::process::Command::new("/usr/bin/open")
        .arg(&url)
        .spawn()
        .map_err(|e| e.to_string())?;
    #[cfg(not(target_os = "macos"))]
    std::process::Command::new("xdg-open")
        .arg(&url)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(json!({ "ok": true }))
}

#[tauri::command]
async fn check_github_update() -> Result<UpdateCheckResult, String> {
    tauri::async_runtime::spawn_blocking(core::check_github_update)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn install_github_update(
    app: AppHandle,
    asset_name: String,
    asset_url: String,
    asset_size: Option<u64>,
    sha256sums_url: Option<String>,
    target_version: String,
) -> Result<UpdateInstallResult, String> {
    let app_for_progress = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        core::download_and_install_update(
            &asset_name,
            &asset_url,
            asset_size,
            sha256sums_url.as_deref(),
            &target_version,
            |prog| {
                let _ = app_for_progress.emit("explorer://update-progress", &prog);
            },
        )
    })
    .await
    .map_err(|e| e.to_string())??;

    if res.action == "relaunching" {
        EXPLICIT_QUIT_IN_PROGRESS.store(true, Ordering::SeqCst);
        let app_for_exit = app.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(650));
            app_for_exit.exit(0);
        });
    }

    Ok(res)
}

#[tauri::command]
fn start_native_file_drag(app: AppHandle, paths: Vec<String>) -> Result<Value, String> {
    #[cfg(target_os = "macos")]
    {
        let Some(win) = app.get_webview_window("main") else {
            return Err("Main window not found".to_string());
        };
        macos_drag::begin_file_drag(app, &win, paths)?;
        return Ok(json!({ "started": true }));
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, paths);
        Ok(json!({ "started": false }))
    }
}

#[tauri::command]
fn hide_main_window(app: AppHandle) -> Result<Value, String> {
    if let Some(win) = app.get_webview_window("main") {
        #[cfg(target_os = "macos")]
        let _ = macos_quicklook::close_if_visible(&win);

        if win.is_fullscreen().unwrap_or(false) {
            let _ = win.set_fullscreen(false);
            let win_clone = win.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(420));
                let _ = win_clone.hide();
            });
        } else {
            let _ = win.hide();
        }
    }
    Ok(json!({ "ok": true }))
}

#[tauri::command]
fn show_main_window(app: AppHandle) -> Result<Value, String> {
    show_and_focus_main_window(&app);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
fn minimize_main_window(app: AppHandle) -> Result<Value, String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.minimize();
    }
    Ok(json!({ "ok": true }))
}

#[tauri::command]
fn toggle_maximize_main_window(app: AppHandle) -> Result<Value, String> {
    if let Some(win) = app.get_webview_window("main") {
        if win.is_maximized().unwrap_or(false) {
            let _ = win.unmaximize();
        } else {
            let _ = win.maximize();
        }
    }
    Ok(json!({ "ok": true }))
}

#[tauri::command]
fn quit_application(app: AppHandle) -> Result<Value, String> {
    EXPLICIT_QUIT_IN_PROGRESS.store(true, Ordering::SeqCst);
    app.exit(0);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
fn toggle_quick_look(app: AppHandle, paths: Vec<String>) -> Result<Value, String> {
    #[cfg(target_os = "macos")]
    {
        let Some(win) = app.get_webview_window("main") else {
            return Err("Main window not found".to_string());
        };
        macos_quicklook::toggle(app, &win, paths)?;
        return Ok(json!({ "supported": true }));
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, paths);
        Ok(json!({ "supported": false }))
    }
}

#[tauri::command]
fn sync_quick_look(app: AppHandle, paths: Vec<String>) -> Result<Value, String> {
    #[cfg(target_os = "macos")]
    {
        let Some(win) = app.get_webview_window("main") else {
            return Ok(json!({ "supported": true }));
        };
        macos_quicklook::sync_if_visible(app, &win, paths)?;
        return Ok(json!({ "supported": true }));
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, paths);
        Ok(json!({ "supported": false }))
    }
}

#[cfg(target_os = "macos")]
mod macos_quicklook {
    use super::core;
    use objc2::{
        define_class, msg_send,
        rc::Retained,
        runtime::{AnyClass, AnyObject, Bool},
        MainThreadMarker, MainThreadOnly,
    };
    use objc2_app_kit::{NSEvent, NSEventType, NSResponder, NSView, NSWindow};
    use objc2_foundation::{NSBundle, NSString, NSURL};
    use serde_json::json;
    use std::cell::{Cell, RefCell};
    use std::sync::OnceLock;
    use tauri::{AppHandle, Emitter, WebviewWindow};

    static QL_APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();

    thread_local! {
        static QUICKLOOK_URLS: RefCell<Vec<Retained<NSURL>>> = const { RefCell::new(Vec::new()) };
        static QUICKLOOK_PREV_URLS: RefCell<Vec<Retained<NSURL>>> = const { RefCell::new(Vec::new()) };
        static QUICKLOOK_RESPONDER: RefCell<Option<Retained<QuickLookResponder>>> = const { RefCell::new(None) };
        static QUICKLOOK_WINDOW_ADDR: Cell<usize> = const { Cell::new(0) };
    }

    define_class!(
        #[unsafe(super(NSResponder))]
        #[thread_kind = MainThreadOnly]
        #[name = "MacExplorerQuickLookResponder"]
        pub struct QuickLookResponder;

        #[allow(non_snake_case)]
        impl QuickLookResponder {
            #[unsafe(method(acceptsPreviewPanelControl:))]
            fn acceptsPreviewPanelControl(&self, _panel: &AnyObject) -> Bool {
                Bool::YES
            }

            #[unsafe(method(beginPreviewPanelControl:))]
            fn beginPreviewPanelControl(&self, panel: &AnyObject) {
                unsafe {
                    let _: () = msg_send![panel, setDataSource: self];
                    let _: () = msg_send![panel, setDelegate: self];
                    let _: () = msg_send![panel, reloadData];
                }
            }

            #[unsafe(method(endPreviewPanelControl:))]
            fn endPreviewPanelControl(&self, panel: &AnyObject) {
                unsafe {
                    let null_obj: *const AnyObject = std::ptr::null();
                    let _: () = msg_send![panel, setDataSource: null_obj];
                    let _: () = msg_send![panel, setDelegate: null_obj];
                }
            }

            #[unsafe(method(numberOfPreviewItemsInPreviewPanel:))]
            fn numberOfPreviewItemsInPreviewPanel(&self, _panel: &AnyObject) -> isize {
                QUICKLOOK_URLS.with(|slot| slot.borrow().len() as isize)
            }

            #[unsafe(method(previewPanel:previewItemAtIndex:))]
            fn previewPanel_previewItemAtIndex(
                &self,
                _panel: &AnyObject,
                index: isize,
            ) -> *mut AnyObject {
                QUICKLOOK_URLS.with(|slot| {
                    let urls = slot.borrow();
                    if index >= 0 && (index as usize) < urls.len() {
                        Retained::as_ptr(&urls[index as usize]) as *mut AnyObject
                    } else {
                        std::ptr::null_mut()
                    }
                })
            }

            #[unsafe(method(previewPanel:handleEvent:))]
            fn previewPanel_handleEvent(&self, _panel: &AnyObject, event: &NSEvent) -> Bool {
                if event.r#type() == NSEventType::KeyDown {
                    let key_code = event.keyCode();
                    let count = QUICKLOOK_URLS.with(|slot| slot.borrow().len());
                    // UpArrow (126) / DownArrow (125), plus Left (123) / Right (124) when single-item
                    if key_code == 125 || (count <= 1 && key_code == 124) {
                        if let Some(app) = QL_APP_HANDLE.get() {
                            let _ = app.emit("explorer://quicklook-step", json!({ "delta": 1 }));
                        }
                        return Bool::YES;
                    }
                    if key_code == 126 || (count <= 1 && key_code == 123) {
                        if let Some(app) = QL_APP_HANDLE.get() {
                            let _ = app.emit("explorer://quicklook-step", json!({ "delta": -1 }));
                        }
                        return Bool::YES;
                    }
                }
                Bool::NO
            }
        }
    );

    impl QuickLookResponder {
        fn new(mtm: MainThreadMarker) -> Retained<Self> {
            let obj = mtm.alloc::<QuickLookResponder>().set_ivars(());
            unsafe { msg_send![super(obj), init] }
        }
    }

    fn resolve_valid_paths(raw_paths: Vec<String>) -> Vec<String> {
        let mut out = Vec::with_capacity(raw_paths.len());
        for raw in raw_paths {
            if raw.starts_with("explorer://") {
                continue;
            }
            let p = core::resolve_input_path(&raw);
            if p.exists() || p.symlink_metadata().is_ok() {
                out.push(p.to_string_lossy().to_string());
            }
        }
        out
    }

    unsafe fn get_ql_preview_panel_class() -> Option<&'static AnyClass> {
        if let Some(cls) = AnyClass::get(c"QLPreviewPanel") {
            return Some(cls);
        }
        for fw_path in [
            "/System/Library/Frameworks/QuickLookUI.framework",
            "/System/Library/Frameworks/Quartz.framework/Frameworks/QuickLookUI.framework",
            "/System/Library/Frameworks/Quartz.framework",
        ] {
            let ns_path = NSString::from_str(fw_path);
            if let Some(bundle) = NSBundle::bundleWithPath(&ns_path) {
                let _ = bundle.load();
            }
            if let Some(cls) = AnyClass::get(c"QLPreviewPanel") {
                return Some(cls);
            }
        }
        None
    }

    unsafe fn ensure_responder_installed(
        mtm: MainThreadMarker,
        ns_window: &NSWindow,
    ) -> Retained<QuickLookResponder> {
        let responder = QUICKLOOK_RESPONDER.with(|slot| {
            let mut borrow = slot.borrow_mut();
            if let Some(existing) = borrow.as_ref() {
                existing.clone()
            } else {
                let created = QuickLookResponder::new(mtm);
                *borrow = Some(created.clone());
                created
            }
        });

        let win_addr = (ns_window as *const NSWindow) as usize;
        if QUICKLOOK_WINDOW_ADDR.get() != win_addr {
            let old_next = ns_window.nextResponder();
            responder.setNextResponder(old_next.as_deref());
            ns_window.setNextResponder(Some(&*responder));
            QUICKLOOK_WINDOW_ADDR.set(win_addr);
        }

        responder
    }

    fn store_urls(resolved_paths: &[String]) {
        let mut urls = Vec::with_capacity(resolved_paths.len());
        for p in resolved_paths {
            let ns_p = NSString::from_str(p);
            urls.push(NSURL::fileURLWithPath(&ns_p));
        }
        QUICKLOOK_URLS.with(|slot| {
            let old = std::mem::replace(&mut *slot.borrow_mut(), urls);
            QUICKLOOK_PREV_URLS.with(|prev| {
                *prev.borrow_mut() = old;
            });
        });
    }

    pub fn toggle(
        app: AppHandle,
        win: &WebviewWindow,
        raw_paths: Vec<String>,
    ) -> Result<(), String> {
        let _ = QL_APP_HANDLE.set(app);
        let resolved = resolve_valid_paths(raw_paths);

        win.with_webview(move |wv| {
            let Some(mtm) = MainThreadMarker::new() else {
                return;
            };
            unsafe {
                let Some(ql_cls) = get_ql_preview_panel_class() else {
                    return;
                };
                let exists: Bool = msg_send![ql_cls, sharedPreviewPanelExists];
                if exists.as_bool() {
                    let panel: *mut AnyObject = msg_send![ql_cls, sharedPreviewPanel];
                    if !panel.is_null() {
                        let visible: Bool = msg_send![panel, isVisible];
                        if visible.as_bool() {
                            let null_obj: *const AnyObject = std::ptr::null();
                            let _: () = msg_send![panel, orderOut: null_obj];
                            return;
                        }
                    }
                }

                if resolved.is_empty() {
                    return;
                }

                let view_ptr = wv.inner() as *mut NSView;
                if view_ptr.is_null() {
                    return;
                }
                let ns_view = &*view_ptr;
                let Some(ns_window) = ns_view.window() else {
                    return;
                };

                let responder = ensure_responder_installed(mtm, &ns_window);
                store_urls(&resolved);

                let panel: *mut AnyObject = msg_send![ql_cls, sharedPreviewPanel];
                if panel.is_null() {
                    return;
                }
                let null_obj: *const AnyObject = std::ptr::null();
                let _: () = msg_send![panel, updateController];
                let _: () = msg_send![panel, setDataSource: &*responder];
                let _: () = msg_send![panel, setDelegate: &*responder];
                let _: () = msg_send![panel, makeKeyAndOrderFront: null_obj];
                let _: () = msg_send![panel, reloadData];
                let _: () = msg_send![panel, setCurrentPreviewItemIndex: 0isize];
            }
        })
        .map_err(|e| e.to_string())
    }

    pub fn sync_if_visible(
        app: AppHandle,
        win: &WebviewWindow,
        raw_paths: Vec<String>,
    ) -> Result<(), String> {
        let _ = QL_APP_HANDLE.set(app);
        let resolved = resolve_valid_paths(raw_paths);

        win.with_webview(move |wv| {
            let Some(mtm) = MainThreadMarker::new() else {
                return;
            };
            unsafe {
                let Some(ql_cls) = AnyClass::get(c"QLPreviewPanel") else {
                    return;
                };
                let exists: Bool = msg_send![ql_cls, sharedPreviewPanelExists];
                if !exists.as_bool() {
                    return;
                }
                let panel: *mut AnyObject = msg_send![ql_cls, sharedPreviewPanel];
                if panel.is_null() {
                    return;
                }
                let visible: Bool = msg_send![panel, isVisible];
                if !visible.as_bool() {
                    return;
                }

                let view_ptr = wv.inner() as *mut NSView;
                if !view_ptr.is_null() {
                    if let Some(ns_window) = (&*view_ptr).window() {
                        let responder = ensure_responder_installed(mtm, &ns_window);
                        let _: () = msg_send![panel, setDataSource: &*responder];
                        let _: () = msg_send![panel, setDelegate: &*responder];
                    }
                }

                store_urls(&resolved);
                let _: () = msg_send![panel, reloadData];
                if !resolved.is_empty() {
                    let _: () = msg_send![panel, setCurrentPreviewItemIndex: 0isize];
                }
            }
        })
        .map_err(|e| e.to_string())
    }

    pub fn close_if_visible(win: &WebviewWindow) -> Result<(), String> {
        win.with_webview(move |_wv| {
            let Some(_mtm) = MainThreadMarker::new() else {
                return;
            };
            unsafe {
                let Some(ql_cls) = AnyClass::get(c"QLPreviewPanel") else {
                    return;
                };
                let exists: Bool = msg_send![ql_cls, sharedPreviewPanelExists];
                if !exists.as_bool() {
                    return;
                }
                let panel: *mut AnyObject = msg_send![ql_cls, sharedPreviewPanel];
                if !panel.is_null() {
                    let visible: Bool = msg_send![panel, isVisible];
                    if visible.as_bool() {
                        let null_obj: *const AnyObject = std::ptr::null();
                        let _: () = msg_send![panel, orderOut: null_obj];
                    }
                }
            }
        })
        .map_err(|e| e.to_string())
    }
}

#[cfg(target_os = "macos")]
mod macos_drag {
    use super::core;
    use objc2::{
        define_class, msg_send,
        rc::Retained,
        runtime::{NSObject, NSObjectProtocol, ProtocolObject},
        AllocAnyThread, DeclaredClass, MainThreadMarker, MainThreadOnly,
    };
    use objc2_app_kit::{
        NSDragOperation, NSDraggingContext, NSDraggingItem, NSDraggingSession, NSDraggingSource,
        NSEvent, NSEventType, NSView, NSWorkspace,
    };
    use objc2_foundation::{NSArray, NSPoint, NSProcessInfo, NSRect, NSSize, NSString, NSURL};
    use serde_json::json;
    use std::cell::{Cell, RefCell};
    use std::sync::OnceLock;
    use tauri::{AppHandle, Emitter, WebviewWindow};

    static DRAG_APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();

    thread_local! {
        static ACTIVE_DRAG_SOURCE: RefCell<Option<Retained<DraggingSource>>> = const { RefCell::new(None) };
    }

    pub struct DragSourceIvars {
        view_ptr: Cell<*mut NSView>,
    }

    define_class!(
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[name = "MacExplorerDraggingSource"]
        #[ivars = DragSourceIvars]
        pub struct DraggingSource;

        unsafe impl NSObjectProtocol for DraggingSource {}

        #[allow(non_snake_case)]
        unsafe impl NSDraggingSource for DraggingSource {
            #[unsafe(method(draggingSession:sourceOperationMaskForDraggingContext:))]
            fn draggingSession_sourceOperationMaskForDraggingContext(
                &self,
                _session: &NSDraggingSession,
                context: NSDraggingContext,
            ) -> NSDragOperation {
                if context == NSDraggingContext::OutsideApplication {
                    NSDragOperation::Copy
                        | NSDragOperation::Link
                        | NSDragOperation::Generic
                        | NSDragOperation::Move
                        | NSDragOperation::Delete
                } else {
                    NSDragOperation::Copy | NSDragOperation::Move
                }
            }

            #[unsafe(method(draggingSession:endedAtPoint:operation:))]
            fn draggingSession_endedAtPoint_operation(
                &self,
                _session: &NSDraggingSession,
                _screen_point: NSPoint,
                operation: NSDragOperation,
            ) {
                let raw_view = self.ivars().view_ptr.get();
                if !raw_view.is_null() {
                    unsafe {
                        let ns_view = &*raw_view;
                        if let Some(ns_win) = ns_view.window() {
                            let loc = ns_win.mouseLocationOutsideOfEventStream();
                            if let Some(up_ev) = NSEvent::mouseEventWithType_location_modifierFlags_timestamp_windowNumber_context_eventNumber_clickCount_pressure(
                                NSEventType::LeftMouseUp,
                                loc,
                                NSEvent::modifierFlags_class(),
                                NSProcessInfo::processInfo().systemUptime(),
                                ns_win.windowNumber(),
                                None,
                                0,
                                0,
                                0.0,
                            ) {
                                ns_view.mouseUp(&up_ev);
                            }
                        }
                    }
                }
                if let Some(app) = DRAG_APP_HANDLE.get() {
                    let _ = app.emit(
                        "explorer://native-drag-ended",
                        json!({ "operation": operation.0 }),
                    );
                }
            }
        }
    );

    impl DraggingSource {
        fn new(mtm: MainThreadMarker, view_ptr: *mut NSView) -> Retained<Self> {
            let obj = mtm
                .alloc::<DraggingSource>()
                .set_ivars(DragSourceIvars {
                    view_ptr: Cell::new(view_ptr),
                });
            unsafe { msg_send![super(obj), init] }
        }
    }

    pub fn begin_file_drag(
        app: AppHandle,
        win: &WebviewWindow,
        raw_paths: Vec<String>,
    ) -> Result<(), String> {
        let _ = DRAG_APP_HANDLE.set(app);
        let mut resolved_paths = Vec::new();
        for raw in raw_paths {
            let p = core::resolve_input_path(&raw);
            if p.exists() || p.symlink_metadata().is_ok() {
                resolved_paths.push(p.to_string_lossy().to_string());
            }
        }
        if resolved_paths.is_empty() {
            return Err("No valid files to drag".to_string());
        }

        win.with_webview(move |wv| {
            let Some(mtm) = MainThreadMarker::new() else {
                return;
            };
            unsafe {
                // Only initiate AppKit drag session if left mouse button is currently pressed
                if (NSEvent::pressedMouseButtons() & 1) == 0 {
                    return;
                }
                let view_ptr = wv.inner() as *mut NSView;
                if view_ptr.is_null() {
                    return;
                }
                let ns_view = &*view_ptr;
                let Some(ns_window) = ns_view.window() else {
                    return;
                };

                let mouse_in_win = ns_window.mouseLocationOutsideOfEventStream();
                let pt_in_view = ns_view.convertPoint_fromView(mouse_in_win, None);
                let workspace = NSWorkspace::sharedWorkspace();

                let mut drag_items: Vec<Retained<NSDraggingItem>> =
                    Vec::with_capacity(resolved_paths.len());

                for (idx, path_str) in resolved_paths.iter().enumerate() {
                    let ns_path = NSString::from_str(path_str);
                    let file_url = NSURL::fileURLWithPath(&ns_path);
                    let writer = ProtocolObject::from_ref(&*file_url);
                    let item =
                        NSDraggingItem::initWithPasteboardWriter(NSDraggingItem::alloc(), writer);

                    let icon = workspace.iconForFile(&ns_path);
                    let icon_size = NSSize::new(36.0, 36.0);
                    icon.setSize(icon_size);

                    let stack_offset = (idx.min(4) as f64) * 4.0;
                    let frame = NSRect::new(
                        NSPoint::new(
                            pt_in_view.x - 18.0 + stack_offset,
                            pt_in_view.y - 18.0 + stack_offset,
                        ),
                        icon_size,
                    );
                    item.setDraggingFrame_contents(frame, Some(&*icon));
                    drag_items.push(item);
                }

                if drag_items.is_empty() {
                    return;
                }

                let Some(drag_event) = NSEvent::mouseEventWithType_location_modifierFlags_timestamp_windowNumber_context_eventNumber_clickCount_pressure(
                    NSEventType::LeftMouseDragged,
                    mouse_in_win,
                    NSEvent::modifierFlags_class(),
                    NSProcessInfo::processInfo().systemUptime(),
                    ns_window.windowNumber(),
                    None,
                    0,
                    1,
                    1.0,
                ) else {
                    return;
                };

                let items_array = NSArray::from_retained_slice(&drag_items);
                let source = DraggingSource::new(mtm, view_ptr);
                let source_proto = ProtocolObject::from_ref(&*source);

                ACTIVE_DRAG_SOURCE.with(|slot| {
                    *slot.borrow_mut() = Some(source.clone());
                });

                let _session = ns_view.beginDraggingSessionWithItems_event_source(
                    &items_array,
                    &drag_event,
                    source_proto,
                );
            }
        })
        .map_err(|e| e.to_string())
    }
}

fn build_native_app_menu(app_handle: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let pkg_info = app_handle.package_info();
    let config = app_handle.config();
    let about_metadata = AboutMetadata {
        name: Some(pkg_info.name.clone()),
        version: Some(pkg_info.version.to_string()),
        copyright: config.bundle.copyright.clone(),
        authors: config.bundle.publisher.clone().map(|p| vec![p]),
        ..Default::default()
    };

    let check_updates_app = MenuItem::with_id(
        app_handle,
        "menu_check_updates_app",
        "检查更新… (Check for Updates…)",
        true,
        None::<&str>,
    )?;
    let open_settings_app = MenuItem::with_id(
        app_handle,
        "menu_open_settings",
        "设置… (Settings…)",
        true,
        Some("CmdOrCtrl+,"),
    )?;
    let check_updates_help = MenuItem::with_id(
        app_handle,
        "menu_check_updates_help",
        "检查更新… (Check for Updates…)",
        true,
        None::<&str>,
    )?;
    let open_releases_help = MenuItem::with_id(
        app_handle,
        "menu_open_github_releases",
        "前往 GitHub Releases 下载页…",
        true,
        None::<&str>,
    )?;
    let show_window_file = MenuItem::with_id(
        app_handle,
        "menu_show_window",
        "显示主窗口 (Show Main Window)",
        true,
        Some("CmdOrCtrl+N"),
    )?;
    let close_tab_file = MenuItem::with_id(
        app_handle,
        "menu_close_tab",
        "关闭标签页 (Close Tab)",
        true,
        Some("CmdOrCtrl+W"),
    )?;
    let close_window_file = MenuItem::with_id(
        app_handle,
        "menu_close_window",
        "关闭窗口 (Close Window)",
        true,
        Some("CmdOrCtrl+Shift+W"),
    )?;

    if let Some(menu_state) = app_handle.try_state::<MenuLocaleState>() {
        if let Ok(mut g) = menu_state.check_updates_app.lock() {
            *g = Some(check_updates_app.clone());
        }
        if let Ok(mut g) = menu_state.open_settings_app.lock() {
            *g = Some(open_settings_app.clone());
        }
        if let Ok(mut g) = menu_state.check_updates_help.lock() {
            *g = Some(check_updates_help.clone());
        }
        if let Ok(mut g) = menu_state.open_releases_help.lock() {
            *g = Some(open_releases_help.clone());
        }
        if let Ok(mut g) = menu_state.show_window_file.lock() {
            *g = Some(show_window_file.clone());
        }
        if let Ok(mut g) = menu_state.close_tab_file.lock() {
            *g = Some(close_tab_file.clone());
        }
        if let Ok(mut g) = menu_state.close_window_file.lock() {
            *g = Some(close_window_file.clone());
        }
    }

    let window_menu = Submenu::with_id_and_items(
        app_handle,
        WINDOW_SUBMENU_ID,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app_handle, None)?,
            &PredefinedMenuItem::maximize(app_handle, None)?,
            #[cfg(target_os = "macos")]
            &PredefinedMenuItem::separator(app_handle)?,
            #[cfg(target_os = "macos")]
            &PredefinedMenuItem::fullscreen(app_handle, None)?,
        ],
    )?;

    let help_menu = Submenu::with_id_and_items(
        app_handle,
        HELP_SUBMENU_ID,
        "Help",
        true,
        &[
            #[cfg(not(target_os = "macos"))]
            &PredefinedMenuItem::about(app_handle, None, Some(about_metadata.clone()))?,
            &check_updates_help,
            &PredefinedMenuItem::separator(app_handle)?,
            &open_releases_help,
        ],
    )?;

    Menu::with_items(
        app_handle,
        &[
            #[cfg(target_os = "macos")]
            &Submenu::with_items(
                app_handle,
                pkg_info.name.clone(),
                true,
                &[
                    &PredefinedMenuItem::about(app_handle, None, Some(about_metadata))?,
                    &check_updates_app,
                    &PredefinedMenuItem::separator(app_handle)?,
                    &open_settings_app,
                    &PredefinedMenuItem::separator(app_handle)?,
                    &PredefinedMenuItem::services(app_handle, None)?,
                    &PredefinedMenuItem::separator(app_handle)?,
                    &PredefinedMenuItem::hide(app_handle, None)?,
                    &PredefinedMenuItem::hide_others(app_handle, None)?,
                    &PredefinedMenuItem::show_all(app_handle, None)?,
                    &PredefinedMenuItem::separator(app_handle)?,
                    &PredefinedMenuItem::quit(app_handle, None)?,
                ],
            )?,
            &Submenu::with_items(
                app_handle,
                "File",
                true,
                &[
                    &show_window_file,
                    &PredefinedMenuItem::separator(app_handle)?,
                    #[cfg(not(target_os = "macos"))]
                    &check_updates_app,
                    #[cfg(not(target_os = "macos"))]
                    &open_settings_app,
                    #[cfg(not(target_os = "macos"))]
                    &PredefinedMenuItem::separator(app_handle)?,
                    &close_tab_file,
                    &close_window_file,
                    #[cfg(not(target_os = "macos"))]
                    &PredefinedMenuItem::separator(app_handle)?,
                    #[cfg(not(target_os = "macos"))]
                    &PredefinedMenuItem::quit(app_handle, None)?,
                ],
            )?,
            &Submenu::with_items(
                app_handle,
                "Edit",
                true,
                &[
                    &PredefinedMenuItem::undo(app_handle, None)?,
                    &PredefinedMenuItem::redo(app_handle, None)?,
                    &PredefinedMenuItem::separator(app_handle)?,
                    &PredefinedMenuItem::cut(app_handle, None)?,
                    &PredefinedMenuItem::copy(app_handle, None)?,
                    &PredefinedMenuItem::paste(app_handle, None)?,
                    &PredefinedMenuItem::select_all(app_handle, None)?,
                ],
            )?,
            #[cfg(target_os = "macos")]
            &Submenu::with_items(
                app_handle,
                "View",
                true,
                &[&PredefinedMenuItem::fullscreen(app_handle, None)?],
            )?,
            &window_menu,
            &help_menu,
        ],
    )
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(RevealState::default())
        .manage(MenuLocaleState::default())
        .manage(WatcherState::default())
        .menu(build_native_app_menu)
        .on_menu_event(|app_handle, event| {
            let id = event.id().as_ref();
            match id {
                "menu_check_updates_app" | "menu_check_updates_help" => {
                    show_and_focus_main_window(app_handle);
                    let _ = app_handle.emit("explorer://menu-check-updates", ());
                }
                "menu_open_settings" => {
                    show_and_focus_main_window(app_handle);
                    let _ = app_handle.emit("explorer://menu-open-settings", ());
                }
                "menu_show_window" => {
                    show_and_focus_main_window(app_handle);
                }
                "menu_close_tab" => {
                    let is_visible = app_handle
                        .get_webview_window("main")
                        .and_then(|w| w.is_visible().ok())
                        .unwrap_or(true);
                    if is_visible {
                        let _ = app_handle.emit("explorer://menu-close-tab", ());
                    }
                }
                "menu_close_window" => {
                    let is_visible = app_handle
                        .get_webview_window("main")
                        .and_then(|w| w.is_visible().ok())
                        .unwrap_or(true);
                    if is_visible {
                        let _ = app_handle.emit("explorer://window-close-requested", ());
                    }
                }
                "menu_open_github_releases" => {
                    let _ = open_external_url(core::GITHUB_RELEASES_HTML.to_string());
                }
                _ => {}
            }
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if EXPLICIT_QUIT_IN_PROGRESS.load(Ordering::SeqCst) {
                    return;
                }
                api.prevent_close();
                let app_handle = window.app_handle();
                let is_ready = app_handle
                    .try_state::<RevealState>()
                    .and_then(|s| s.frontend_ready.lock().ok().map(|g| *g))
                    .unwrap_or(false);
                if is_ready {
                    let _ = app_handle.emit("explorer://window-close-requested", ());
                } else {
                    let _ = window.hide();
                }
            }
        })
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
            read_text_file,
            save_text_file,
            watch_directories,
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
            sync_menu_language,
            open_external_url,
            check_github_update,
            install_github_update,
            start_native_file_drag,
            toggle_quick_look,
            sync_quick_look,
            hide_main_window,
            show_main_window,
            minimize_main_window,
            toggle_maximize_main_window,
            quit_application,
        ])
        .build(tauri::generate_context!())
        .expect("error while building MacExplorer Tauri application");

    app.run(|app_handle, event| {
        match event {
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            tauri::RunEvent::Opened { urls } => {
                let mut opened_paths = Vec::new();
                for u in urls {
                    if u.scheme() == "file" {
                        if let Ok(pb) = u.to_file_path() {
                            opened_paths.push(pb.to_string_lossy().to_string());
                        }
                    }
                }
                if !opened_paths.is_empty() {
                    #[cfg(target_os = "macos")]
                    let (refined_paths, select_in_parent) =
                        macos_ae::refine_opened_paths_from_current_event(opened_paths);
                    #[cfg(not(target_os = "macos"))]
                    let (refined_paths, select_in_parent) = (opened_paths, false);
                    handle_incoming_reveal(app_handle, refined_paths, select_in_parent, true);
                } else {
                    show_and_focus_main_window(app_handle);
                }
            }
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => {
                show_and_focus_main_window(app_handle);
            }
            _ => {
                let _ = app_handle;
            }
        }
    });
}

#[cfg(test)]
mod reveal_tests {
    use super::is_redundant_parent_dir_batch;
    use std::fs;

    #[test]
    fn suppresses_trailing_parent_dir_batch_after_child_file_reveal() {
        let tmp = std::env::temp_dir().join(format!(
            "macexplorer_reveal_test_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&tmp);
        fs::create_dir_all(&tmp).unwrap();
        let child = tmp.join("xdl-pod-start-and-failover.html");
        fs::write(&child, b"<html></html>").unwrap();

        let dir_str = tmp.to_string_lossy().to_string();
        let file_str = child.to_string_lossy().to_string();

        // Trailing folder-only open must NOT clobber child file reveal
        assert!(is_redundant_parent_dir_batch(
            &[dir_str.clone()],
            false,
            &[file_str.clone()],
            true
        ));
        assert!(is_redundant_parent_dir_batch(
            &[dir_str.clone()],
            false,
            &[file_str.clone()],
            false
        ));

        // Child file reveal arriving AFTER folder-only open MUST NOT be suppressed
        assert!(!is_redundant_parent_dir_batch(
            &[file_str.clone()],
            true,
            &[dir_str.clone()],
            false
        ));

        // Explicit reveal of the folder itself in its parent (`select_in_parent = true`) is NOT redundant
        assert!(!is_redundant_parent_dir_batch(
            &[dir_str.clone()],
            true,
            &[file_str],
            true
        ));

        let _ = fs::remove_dir_all(&tmp);
    }
}


