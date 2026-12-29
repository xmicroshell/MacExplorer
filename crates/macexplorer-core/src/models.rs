use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemOverview {
    pub os: String,
    pub hostname: String,
    pub username: String,
    pub home_dir: String,
    pub trash_dir: String,
    pub known_folders: Vec<KnownFolder>,
    pub drives: Vec<DriveInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KnownFolder {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub path: String,
    pub pinned_by_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveInfo {
    pub name: String,
    pub win_label: String,
    pub mount_point: String,
    pub file_system: String,
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
    pub is_removable: bool,
    pub is_system: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub parent_path: String,
    pub is_dir: bool,
    pub is_symlink: bool,
    pub is_app_bundle: bool,
    pub is_hidden: bool,
    pub is_readonly: bool,
    pub extension: String,
    pub kind: String,
    pub category: String,
    pub size: u64,
    pub inode: u64,
    pub dev: u64,
    pub modified_ms: Option<i64>,
    pub created_ms: Option<i64>,
    pub accessed_ms: Option<i64>,
    pub permissions: String,
    pub mode_octal: String,
    /// Present for items inside Recycle Bin / Trash
    pub original_path: Option<String>,
    pub deleted_at_ms: Option<i64>,
    pub trash_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BreadcrumbSegment {
    pub label: String,
    pub path: String,
    pub is_drive: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryListing {
    pub path: String,
    pub display_name: String,
    pub parent_path: Option<String>,
    pub breadcrumbs: Vec<BreadcrumbSegment>,
    pub entries: Vec<FileEntry>,
    pub total_items: usize,
    pub hidden_count: usize,
    pub drive: Option<DriveInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubfolderItem {
    pub name: String,
    pub path: String,
    pub is_hidden: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ConflictStrategy {
    Ask,
    Replace,
    Skip,
    KeepBoth,
}

impl Default for ConflictStrategy {
    fn default() -> Self {
        Self::Ask
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictInfo {
    pub source_path: String,
    pub dest_path: String,
    pub name: String,
    pub is_dir: bool,
    pub source_size: u64,
    pub dest_size: u64,
    pub source_modified_ms: Option<i64>,
    pub dest_modified_ms: Option<i64>,
    /// "existing" when target already exists in destination; "intraBatch" when multiple selected sources share the same target name
    #[serde(default)]
    pub conflict_kind: String,
    #[serde(default)]
    pub conflicting_source_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferResult {
    pub completed: Vec<TransferredPair>,
    pub conflicts: Vec<ConflictInfo>,
    pub skipped: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransferredPair {
    pub from: String,
    pub to: String,
    /// Optional per-pair flag allowing replace on Redo of a prior Replace move
    #[serde(default)]
    pub replace_target: bool,
    /// Populated when an existing destination item was replaced and preserved in the undo backup vault
    #[serde(default)]
    pub replaced_backup_id: Option<String>,
    /// Populated with the post-transfer snapshot of `to` for modification/identity verification on Undo
    #[serde(default)]
    pub dest_snapshot: Option<UndoTargetSnapshot>,
    /// Optional snapshot of the item currently at `from` for identity verification before Redo Move
    #[serde(default)]
    pub source_snapshot: Option<UndoTargetSnapshot>,
    /// Optional snapshot of the restored item at `to` for modification verification before Redo Move+Replace
    #[serde(default)]
    pub target_snapshot: Option<UndoTargetSnapshot>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UndoTargetSnapshot {
    pub path: String,
    pub is_dir: bool,
    pub is_symlink: bool,
    #[serde(default)]
    pub symlink_target: Option<String>,
    pub inode: u64,
    pub dev: u64,
    pub size: u64,
    pub modified_ms: Option<i64>,
    pub tree_entries: u64,
    pub tree_bytes: u64,
    pub tree_max_modified_ms: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchUndoCheck {
    pub existing_count: usize,
    pub modified_or_replaced: Vec<String>,
    pub replaced_count: usize,
    pub modified_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UndoBackupRecord {
    pub backup_id: String,
    pub vault_path: String,
    pub original_path: String,
    pub created_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CopyUndoItem {
    pub copied_path: String,
    #[serde(default)]
    pub replaced_backup_id: Option<String>,
    #[serde(default)]
    pub snapshot: Option<UndoTargetSnapshot>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CopyRedoItem {
    pub target_path: String,
    #[serde(default)]
    pub trash_id: Option<String>,
    #[serde(default)]
    pub new_backup_id: Option<String>,
    #[serde(default)]
    pub restored_snapshot: Option<UndoTargetSnapshot>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UndoCopyBatchResult {
    pub redo_items: Vec<CopyRedoItem>,
    pub undone_count: usize,
    pub unredoable_targets: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RedoCopyBatchResult {
    pub undo_items: Vec<CopyUndoItem>,
    pub missing_targets: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractZipResult {
    pub target_dir: Option<FileEntry>,
    pub target_dir_path: String,
    pub conflicts: Vec<ConflictInfo>,
    pub undo_items: Vec<CopyUndoItem>,
    pub extracted_count: usize,
    pub skipped_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashResult {
    pub trashed: Vec<TrashedRecord>,
    pub permanently_deleted: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashedRecord {
    pub trash_id: String,
    pub trash_path: String,
    pub original_path: String,
    pub name: String,
    pub is_dir: bool,
    pub deleted_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateUndoCheck {
    pub exists: bool,
    pub current_path: String,
    pub is_dir: bool,
    pub identity_matches: bool,
    pub is_modified: bool,
    pub child_count: usize,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilePreview {
    pub path: String,
    pub name: String,
    pub preview_type: String, // "text" | "image" | "audio" | "video" | "pdf" | "hex" | "directory" | "archive"
    pub language: String,
    pub text_content: Option<String>,
    pub hex_dump: Option<String>,
    pub truncated: bool,
    pub size: u64,
    pub line_count: Option<usize>,
    pub archive_entries: Option<Vec<String>>,
    pub child_count: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemProperties {
    pub name: String,
    pub path: String,
    pub location: String,
    pub kind: String,
    pub category: String,
    pub is_dir: bool,
    pub is_symlink: bool,
    pub is_hidden: bool,
    pub is_readonly: bool,
    pub size_bytes: u64,
    pub size_on_disk_bytes: u64,
    pub file_count: u64,
    pub folder_count: u64,
    pub created_ms: Option<i64>,
    pub modified_ms: Option<i64>,
    pub accessed_ms: Option<i64>,
    pub permissions: String,
    pub mode_octal: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileChecksums {
    pub path: String,
    pub md5: String,
    pub sha1: String,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchQuery {
    pub root_path: String,
    pub query: String,
    pub recursive: bool,
    pub include_hidden: bool,
    pub category_filter: Option<String>,
    pub max_results: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultFileViewerStatus {
    pub is_mac_explorer: bool,
    pub current_viewer: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalAppInfo {
    pub id: String,
    pub name: String,
    pub app_path: String,
    pub installed: bool,
    pub is_default: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    /// "update_available" | "up_to_date" | "no_compatible_asset" | "no_release_yet" | "network_error"
    pub status: String,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub release_name: Option<String>,
    pub release_notes: Option<String>,
    pub published_at: Option<String>,
    pub html_url: String,
    pub asset_name: Option<String>,
    pub asset_download_url: Option<String>,
    pub asset_size: Option<u64>,
    pub sha256sums_url: Option<String>,
    pub system_os: String,
    pub system_arch: String,
    /// "timeout" | "connection_failed" | "rate_limited" | "http_error" | "parse_error"
    pub error_kind: Option<String>,
    pub error_detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressPayload {
    /// "downloading" | "verifying" | "extracting" | "installing" | "done" | "error"
    pub stage: String,
    pub percent: Option<f64>,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInstallResult {
    /// "relaunching" | "saved_to_downloads"
    pub action: String,
    pub installed_path: String,
    pub version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextDocumentPayload {
    pub path: String,
    pub name: String,
    pub content: String,
    /// "UTF-8" | "UTF-8 with BOM" | "UTF-16 LE" | "UTF-16 BE" | "Lossy UTF-8"
    pub encoding: String,
    pub has_bom: bool,
    /// "LF" | "CRLF"
    pub line_ending: String,
    pub language: String,
    pub size: u64,
    pub modified_ms: Option<i64>,
    pub readonly: bool,
    pub is_binary: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FsChangeEvent {
    pub paths: Vec<String>,
}
