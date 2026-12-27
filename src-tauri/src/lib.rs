use macexplorer_core::{
    self as core, BatchUndoCheck, ConflictStrategy, CopyRedoItem, CopyUndoItem, CreateUndoCheck,
    DirectoryListing, DriveInfo, ExtractZipResult, FileChecksums, FileEntry, FilePreview,
    ItemProperties, RedoCopyBatchResult, SearchQuery, SubfolderItem, SystemOverview,
    TransferResult, TransferredPair, TrashResult, UndoCopyBatchResult, UndoTargetSnapshot,
};
use serde_json::{json, Value};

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
fn open_in_terminal(path: String) -> Result<Value, String> {
    core::open_in_terminal(&path)
        .map(|m| json!({ "message": m }))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_default_file_viewer(enable: bool) -> Result<Value, String> {
    core::set_default_file_viewer(enable)
        .map(|m| json!({ "message": m }))
        .map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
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
            open_in_terminal,
            set_default_file_viewer,
        ])
        .run(tauri::generate_context!())
        .expect("error while running MacExplorer Tauri application");
}
