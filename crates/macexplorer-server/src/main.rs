use axum::{
    extract::{Path as AxumPath, Query},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use macexplorer_core::{
    self as core, ConflictStrategy, CopyRedoItem, CopyUndoItem, SearchQuery, TransferredPair,
    UndoTargetSnapshot,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;
use std::time::Duration;
use tokio::sync::broadcast;
use tower_http::cors::CorsLayer;
use tower_http::services::{ServeDir, ServeFile};

struct ServerWatcherHub {
    watcher: core::DirectoryWatcher,
    tx: broadcast::Sender<(u64, Vec<String>)>,
    seq: AtomicU64,
}

static WATCHER_HUB: OnceLock<ServerWatcherHub> = OnceLock::new();

fn watcher_hub() -> &'static ServerWatcherHub {
    WATCHER_HUB.get_or_init(|| {
        let (tx, _) = broadcast::channel::<(u64, Vec<String>)>(64);
        let tx_cb = tx.clone();
        let watcher = core::DirectoryWatcher::new(move |paths| {
            if let Some(hub) = WATCHER_HUB.get() {
                let next_seq = hub.seq.fetch_add(1, Ordering::AcqRel) + 1;
                let _ = tx_cb.send((next_seq, paths));
            }
        });
        ServerWatcherHub {
            watcher,
            tx,
            seq: AtomicU64::new(0),
        }
    })
}

#[tokio::main]
async fn main() {
    let _ = watcher_hub();
    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(3210);

    let dist_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .and_then(|p| p.parent())
        .map(|root| root.join("dist"))
        .unwrap_or_else(|| PathBuf::from("dist"));

    let index_file = dist_dir.join("index.html");
    let static_service = ServeDir::new(&dist_dir).not_found_service(ServeFile::new(index_file));

    let app = Router::new()
        .route("/api/health", get(health_handler))
        .route("/api/wait-fs-change", get(wait_fs_change_handler))
        .route("/api/invoke/:cmd", get(invoke_get_handler).post(invoke_handler))
        .route("/api/raw", get(raw_file_handler))
        .route("/api/download-macos-bundle", get(download_bundle_handler))
        .fallback_service(static_service)
        .layer(CorsLayer::permissive());

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    println!("MacExplorer Rust Server listening on http://localhost:{}", port);
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind port");
    axum::serve(listener, app).await.expect("Server error");
}

async fn health_handler() -> Json<Value> {
    Json(json!({ "ok": true, "engine": "macexplorer-core (Rust)" }))
}

async fn wait_fs_change_handler() -> Json<Value> {
    let hub = watcher_hub();
    let mut rx = hub.tx.subscribe();
    match tokio::time::timeout(Duration::from_secs(25), rx.recv()).await {
        Ok(Ok((seq, paths))) => Json(json!({ "seq": seq, "paths": paths })),
        _ => Json(json!({
            "seq": hub.seq.load(Ordering::Acquire),
            "paths": Vec::<String>::new()
        })),
    }
}

fn ok_json<T: serde::Serialize>(val: T) -> Response {
    (StatusCode::OK, Json(json!(val))).into_response()
}

fn err_json(status: StatusCode, msg: impl ToString) -> Response {
    (status, Json(json!({ "error": msg.to_string() }))).into_response()
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct PathArgs {
    path: Option<String>,
    include_hidden: Option<bool>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct CreateFolderArgs {
    parent_dir: String,
    base_name: Option<String>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct CreateFileArgs {
    parent_dir: String,
    file_name: String,
    initial_content: Option<String>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct RenameArgs {
    source_path: String,
    new_name: String,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct TransferArgs {
    sources: Vec<String>,
    dest_dir: String,
    is_move: bool,
    strategy: Option<ConflictStrategy>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct TransferPairsArgs {
    pairs: Vec<TransferredPair>,
    is_move: bool,
    strategy: Option<ConflictStrategy>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct CheckUndoCreateArgs {
    path: String,
    expected_inode: u64,
    expected_dev: u64,
    expected_is_dir: bool,
    expected_size: u64,
    expected_modified_ms: Option<i64>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct CheckUndoTargetsArgs {
    targets: Vec<UndoTargetSnapshot>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct UndoCopyBatchArgs {
    items: Vec<CopyUndoItem>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct RedoCopyBatchArgs {
    items: Vec<CopyRedoItem>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct RestoreUndoBackupsArgs {
    backup_ids: Vec<String>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct TrashArgs {
    paths: Vec<String>,
    permanent: Option<bool>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct RestoreArgs {
    trash_ids: Vec<String>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ReadonlyArgs {
    path: String,
    readonly: bool,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct CompressArgs {
    sources: Vec<String>,
    dest_zip: Option<String>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ExtractArgs {
    zip_path: String,
    dest_dir: Option<String>,
    strategy: Option<ConflictStrategy>,
}

async fn invoke_get_handler(
    AxumPath(cmd): AxumPath<String>,
    Query(params): Query<HashMap<String, String>>,
) -> Response {
    let payload: Value = params
        .get("p")
        .and_then(|raw| serde_json::from_str(raw).ok())
        .unwrap_or_else(|| json!({}));
    let res = tokio::task::spawn_blocking(move || dispatch_command(&cmd, payload)).await;
    match res {
        Ok(resp) => resp,
        Err(e) => err_json(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

async fn invoke_handler(AxumPath(cmd): AxumPath<String>, Json(payload): Json<Value>) -> Response {
    let res = tokio::task::spawn_blocking(move || dispatch_command(&cmd, payload)).await;
    match res {
        Ok(resp) => resp,
        Err(e) => err_json(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

fn dispatch_command(cmd: &str, payload: Value) -> Response {
    match cmd {
        "get_system_overview" => ok_json(core::get_system_overview()),
        "list_drives" => ok_json(core::list_drives()),
        "list_directory" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            let path = args.path.unwrap_or_else(|| "~".to_string());
            match core::list_directory(&path, args.include_hidden.unwrap_or(false)) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "list_subfolders" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            let path = args.path.unwrap_or_else(|| "/".to_string());
            match core::list_subfolders(&path, args.include_hidden.unwrap_or(false)) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "stat_entry" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            let resolved = core::resolve_input_path(&args.path.unwrap_or_default());
            match core::build_file_entry(&resolved) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "find_existing_ancestor" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            ok_json(core::find_existing_ancestor(&args.path.unwrap_or_default()))
        }
        "snapshot_undo_target" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            match core::snapshot_undo_target(&args.path.unwrap_or_default()) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "check_undo_targets" => match serde_json::from_value::<CheckUndoTargetsArgs>(payload) {
            Ok(args) => match core::check_undo_targets(&args.targets) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "undo_copy_batch" => match serde_json::from_value::<UndoCopyBatchArgs>(payload) {
            Ok(args) => match core::undo_copy_batch(&args.items) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "redo_copy_batch" => match serde_json::from_value::<RedoCopyBatchArgs>(payload) {
            Ok(args) => match core::redo_copy_batch(&args.items) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "restore_undo_backups" => match serde_json::from_value::<RestoreUndoBackupsArgs>(payload) {
            Ok(args) => match core::restore_undo_backups(&args.backup_ids) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "create_folder" => match serde_json::from_value::<CreateFolderArgs>(payload) {
            Ok(args) => match core::create_folder(&args.parent_dir, args.base_name.as_deref()) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "create_file" => match serde_json::from_value::<CreateFileArgs>(payload) {
            Ok(args) => match core::create_file(
                &args.parent_dir,
                &args.file_name,
                args.initial_content.as_deref(),
            ) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "rename_item" => match serde_json::from_value::<RenameArgs>(payload) {
            Ok(args) => match core::rename_item(&args.source_path, &args.new_name) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "transfer_items" => match serde_json::from_value::<TransferArgs>(payload) {
            Ok(args) => match core::transfer_items(
                &args.sources,
                &args.dest_dir,
                args.is_move,
                args.strategy.unwrap_or_default(),
            ) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "transfer_pairs" => match serde_json::from_value::<TransferPairsArgs>(payload) {
            Ok(args) => match core::transfer_pairs(
                &args.pairs,
                args.is_move,
                args.strategy.unwrap_or_default(),
            ) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "check_undo_create" => match serde_json::from_value::<CheckUndoCreateArgs>(payload) {
            Ok(args) => match core::check_undo_create(
                &args.path,
                args.expected_inode,
                args.expected_dev,
                args.expected_is_dir,
                args.expected_size,
                args.expected_modified_ms,
            ) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "trash_items" => match serde_json::from_value::<TrashArgs>(payload) {
            Ok(args) => match core::trash_items(&args.paths, args.permanent.unwrap_or(false)) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "list_trash" => match core::list_trash() {
            Ok(v) => ok_json(v),
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "restore_trash_items" => match serde_json::from_value::<RestoreArgs>(payload) {
            Ok(args) => match core::restore_trash_items(&args.trash_ids) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "empty_trash" => match core::empty_trash() {
            Ok(v) => ok_json(json!({ "deletedCount": v })),
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "set_readonly" => match serde_json::from_value::<ReadonlyArgs>(payload) {
            Ok(args) => match core::set_readonly(&args.path, args.readonly) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "preview_file" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            match core::preview_file(&args.path.unwrap_or_default()) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "read_text_file" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            match core::read_text_file(&args.path.unwrap_or_default()) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "save_text_file" => {
            let path = payload
                .get("path")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let content = payload
                .get("content")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let line_ending = payload.get("lineEnding").and_then(|v| v.as_str());
            match core::save_text_file(path, content, line_ending) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "watch_directories" => {
            let paths: Vec<String> = payload
                .get("paths")
                .and_then(|v| serde_json::from_value(v.clone()).ok())
                .unwrap_or_default();
            watcher_hub().watcher.set_watched_directories(&paths);
            ok_json(json!({ "ok": true }))
        }
        "get_properties" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            match core::get_properties(&args.path.unwrap_or_default()) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "compute_checksums" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            match core::compute_checksums(&args.path.unwrap_or_default()) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "compress_to_zip" => match serde_json::from_value::<CompressArgs>(payload) {
            Ok(args) => match core::compress_to_zip(&args.sources, args.dest_zip.as_deref()) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "extract_zip" => match serde_json::from_value::<ExtractArgs>(payload) {
            Ok(args) => match core::extract_zip(
                &args.zip_path,
                args.dest_dir.as_deref(),
                args.strategy.unwrap_or_default(),
            ) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "search_files" => match serde_json::from_value::<SearchQuery>(payload) {
            Ok(args) => match core::search_files(&args) {
                Ok(v) => ok_json(v),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            },
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "list_gallery_images" => match core::list_gallery_images() {
            Ok(v) => ok_json(v),
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "list_recent_files" => match core::list_recent_files() {
            Ok(v) => ok_json(v),
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "open_with_system" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            match core::open_with_system(&args.path.unwrap_or_default()) {
                Ok(msg) => ok_json(json!({ "message": msg })),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "reveal_in_finder" => {
            let args: PathArgs = serde_json::from_value(payload).unwrap_or_default();
            match core::reveal_in_finder(&args.path.unwrap_or_default()) {
                Ok(msg) => ok_json(json!({ "message": msg })),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "list_terminal_apps" => ok_json(core::list_terminal_apps()),
        "open_in_terminal" => {
            let path = payload
                .get("path")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let terminal_app = payload.get("terminalApp").and_then(|v| v.as_str());
            match core::open_in_terminal(path, terminal_app) {
                Ok(msg) => ok_json(json!({ "message": msg })),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "set_default_file_viewer" => {
            let enable = payload.get("enable").and_then(|v| v.as_bool()).unwrap_or(true);
            match core::set_default_file_viewer(enable) {
                Ok(msg) => ok_json(json!({ "message": msg })),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        "get_default_file_viewer_status" => match core::get_default_file_viewer_status() {
            Ok(status) => ok_json(status),
            Err(e) => err_json(StatusCode::BAD_REQUEST, e),
        },
        "take_pending_reveal_paths" => ok_json(Vec::<Value>::new()),
        "sync_menu_language" => ok_json(json!({ "ok": true })),
        "open_external_url" => ok_json(json!({ "ok": true })),
        "start_native_file_drag" => ok_json(json!({ "started": false })),
        "toggle_quick_look" => ok_json(json!({ "supported": false, "visible": false })),
        "sync_quick_look" => ok_json(json!({ "supported": false, "visible": false })),
        "hide_main_window" => ok_json(json!({ "ok": true })),
        "show_main_window" => ok_json(json!({ "ok": true })),
        "minimize_main_window" => ok_json(json!({ "ok": true })),
        "toggle_maximize_main_window" => ok_json(json!({ "ok": true })),
        "quit_application" => ok_json(json!({ "ok": true })),
        "check_github_update" => ok_json(core::check_github_update()),
        "install_github_update" => {
            let asset_name = payload
                .get("assetName")
                .and_then(|v| v.as_str())
                .unwrap_or("MacExplorer_update");
            let asset_url = payload
                .get("assetUrl")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let asset_size = payload.get("assetSize").and_then(|v| v.as_u64());
            let sha256sums_url = payload.get("sha256sumsUrl").and_then(|v| v.as_str());
            let target_version = payload
                .get("targetVersion")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            match core::download_and_install_update(
                asset_name,
                asset_url,
                asset_size,
                sha256sums_url,
                target_version,
                |_| {},
            ) {
                Ok(res) => ok_json(res),
                Err(e) => err_json(StatusCode::BAD_REQUEST, e),
            }
        }
        _ => err_json(StatusCode::NOT_FOUND, format!("Unknown command: {}", cmd)),
    }
}

async fn raw_file_handler(Query(params): Query<HashMap<String, String>>) -> Response {
    let Some(raw) = params.get("path") else {
        return err_json(StatusCode::BAD_REQUEST, "Missing path parameter");
    };
    let path = core::resolve_input_path(raw);
    let Ok(bytes) = tokio::fs::read(&path).await else {
        return err_json(StatusCode::NOT_FOUND, "Unable to read file");
    };
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "ico" => "image/x-icon",
        "bmp" => "image/bmp",
        "pdf" => "application/pdf",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mov" => "video/quicktime",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "ogg" => "audio/ogg",
        "m4a" => "audio/mp4",
        _ => "application/octet-stream",
    };

    ([(header::CONTENT_TYPE, mime)], bytes).into_response()
}

async fn download_bundle_handler() -> Response {
    let zip_path = PathBuf::from("/home/antigravity/MacExplorer-macos-tauri-rust.zip");
    match tokio::fs::read(&zip_path).await {
        Ok(bytes) => (
            [
                (header::CONTENT_TYPE, "application/zip"),
                (
                    header::CONTENT_DISPOSITION,
                    "attachment; filename=\"MacExplorer-macos-tauri-rust.zip\"",
                ),
            ],
            bytes,
        )
            .into_response(),
        Err(_) => err_json(StatusCode::NOT_FOUND, "Bundle archive not found"),
    }
}
