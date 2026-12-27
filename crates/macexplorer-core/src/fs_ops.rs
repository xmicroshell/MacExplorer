use crate::models::*;
use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::ffi::CString;
use std::fs;
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering as AtomicOrdering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use sysinfo::Disks;
use walkdir::WalkDir;

static TEMP_SEQ: AtomicU64 = AtomicU64::new(1);
static MANIFEST_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, thiserror::Error)]
pub enum ExplorerError {
    #[error("Path not found: {0}")]
    NotFound(String),
    #[error("Permission denied: {0}")]
    PermissionDenied(String),
    #[error("Invalid operation: {0}")]
    InvalidInput(String),
    #[error("I/O error: {0}")]
    Io(String),
}

impl From<io::Error> for ExplorerError {
    fn from(err: io::Error) -> Self {
        match err.kind() {
            io::ErrorKind::NotFound => ExplorerError::NotFound(err.to_string()),
            io::ErrorKind::PermissionDenied => ExplorerError::PermissionDenied(err.to_string()),
            _ => ExplorerError::Io(err.to_string()),
        }
    }
}

pub type ExplorerResult<T> = Result<T, ExplorerError>;

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|d| i64::try_from(d.as_millis()).ok())
        .unwrap_or(0)
}

/// Converts an OS `SystemTime` into nullable Unix epoch milliseconds.
/// Valid `UNIX_EPOCH` (`0`, i.e. `1970-01-01T00:00:00Z`) returns `Some(0)` while failed/unavailable metadata returns `None`.
pub fn system_time_to_ms(st: io::Result<SystemTime>) -> Option<i64> {
    let t = st.ok()?;
    match t.duration_since(UNIX_EPOCH) {
        Ok(d) => i64::try_from(d.as_millis()).ok(),
        Err(pre_epoch) => i64::try_from(pre_epoch.duration().as_millis())
            .ok()
            .map(|ms| -ms),
    }
}

/// Ordering helper for descending timestamps that consistently places unknown (`None`) timestamps last.
pub fn compare_opt_ms_desc(a: Option<i64>, b: Option<i64>) -> Ordering {
    match (a, b) {
        (Some(x), Some(y)) => y.cmp(&x),
        (Some(_), None) => Ordering::Less,
        (None, Some(_)) => Ordering::Greater,
        (None, None) => Ordering::Equal,
    }
}

/// Returns true if a filesystem entry exists at `path`, including dangling symlinks.
pub fn path_exists_lexically(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok()
}

pub(crate) fn collision_key(path: &Path) -> String {
    if cfg!(target_os = "macos") {
        path.to_string_lossy().to_lowercase()
    } else {
        path.to_string_lossy().to_string()
    }
}

pub fn home_directory() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"))
}

pub fn trash_storage_root() -> PathBuf {
    let home = home_directory();
    let dir = home.join(".macexplorer-trash");
    let _ = fs::create_dir_all(dir.join("files"));
    dir
}

/// Normalizes user-entered paths from the Address Bar, including `~`, Windows `C:\...` notation, and backslashes.
pub fn resolve_input_path(raw: &str) -> PathBuf {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return home_directory();
    }

    // Handle Windows drive letter conventions e.g. "C:\", "C:", "C:\Users\..."
    let mut normalized = trimmed.replace('\\', "/");
    if normalized.len() >= 2 {
        let bytes = normalized.as_bytes();
        if bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
            let letter = (bytes[0] as char).to_ascii_uppercase();
            let rest = normalized[2..].trim_start_matches('/');
            if letter == 'C' {
                normalized = if rest.is_empty() {
                    "/".to_string()
                } else {
                    format!("/{}", rest)
                };
            } else {
                // Map D:, E: etc. to discovered secondary drives if available
                let drives = list_drives();
                let target_prefix = format!("({}:)", letter);
                if let Some(d) = drives.iter().find(|d| d.win_label.contains(&target_prefix)) {
                    let base = d.mount_point.trim_end_matches('/');
                    normalized = if rest.is_empty() {
                        d.mount_point.clone()
                    } else {
                        format!("{}/{}", base, rest)
                    };
                }
            }
        }
    }

    if normalized == "~" {
        return home_directory();
    }
    if let Some(rest) = normalized.strip_prefix("~/") {
        return home_directory().join(rest);
    }

    let p = PathBuf::from(&normalized);
    if p.is_absolute() {
        clean_lexical_path(&p)
    } else {
        clean_lexical_path(&home_directory().join(p))
    }
}

fn clean_lexical_path(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::RootDir => out.push("/"),
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
                if out.as_os_str().is_empty() {
                    out.push("/");
                }
            }
            Component::Normal(seg) => out.push(seg),
            Component::Prefix(pref) => out.push(pref.as_os_str()),
        }
    }
    if out.as_os_str().is_empty() {
        PathBuf::from("/")
    } else {
        out
    }
}

/// Walks upward from `raw_path` to find the nearest existing directory on disk,
/// falling back to the user's home directory or `/`.
pub fn find_existing_ancestor(raw_path: &str) -> String {
    let mut cur = resolve_input_path(raw_path);
    loop {
        if cur.is_dir() {
            return cur.to_string_lossy().to_string();
        }
        match cur.parent() {
            Some(parent) if parent != cur && !parent.as_os_str().is_empty() => {
                cur = parent.to_path_buf();
            }
            _ => break,
        }
    }
    let home = home_directory();
    if home.is_dir() {
        home.to_string_lossy().to_string()
    } else {
        "/".to_string()
    }
}

pub fn list_drives() -> Vec<DriveInfo> {
    let disks = Disks::new_with_refreshed_list();
    let mut result = Vec::new();
    let mut seen_mounts = HashSet::new();

    for disk in disks.list() {
        let mount = disk.mount_point().to_string_lossy().to_string();
        if seen_mounts.contains(&mount) {
            continue;
        }

        let fs_lower = disk.file_system().to_string_lossy().to_ascii_lowercase();
        // Filter noisy internal OS & container mounts on macOS (/System/Volumes/*) and Linux (/proc, /sys, /opt, docker, containerd, erofs)
        if mount.starts_with("/System/Volumes/")
            || mount.starts_with("/private/var/vm")
            || mount.starts_with("/dev")
            || mount.starts_with("/proc")
            || mount.starts_with("/sys")
            || mount.starts_with("/run")
            || mount.starts_with("/snap")
            || mount.starts_with("/boot")
            || mount.starts_with("/etc/")
            || mount.starts_with("/opt/")
            || mount.starts_with("/var/lib/")
            || mount.contains("containerd")
            || mount.contains("docker")
            || mount.contains("disk-mounts")
            || mount == "/overlay"
            || fs_lower == "erofs"
            || (fs_lower == "virtiofs" && !mount.starts_with("/Volumes"))
            || (fs_lower == "overlay" && mount != "/")
        {
            continue;
        }

        let total = disk.total_space();
        if total == 0 {
            continue;
        }

        seen_mounts.insert(mount.clone());
        let avail = disk.available_space();
        let used = total.saturating_sub(avail);
        let fs_name = disk.file_system().to_string_lossy().to_string();
        let raw_name = disk.name().to_string_lossy().trim().to_string();

        let is_system = mount == "/";
        let base_name = if is_system {
            if cfg!(target_os = "macos") {
                if raw_name.is_empty() || raw_name.starts_with("/dev/") {
                    "Macintosh HD".to_string()
                } else {
                    raw_name
                }
            } else if raw_name.is_empty() || raw_name.starts_with("/dev/") || raw_name == "overlay" {
                "Macintosh HD".to_string()
            } else {
                raw_name
            }
        } else {
            Path::new(&mount)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| {
                    if raw_name.is_empty() {
                        "Local Disk".to_string()
                    } else {
                        raw_name
                    }
                })
        };

        result.push((is_system, mount, base_name, fs_name, total, avail, used, disk.is_removable()));
    }

    // Ensure root "/" is always present even inside container/VM setups
    if !result.iter().any(|r| r.1 == "/") {
        result.insert(
            0,
            (
                true,
                "/".to_string(),
                "Macintosh HD".to_string(),
                if cfg!(target_os = "macos") {
                    "APFS".to_string()
                } else {
                    "APFS / POSIX".to_string()
                },
                512 * 1024 * 1024 * 1024,
                310 * 1024 * 1024 * 1024,
                202 * 1024 * 1024 * 1024,
                false,
            ),
        );
    }

    // Sort system drive first, then alphabetically by mount point
    result.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));

    let mut letter_idx: u8 = 0;
    result
        .into_iter()
        .map(|(is_system, mount_point, name, file_system, total_bytes, available_bytes, used_bytes, is_removable)| {
            let letter = if is_system {
                'C'
            } else {
                let ch = (b'D' + letter_idx.min(22)) as char;
                letter_idx += 1;
                ch
            };
            let win_label = format!("{} ({}:)", name, letter);
            DriveInfo {
                name,
                win_label,
                mount_point,
                file_system: if file_system.is_empty() {
                    "APFS".to_string()
                } else {
                    file_system.to_uppercase()
                },
                total_bytes,
                available_bytes,
                used_bytes,
                is_removable,
                is_system,
            }
        })
        .collect()
}

pub fn get_known_folders() -> Vec<KnownFolder> {
    let home = home_directory();
    let candidates = vec![
        ("desktop", "Desktop", "desktop", home.join("Desktop"), true),
        ("downloads", "Downloads", "downloads", home.join("Downloads"), true),
        ("documents", "Documents", "documents", home.join("Documents"), true),
        ("pictures", "Pictures", "pictures", home.join("Pictures"), true),
        ("music", "Music", "music", home.join("Music"), true),
        (
            "videos",
            if home.join("Movies").exists() { "Movies" } else { "Videos" },
            "videos",
            if home.join("Movies").exists() {
                home.join("Movies")
            } else {
                home.join("Videos")
            },
            true,
        ),
        (
            "applications",
            "Applications",
            "applications",
            if cfg!(target_os = "macos") && Path::new("/Applications").exists() {
                PathBuf::from("/Applications")
            } else if home.join("Applications").exists() {
                home.join("Applications")
            } else {
                PathBuf::from("/Applications")
            },
            false,
        ),
    ];

    let mut folders = Vec::new();
    for (id, name, kind, path, pinned) in candidates {
        if path.exists() {
            folders.push(KnownFolder {
                id: id.to_string(),
                name: name.to_string(),
                kind: kind.to_string(),
                path: path.to_string_lossy().to_string(),
                pinned_by_default: pinned,
            });
        }
    }

    // Detect macOS iCloud Drive automatically when available
    let icloud = home.join("Library/Mobile Documents/com~apple~CloudDocs");
    if icloud.exists() {
        folders.push(KnownFolder {
            id: "icloud".to_string(),
            name: "iCloud Drive".to_string(),
            kind: "cloud".to_string(),
            path: icloud.to_string_lossy().to_string(),
            pinned_by_default: true,
        });
    }

    folders
}

pub fn get_system_overview() -> SystemOverview {
    let _ = cleanup_stale_undo_backups(24 * 60 * 60 * 1000);
    let home = home_directory();
    let username = std::env::var("USER")
        .or_else(|_| std::env::var("LOGNAME"))
        .unwrap_or_else(|_| "macuser".to_string());
    let hostname = sysinfo::System::host_name().unwrap_or_else(|| "MacBook-Pro".to_string());
    let os = if cfg!(target_os = "macos") {
        "macos".to_string()
    } else {
        std::env::consts::OS.to_string()
    };

    SystemOverview {
        os,
        hostname,
        username,
        home_dir: home.to_string_lossy().to_string(),
        trash_dir: trash_storage_root().join("files").to_string_lossy().to_string(),
        known_folders: get_known_folders(),
        drives: list_drives(),
    }
}

pub fn format_unix_mode(mode: u32, is_dir: bool, is_symlink: bool) -> (String, String) {
    let prefix = if is_symlink {
        'l'
    } else if is_dir {
        'd'
    } else {
        '-'
    };
    let flags = [
        (0o400, 'r'),
        (0o200, 'w'),
        (0o100, 'x'),
        (0o040, 'r'),
        (0o020, 'w'),
        (0o010, 'x'),
        (0o004, 'r'),
        (0o002, 'w'),
        (0o001, 'x'),
    ];
    let mut s = String::with_capacity(10);
    s.push(prefix);
    for (bit, ch) in flags {
        s.push(if mode & bit != 0 { ch } else { '-' });
    }
    let octal = format!("{:04o}", mode & 0o7777);
    (s, octal)
}

pub fn classify_file(name: &str, is_dir: bool, mode: u32) -> (String, String, String, bool) {
    let lower = name.to_ascii_lowercase();
    if is_dir {
        if lower.ends_with(".app") {
            return (
                "app".to_string(),
                "macOS Application (.app)".to_string(),
                "app".to_string(),
                true,
            );
        }
        return (
            String::new(),
            "File folder".to_string(),
            "folder".to_string(),
            false,
        );
    }

    let ext = Path::new(name)
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();

    let (kind, category) = match ext.as_str() {
        "rs" => ("Rust Source File", "code"),
        "ts" | "tsx" => ("TypeScript Source", "code"),
        "js" | "jsx" | "mjs" => ("JavaScript File", "code"),
        "py" => ("Python Script", "code"),
        "go" => ("Go Source File", "code"),
        "c" | "h" | "cpp" | "hpp" => ("C/C++ Source File", "code"),
        "swift" => ("Swift Source File", "code"),
        "java" | "kt" => ("JVM Source File", "code"),
        "html" | "htm" => ("HTML Document", "code"),
        "css" | "scss" => ("Cascading Style Sheet", "code"),
        "json" => ("JSON File", "code"),
        "toml" | "yaml" | "yml" | "ini" | "plist" | "xml" => ("Configuration File", "code"),
        "sh" | "zsh" | "bash" => ("Shell Script", "executable"),
        "md" | "markdown" => ("Markdown Document", "document"),
        "txt" | "log" => ("Text Document", "document"),
        "csv" | "tsv" => ("CSV Spreadsheet", "document"),
        "doc" | "docx" => ("Word Document", "document"),
        "xls" | "xlsx" => ("Excel Worksheet", "document"),
        "ppt" | "pptx" => ("PowerPoint Presentation", "document"),
        "pdf" => ("PDF Document", "pdf"),
        "png" => ("PNG Image", "image"),
        "jpg" | "jpeg" => ("JPEG Image", "image"),
        "gif" => ("GIF Image", "image"),
        "svg" => ("SVG Vector Image", "image"),
        "webp" => ("WebP Image", "image"),
        "icns" | "ico" => ("Icon Resource", "image"),
        "heic" | "avif" => ("High-Efficiency Image", "image"),
        "mp4" | "mov" | "mkv" | "webm" => ("Video Clip", "video"),
        "mp3" | "wav" | "flac" | "m4a" | "ogg" => ("Audio File", "audio"),
        "zip" => ("Compressed (zipped) Folder", "archive"),
        "tar" | "gz" | "tgz" | "xz" | "7z" | "rar" => ("Archive File", "archive"),
        "dmg" | "pkg" | "iso" => ("macOS Disk Image / Installer", "archive"),
        _ => {
            if mode & 0o111 != 0 {
                ("Unix Executable", "executable")
            } else if ext.is_empty() {
                ("File", "file")
            } else {
                return (
                    ext.clone(),
                    format!("{} File", ext.to_ascii_uppercase()),
                    "file".to_string(),
                    false,
                );
            }
        }
    };

    (ext, kind.to_string(), category.to_string(), false)
}

pub fn build_file_entry(path: &Path) -> ExplorerResult<FileEntry> {
    let sym_meta = fs::symlink_metadata(path)?;
    let is_symlink = sym_meta.file_type().is_symlink();
    let target_meta = fs::metadata(path).unwrap_or_else(|_| sym_meta.clone());

    let is_dir = target_meta.is_dir();
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "/".to_string());
    let parent_path = path
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|| "/".to_string());

    let mode = target_meta.permissions().mode();
    let (permissions, mode_octal) = format_unix_mode(mode, is_dir, is_symlink);
    let (extension, kind, category, is_app_bundle) = classify_file(&name, is_dir, mode);
    let is_hidden = name.starts_with('.') || name == "Icon\r";
    let is_readonly = target_meta.permissions().readonly();
    let size = if is_dir { 0 } else { target_meta.len() };

    Ok(FileEntry {
        name,
        path: path.to_string_lossy().to_string(),
        parent_path,
        is_dir,
        is_symlink,
        is_app_bundle,
        is_hidden,
        is_readonly,
        extension,
        kind,
        category,
        size,
        inode: sym_meta.ino(),
        dev: sym_meta.dev(),
        modified_ms: system_time_to_ms(target_meta.modified()),
        created_ms: system_time_to_ms(target_meta.created()),
        accessed_ms: system_time_to_ms(target_meta.accessed()),
        permissions,
        mode_octal,
        original_path: None,
        deleted_at_ms: None,
        trash_id: None,
    })
}

pub fn build_breadcrumbs(path: &Path, drives: &[DriveInfo]) -> (Vec<BreadcrumbSegment>, Option<DriveInfo>) {
    let path_str = path.to_string_lossy().to_string();
    // Match deepest drive mount_point prefix
    let matched_drive = drives
        .iter()
        .filter(|d| {
            if d.mount_point == "/" {
                true
            } else {
                path_str == d.mount_point || path_str.starts_with(&format!("{}/", d.mount_point.trim_end_matches('/')))
            }
        })
        .max_by_key(|d| d.mount_point.len())
        .cloned();

    let mut segments = Vec::new();
    if let Some(ref drive) = matched_drive {
        segments.push(BreadcrumbSegment {
            label: drive.win_label.clone(),
            path: drive.mount_point.clone(),
            is_drive: true,
        });

        let rel = if drive.mount_point == "/" {
            path_str.trim_start_matches('/')
        } else {
            path_str
                .strip_prefix(&drive.mount_point)
                .unwrap_or("")
                .trim_start_matches('/')
        };

        let mut acc = PathBuf::from(&drive.mount_point);
        for part in rel.split('/').filter(|s| !s.is_empty()) {
            acc.push(part);
            segments.push(BreadcrumbSegment {
                label: part.to_string(),
                path: acc.to_string_lossy().to_string(),
                is_drive: false,
            });
        }
    } else {
        segments.push(BreadcrumbSegment {
            label: "Macintosh HD (C:)".to_string(),
            path: "/".to_string(),
            is_drive: true,
        });
    }

    (segments, matched_drive)
}

pub fn list_directory(raw_path: &str, include_hidden: bool) -> ExplorerResult<DirectoryListing> {
    let resolved = resolve_input_path(raw_path);
    if !resolved.exists() {
        return Err(ExplorerError::NotFound(resolved.to_string_lossy().to_string()));
    }
    if !resolved.is_dir() {
        return Err(ExplorerError::InvalidInput(format!(
            "Not a directory: {}",
            resolved.to_string_lossy()
        )));
    }

    let drives = list_drives();
    let (breadcrumbs, drive) = build_breadcrumbs(&resolved, &drives);

    let mut entries = Vec::new();
    let mut hidden_count = 0usize;

    for item in fs::read_dir(&resolved)? {
        let Ok(item) = item else { continue };
        let item_path = item.path();
        let file_name = item.file_name().to_string_lossy().to_string();
        if file_name == ".DS_Store" && !include_hidden {
            hidden_count += 1;
            continue;
        }
        if let Ok(entry) = build_file_entry(&item_path) {
            if entry.is_hidden {
                hidden_count += 1;
                if !include_hidden {
                    continue;
                }
            }
            entries.push(entry);
        }
    }

    let total_items = entries.len();
    let display_name = if resolved == Path::new("/") {
        drive
            .as_ref()
            .map(|d| d.win_label.clone())
            .unwrap_or_else(|| "Macintosh HD (C:)".to_string())
    } else {
        resolved
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| resolved.to_string_lossy().to_string())
    };
    let parent_path = resolved.parent().map(|p| p.to_string_lossy().to_string());

    Ok(DirectoryListing {
        path: resolved.to_string_lossy().to_string(),
        display_name,
        parent_path,
        breadcrumbs,
        entries,
        total_items,
        hidden_count,
        drive,
    })
}

pub fn list_subfolders(raw_path: &str, include_hidden: bool) -> ExplorerResult<Vec<SubfolderItem>> {
    let resolved = resolve_input_path(raw_path);
    let mut folders = Vec::new();
    for item in fs::read_dir(&resolved)? {
        let Ok(item) = item else { continue };
        let p = item.path();
        let is_dir = fs::metadata(&p).map(|m| m.is_dir()).unwrap_or(false);
        if !is_dir {
            continue;
        }
        let name = item.file_name().to_string_lossy().to_string();
        let is_hidden = name.starts_with('.');
        if is_hidden && !include_hidden {
            continue;
        }
        folders.push(SubfolderItem {
            name,
            path: p.to_string_lossy().to_string(),
            is_hidden,
        });
    }
    folders.sort_by(|a, b| a.name.to_ascii_lowercase().cmp(&b.name.to_ascii_lowercase()));
    Ok(folders)
}

pub(crate) fn generate_unique_path_reserved(
    dir: &Path,
    desired_name: &str,
    item_is_dir: bool,
    copy_style: bool,
    reserved_keys: &HashSet<String>,
) -> PathBuf {
    let is_free = |cand: &Path| {
        !path_exists_lexically(cand) && !reserved_keys.contains(&collision_key(cand))
    };

    let direct = dir.join(desired_name);
    if is_free(&direct) {
        return direct;
    }

    let (stem, ext) = if item_is_dir {
        (desired_name.to_string(), String::new())
    } else {
        let p = Path::new(desired_name);
        let ext_str = p
            .extension()
            .map(|e| format!(".{}", e.to_string_lossy()))
            .unwrap_or_default();
        let stem_str = desired_name
            .strip_suffix(&ext_str)
            .unwrap_or(desired_name)
            .to_string();
        (stem_str, ext_str)
    };

    if copy_style {
        let first_copy = dir.join(format!("{} - Copy{}", stem, ext));
        if is_free(&first_copy) {
            return first_copy;
        }
        for i in 2..10_000 {
            let cand = dir.join(format!("{} - Copy ({}){}", stem, i, ext));
            if is_free(&cand) {
                return cand;
            }
        }
    } else {
        for i in 2..10_000 {
            let cand = dir.join(format!("{} ({}){}", stem, i, ext));
            if is_free(&cand) {
                return cand;
            }
        }
    }

    loop {
        let seq = TEMP_SEQ.fetch_add(1, AtomicOrdering::Relaxed);
        let cand = dir.join(format!("{}_{}_{}{}", stem, now_ms(), seq, ext));
        if is_free(&cand) {
            return cand;
        }
    }
}

fn generate_unique_path(dir: &Path, desired_name: &str, item_is_dir: bool, copy_style: bool) -> PathBuf {
    generate_unique_path_reserved(dir, desired_name, item_is_dir, copy_style, &HashSet::new())
}

pub(crate) fn unique_temp_sibling(parent: &Path, tag: &str) -> PathBuf {
    let pid = std::process::id();
    let ts = now_ms();
    loop {
        let seq = TEMP_SEQ.fetch_add(1, AtomicOrdering::Relaxed);
        let cand = parent.join(format!(".macexplorer_{}_{}_{}_{}", tag, ts, pid, seq));
        if !path_exists_lexically(&cand) {
            return cand;
        }
    }
}

/// Atomically renames `from` to `to` WITHOUT overwriting an existing entry at `to`
/// (`RENAME_EXCL` on macOS Darwin, `RENAME_NOREPLACE` on Linux).
pub(crate) fn atomic_rename_no_overwrite(from: &Path, to: &Path) -> io::Result<()> {
    let from_c = CString::new(from.as_os_str().as_bytes())
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "NUL byte in source path"))?;
    let to_c = CString::new(to.as_os_str().as_bytes())
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "NUL byte in target path"))?;

    #[cfg(target_os = "macos")]
    {
        const RENAME_EXCL: libc::c_uint = 0x00000004;
        extern "C" {
            fn renamex_np(
                from: *const libc::c_char,
                to: *const libc::c_char,
                flags: libc::c_uint,
            ) -> libc::c_int;
        }
        let rc = unsafe { renamex_np(from_c.as_ptr(), to_c.as_ptr(), RENAME_EXCL) };
        if rc == 0 {
            return Ok(());
        }
        let err = io::Error::last_os_error();
        if err.raw_os_error() != Some(libc::ENOTSUP) && err.raw_os_error() != Some(libc::ENOSYS) {
            return Err(err);
        }
    }

    #[cfg(target_os = "linux")]
    {
        let rc = unsafe {
            libc::syscall(
                libc::SYS_renameat2,
                libc::AT_FDCWD,
                from_c.as_ptr(),
                libc::AT_FDCWD,
                to_c.as_ptr(),
                libc::RENAME_NOREPLACE,
            )
        };
        if rc == 0 {
            return Ok(());
        }
        let err = io::Error::last_os_error();
        if err.raw_os_error() != Some(libc::EINVAL) && err.raw_os_error() != Some(libc::ENOSYS) {
            return Err(err);
        }
    }

    if path_exists_lexically(to) {
        return Err(io::Error::new(
            io::ErrorKind::AlreadyExists,
            format!("Destination already exists: {}", to.display()),
        ));
    }
    fs::rename(from, to)
}

pub fn create_folder(parent_dir: &str, base_name: Option<&str>) -> ExplorerResult<FileEntry> {
    let parent = resolve_input_path(parent_dir);
    let desired = base_name.unwrap_or("New folder").trim();
    let base = if desired.is_empty() { "New folder" } else { desired };
    let target = generate_unique_path(&parent, base, true, false);
    fs::create_dir(&target)?;
    build_file_entry(&target)
}

pub fn create_file(parent_dir: &str, file_name: &str, initial_content: Option<&str>) -> ExplorerResult<FileEntry> {
    let parent = resolve_input_path(parent_dir);
    let desired = if file_name.trim().is_empty() {
        "New Text Document.txt"
    } else {
        file_name.trim()
    };
    let target = generate_unique_path(&parent, desired, false, false);
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)?;
    use std::io::Write;
    file.write_all(initial_content.unwrap_or("").as_bytes())?;
    build_file_entry(&target)
}

pub fn rename_item(source_path: &str, new_name: &str) -> ExplorerResult<FileEntry> {
    let trimmed = new_name.trim();
    if trimmed.is_empty() || trimmed.contains('/') || trimmed.contains('\0') {
        return Err(ExplorerError::InvalidInput(
            "A file name can't be empty or contain '/' characters.".to_string(),
        ));
    }
    let src = resolve_input_path(source_path);
    if !path_exists_lexically(&src) {
        return Err(ExplorerError::NotFound(src.to_string_lossy().to_string()));
    }
    let parent = src
        .parent()
        .ok_or_else(|| ExplorerError::InvalidInput("Cannot rename root volume".to_string()))?;
    let dst = parent.join(trimmed);
    if dst == src {
        return build_file_entry(&src);
    }
    // Allow case-only rename when `src` and `dst` resolve to the exact same inode on a case-insensitive volume
    let same_case_only_inode = src.to_string_lossy().to_lowercase() == dst.to_string_lossy().to_lowercase()
        && match (fs::symlink_metadata(&src), fs::symlink_metadata(&dst)) {
            (Ok(ms), Ok(md)) => ms.dev() == md.dev() && ms.ino() == md.ino(),
            _ => false,
        };
    if same_case_only_inode {
        fs::rename(&src, &dst)?;
    } else {
        atomic_rename_no_overwrite(&src, &dst).map_err(|e| {
            if e.kind() == io::ErrorKind::AlreadyExists {
                ExplorerError::InvalidInput(format!(
                    "An item named '{}' already exists in this location.",
                    trimmed
                ))
            } else {
                ExplorerError::from(e)
            }
        })?;
    }
    build_file_entry(&dst)
}

/// Recursively copies `src` to `dst`, preserving symbolic links (file, directory, and broken symlinks)
/// as symbolic links rather than dereferencing them.
pub fn copy_recursive_with_hook<F>(
    src: &Path,
    dst: &Path,
    on_before_entry: &mut F,
) -> io::Result<()>
where
    F: FnMut(&Path, &Path) -> io::Result<()>,
{
    on_before_entry(src, dst)?;
    let sym = fs::symlink_metadata(src)?;
    let ft = sym.file_type();
    if ft.is_symlink() {
        if let Some(parent) = dst.parent() {
            fs::create_dir_all(parent)?;
        }
        let target = fs::read_link(src)?;
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&target, dst)?;
        }
        return Ok(());
    }

    if ft.is_dir() {
        fs::create_dir_all(dst)?;
        for entry in fs::read_dir(src)? {
            let entry = entry?;
            let child_dst = dst.join(entry.file_name());
            copy_recursive_with_hook(&entry.path(), &child_dst, on_before_entry)?;
        }
        let _ = fs::set_permissions(dst, sym.permissions());
    } else {
        if let Some(parent) = dst.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::copy(src, dst)?;
    }
    Ok(())
}

pub fn copy_recursive(src: &Path, dst: &Path) -> io::Result<()> {
    let mut noop = |_: &Path, _: &Path| Ok(());
    copy_recursive_with_hook(src, dst, &mut noop)
}

pub(crate) fn remove_any(path: &Path) -> io::Result<()> {
    let sym = fs::symlink_metadata(path)?;
    if sym.file_type().is_symlink() || !sym.is_dir() {
        fs::remove_file(path)
    } else {
        fs::remove_dir_all(path)
    }
}

fn undo_backup_storage_dir() -> PathBuf {
    let dir = trash_storage_root().join("undo_backups");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn undo_backup_manifest_file() -> PathBuf {
    undo_backup_storage_dir().join("manifest.json")
}

fn load_undo_backup_manifest() -> HashMap<String, UndoBackupRecord> {
    fs::read_to_string(undo_backup_manifest_file())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_undo_backup_manifest(map: &HashMap<String, UndoBackupRecord>) -> io::Result<()> {
    let json = serde_json::to_string_pretty(map).unwrap_or_else(|_| "{}".to_string());
    let dir = undo_backup_storage_dir();
    let tmp = unique_temp_sibling(&dir, "ubak_manifest");
    fs::write(&tmp, json)?;
    fs::rename(&tmp, undo_backup_manifest_file())
}

pub fn cleanup_stale_undo_backups(max_age_ms: i64) -> usize {
    let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let cutoff = now_ms().saturating_sub(max_age_ms);
    let mut manifest = load_undo_backup_manifest();
    let mut removed = 0usize;
    let stale_ids: Vec<String> = manifest
        .iter()
        .filter_map(|(id, rec)| {
            if rec.created_at_ms < cutoff || !path_exists_lexically(Path::new(&rec.vault_path)) {
                Some(id.clone())
            } else {
                None
            }
        })
        .collect();

    for id in stale_ids {
        if let Some(rec) = manifest.remove(&id) {
            let p = PathBuf::from(&rec.vault_path);
            if path_exists_lexically(&p) {
                let _ = remove_any(&p);
            }
            removed += 1;
        }
    }
    if removed > 0 {
        let _ = save_undo_backup_manifest(&manifest);
    }
    removed
}

fn move_raw_no_overwrite(src: &Path, dst: &Path) -> ExplorerResult<()> {
    if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent)?;
    }
    match atomic_rename_no_overwrite(src, dst) {
        Ok(()) => Ok(()),
        Err(err) if err.raw_os_error() == Some(libc::EXDEV) => {
            let dst_parent = dst.parent().ok_or_else(|| {
                ExplorerError::InvalidInput(format!("Invalid destination path: {}", dst.display()))
            })?;
            let staging = unique_temp_sibling(dst_parent, "vault_stage");
            if let Err(copy_err) = copy_recursive(src, &staging) {
                let _ = remove_any(&staging);
                return Err(copy_err.into());
            }
            if let Err(commit_err) = atomic_rename_no_overwrite(&staging, dst) {
                let _ = remove_any(&staging);
                return Err(commit_err.into());
            }
            remove_any(src)?;
            Ok(())
        }
        Err(err) => Err(err.into()),
    }
}

pub(crate) fn stash_path_into_undo_vault(source_on_disk: &Path, original_target: &Path) -> ExplorerResult<String> {
    let vault_dir = undo_backup_storage_dir();
    let ts = now_ms();
    let pid = std::process::id();
    let (backup_id, vault_path) = loop {
        let seq = TEMP_SEQ.fetch_add(1, AtomicOrdering::Relaxed);
        let id = format!("ubak_{}_{}_{}", ts, pid, seq);
        let cand = vault_dir.join(&id);
        if !path_exists_lexically(&cand) {
            break (id, cand);
        }
    };

    move_raw_no_overwrite(source_on_disk, &vault_path)?;

    let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut manifest = load_undo_backup_manifest();
    manifest.insert(
        backup_id.clone(),
        UndoBackupRecord {
            backup_id: backup_id.clone(),
            vault_path: vault_path.to_string_lossy().to_string(),
            original_path: original_target.to_string_lossy().to_string(),
            created_at_ms: ts,
        },
    );
    let _ = save_undo_backup_manifest(&manifest);
    Ok(backup_id)
}

fn restore_single_undo_backup(backup_id: &str, override_dest: Option<&Path>) -> ExplorerResult<PathBuf> {
    let rec = {
        let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let manifest = load_undo_backup_manifest();
        manifest.get(backup_id).cloned().ok_or_else(|| {
            ExplorerError::NotFound(format!("Undo backup record not found: {}", backup_id))
        })?
    };
    let vault_src = PathBuf::from(&rec.vault_path);
    if !path_exists_lexically(&vault_src) {
        let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let mut manifest = load_undo_backup_manifest();
        manifest.remove(backup_id);
        let _ = save_undo_backup_manifest(&manifest);
        return Err(ExplorerError::NotFound(format!(
            "Undo backup payload missing: {}",
            rec.vault_path
        )));
    }
    let target = override_dest
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from(&rec.original_path));
    move_raw_no_overwrite(&vault_src, &target)?;

    let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut manifest = load_undo_backup_manifest();
    manifest.remove(backup_id);
    let _ = save_undo_backup_manifest(&manifest);
    Ok(target)
}

pub fn restore_undo_backups(backup_ids: &[String]) -> ExplorerResult<Vec<String>> {
    let mut restored = Vec::with_capacity(backup_ids.len());
    for id in backup_ids {
        let target = restore_single_undo_backup(id, None)?;
        restored.push(target.to_string_lossy().to_string());
    }
    Ok(restored)
}

pub fn snapshot_undo_target_path(path: &Path) -> ExplorerResult<UndoTargetSnapshot> {
    let sym = fs::symlink_metadata(path)?;
    let is_symlink = sym.file_type().is_symlink();
    let is_dir = !is_symlink && sym.is_dir();
    let symlink_target = if is_symlink {
        fs::read_link(path).ok().map(|t| t.to_string_lossy().to_string())
    } else {
        None
    };
    let size = if is_dir { 0 } else { sym.len() };
    let modified_ms = system_time_to_ms(sym.modified());

    let mut tree_entries = 0u64;
    let mut tree_bytes = size;
    let mut tree_max_modified_ms = modified_ms;

    if is_dir {
        for (visited, entry) in WalkDir::new(path)
            .min_depth(1)
            .follow_links(false)
            .into_iter()
            .flatten()
            .enumerate()
        {
            if visited > 50_000 {
                break;
            }
            if entry.file_name().to_string_lossy() == ".DS_Store" {
                continue;
            }
            tree_entries += 1;
            if let Ok(m) = fs::symlink_metadata(entry.path()) {
                if !m.is_dir() {
                    tree_bytes = tree_bytes.saturating_add(m.len());
                }
                if let Some(ms) = system_time_to_ms(m.modified()) {
                    tree_max_modified_ms = Some(tree_max_modified_ms.map_or(ms, |cur| cur.max(ms)));
                }
            }
        }
    }

    Ok(UndoTargetSnapshot {
        path: path.to_string_lossy().to_string(),
        is_dir,
        is_symlink,
        symlink_target,
        inode: sym.ino(),
        dev: sym.dev(),
        size,
        modified_ms,
        tree_entries,
        tree_bytes,
        tree_max_modified_ms,
    })
}

pub fn snapshot_undo_target(raw_path: &str) -> ExplorerResult<UndoTargetSnapshot> {
    let resolved = resolve_input_path(raw_path);
    snapshot_undo_target_path(&resolved)
}

/// Checks a batch of previously created, copied, restored, or moved targets for external replacement or content modification.
pub fn check_undo_targets(targets: &[UndoTargetSnapshot]) -> ExplorerResult<BatchUndoCheck> {
    let mut existing_count = 0usize;
    let mut modified_or_replaced = Vec::new();
    let mut replaced_count = 0usize;
    let mut modified_count = 0usize;

    for snap in targets {
        let p = resolve_input_path(&snap.path);
        if !path_exists_lexically(&p) {
            continue;
        }
        existing_count += 1;
        let cur = snapshot_undo_target_path(&p)?;
        let symlink_matches = match (&cur.symlink_target, &snap.symlink_target) {
            (Some(a), Some(b)) => a == b,
            (None, None) => true,
            _ => !cur.is_symlink && !snap.is_symlink,
        };
        let identity_matches = cur.is_symlink == snap.is_symlink
            && cur.is_dir == snap.is_dir
            && cur.inode == snap.inode
            && cur.dev == snap.dev
            && symlink_matches;

        if !identity_matches {
            replaced_count += 1;
            modified_or_replaced.push(cur.path);
        } else if cur.is_dir {
            if cur.tree_entries != snap.tree_entries
                || cur.tree_bytes != snap.tree_bytes
                || cur.tree_max_modified_ms != snap.tree_max_modified_ms
            {
                modified_count += 1;
                modified_or_replaced.push(cur.path);
            }
        } else if !cur.is_symlink && (cur.size != snap.size || cur.modified_ms != snap.modified_ms)
        {
            modified_count += 1;
            modified_or_replaced.push(cur.path);
        }
    }

    Ok(BatchUndoCheck {
        existing_count,
        modified_or_replaced,
        replaced_count,
        modified_count,
    })
}

pub fn undo_copy_batch(items: &[CopyUndoItem]) -> ExplorerResult<UndoCopyBatchResult> {
    let mut redo_rev = Vec::with_capacity(items.len());
    let mut unredoable_rev = Vec::new();
    let mut undone_count = 0usize;

    for item in items.iter().rev() {
        let target = resolve_input_path(&item.copied_path);
        let target_str = target.to_string_lossy().to_string();

        if let Some(ref old_bak_id) = item.replaced_backup_id {
            let parent = target.parent().ok_or_else(|| {
                ExplorerError::InvalidInput(format!("Invalid target path: {}", target.display()))
            })?;
            fs::create_dir_all(parent)?;

            if path_exists_lexically(&target) {
                let temp_new = unique_temp_sibling(parent, "swap_new");
                fs::rename(&target, &temp_new)?;
                if let Err(restore_err) = restore_single_undo_backup(old_bak_id, Some(&target)) {
                    let _ = fs::rename(&temp_new, &target);
                    return Err(restore_err);
                }
                let new_bak_id = stash_path_into_undo_vault(&temp_new, &target)?;
                let restored_snapshot = snapshot_undo_target_path(&target).ok();
                undone_count += 1;
                redo_rev.push(CopyRedoItem {
                    target_path: target_str,
                    trash_id: None,
                    new_backup_id: Some(new_bak_id),
                    restored_snapshot,
                });
            } else {
                restore_single_undo_backup(old_bak_id, Some(&target))?;
                undone_count += 1;
                unredoable_rev.push(target_str);
            }
        } else if path_exists_lexically(&target) {
            let tr = trash_items(std::slice::from_ref(&target_str), false)?;
            if let Some(rec) = tr.trashed.into_iter().next() {
                undone_count += 1;
                redo_rev.push(CopyRedoItem {
                    target_path: target_str,
                    trash_id: Some(rec.trash_id),
                    new_backup_id: None,
                    restored_snapshot: None,
                });
            }
        }
    }

    redo_rev.reverse();
    unredoable_rev.reverse();
    Ok(UndoCopyBatchResult {
        redo_items: redo_rev,
        undone_count,
        unredoable_targets: unredoable_rev,
    })
}

pub fn redo_copy_batch(items: &[CopyRedoItem]) -> ExplorerResult<RedoCopyBatchResult> {
    let mut undo_items = Vec::with_capacity(items.len());
    let mut missing_targets = Vec::new();

    for item in items {
        let target = resolve_input_path(&item.target_path);
        let target_str = target.to_string_lossy().to_string();

        if let Some(ref new_bak_id) = item.new_backup_id {
            let parent = target.parent().ok_or_else(|| {
                ExplorerError::InvalidInput(format!("Invalid target path: {}", target.display()))
            })?;
            fs::create_dir_all(parent)?;

            let mut temp_old_opt = None;
            if path_exists_lexically(&target) {
                let temp_old = unique_temp_sibling(parent, "swap_old");
                fs::rename(&target, &temp_old)?;
                temp_old_opt = Some(temp_old);
            }

            match restore_single_undo_backup(new_bak_id, Some(&target)) {
                Ok(_) => {
                    let fresh_old_bak_id = if let Some(temp_old) = temp_old_opt {
                        Some(stash_path_into_undo_vault(&temp_old, &target)?)
                    } else {
                        None
                    };
                    let snap = snapshot_undo_target_path(&target).ok();
                    undo_items.push(CopyUndoItem {
                        copied_path: target_str,
                        replaced_backup_id: fresh_old_bak_id,
                        snapshot: snap,
                    });
                }
                Err(ExplorerError::NotFound(_)) => {
                    if let Some(temp_old) = temp_old_opt {
                        let _ = fs::rename(&temp_old, &target);
                    }
                    missing_targets.push(target_str);
                }
                Err(restore_err) => {
                    if let Some(temp_old) = temp_old_opt {
                        let _ = fs::rename(&temp_old, &target);
                    }
                    return Err(restore_err);
                }
            }
        } else if let Some(ref tid) = item.trash_id {
            let restored = restore_trash_items(std::slice::from_ref(tid))?;
            if let Some(pair) = restored.into_iter().next() {
                let snap = snapshot_undo_target(&pair.to).ok();
                undo_items.push(CopyUndoItem {
                    copied_path: pair.to,
                    replaced_backup_id: None,
                    snapshot: snap,
                });
            } else {
                missing_targets.push(target_str);
            }
        } else {
            missing_targets.push(target_str);
        }
    }

    Ok(RedoCopyBatchResult {
        undo_items,
        missing_targets,
    })
}

/// Executes a single planned copy/move using destination-volume staging and backup-before-replace
/// so a mid-transfer failure never destroys an existing target or source.
/// When an existing target at `dst` is replaced, preserves the old target in the undo backup vault
/// and returns `Ok(Some(backup_id))` so `⌘Z` can restore it losslessly.
fn execute_single_transfer_with_hook<F>(
    src: &Path,
    dst: &Path,
    is_move: bool,
    replace_existing: bool,
    force_staged_move: bool,
    hook: &mut F,
) -> ExplorerResult<Option<String>>
where
    F: FnMut(&Path, &Path) -> io::Result<()>,
{
    let dst_parent = dst.parent().ok_or_else(|| {
        ExplorerError::InvalidInput(format!("Invalid destination path: {}", dst.display()))
    })?;
    fs::create_dir_all(dst_parent)?;

    if !is_move {
        let staging = unique_temp_sibling(dst_parent, "stage");
        if let Err(copy_err) = copy_recursive_with_hook(src, &staging, hook) {
            let _ = remove_any(&staging);
            return Err(copy_err.into());
        }

        if replace_existing && path_exists_lexically(dst) {
            let backup = unique_temp_sibling(dst_parent, "bak");
            if let Err(bak_err) = fs::rename(dst, &backup) {
                let _ = remove_any(&staging);
                return Err(bak_err.into());
            }
            if let Err(commit_err) = atomic_rename_no_overwrite(&staging, dst) {
                let _ = fs::rename(&backup, dst);
                let _ = remove_any(&staging);
                return Err(commit_err.into());
            }
            let backup_id = stash_path_into_undo_vault(&backup, dst)?;
            return Ok(Some(backup_id));
        } else if let Err(commit_err) = atomic_rename_no_overwrite(&staging, dst) {
            let _ = remove_any(&staging);
            return Err(commit_err.into());
        }
        return Ok(None);
    }

    // Move operation
    if replace_existing && path_exists_lexically(dst) {
        let backup = unique_temp_sibling(dst_parent, "bak");
        fs::rename(dst, &backup)?;

        if !force_staged_move {
            match atomic_rename_no_overwrite(src, dst) {
                Ok(()) => {
                    let backup_id = stash_path_into_undo_vault(&backup, dst)?;
                    return Ok(Some(backup_id));
                }
                Err(err) if err.raw_os_error() == Some(libc::EXDEV) => {
                    // Fall through to cross-volume staged copy + backup rollback on failure
                }
                Err(err) => {
                    let _ = fs::rename(&backup, dst);
                    return Err(err.into());
                }
            }
        }

        let staging = unique_temp_sibling(dst_parent, "stage");
        if let Err(copy_err) = copy_recursive_with_hook(src, &staging, hook) {
            let _ = remove_any(&staging);
            let _ = fs::rename(&backup, dst);
            return Err(copy_err.into());
        }
        if let Err(commit_err) = atomic_rename_no_overwrite(&staging, dst) {
            let _ = remove_any(&staging);
            let _ = fs::rename(&backup, dst);
            return Err(commit_err.into());
        }
        remove_any(src)?;
        let backup_id = stash_path_into_undo_vault(&backup, dst)?;
        return Ok(Some(backup_id));
    }

    // Non-replacing move
    if !force_staged_move {
        match atomic_rename_no_overwrite(src, dst) {
            Ok(()) => return Ok(None),
            Err(err) if err.raw_os_error() == Some(libc::EXDEV) => {
                // Fall through to cross-volume staged copy
            }
            Err(err) => return Err(err.into()),
        }
    }

    let staging = unique_temp_sibling(dst_parent, "stage");
    if let Err(copy_err) = copy_recursive_with_hook(src, &staging, hook) {
        let _ = remove_any(&staging);
        return Err(copy_err.into());
    }
    if let Err(commit_err) = atomic_rename_no_overwrite(&staging, dst) {
        let _ = remove_any(&staging);
        return Err(commit_err.into());
    }
    remove_any(src)?;
    Ok(None)
}

struct PlannedTransfer {
    src: PathBuf,
    dst: PathBuf,
    replace_existing: bool,
    active: bool,
}

/// Core batch planner & executor shared by `transfer_items` and `transfer_pairs`.
/// Tracks intra-batch destination reservations so duplicate basenames in the same batch
/// never silently overwrite each other or receive colliding `- Copy` suffixes.
pub fn transfer_pairs_with_hook<F>(
    pairs: &[TransferredPair],
    is_move: bool,
    strategy: ConflictStrategy,
    same_path_duplicate_on_copy: bool,
    force_staged_move: bool,
    hook: &mut F,
) -> ExplorerResult<TransferResult>
where
    F: FnMut(&Path, &Path) -> io::Result<()>,
{
    let mut conflicts = Vec::new();
    let mut plan: Vec<PlannedTransfer> = Vec::new();
    let mut skipped = Vec::new();
    let mut reserved_keys: HashSet<String> = HashSet::new();
    let mut reserved_owner: HashMap<String, (usize, PathBuf)> = HashMap::new();
    let mut seen_move_sources: HashSet<PathBuf> = HashSet::new();

    for pair in pairs {
        let src = resolve_input_path(&pair.from);
        let sym = fs::symlink_metadata(&src)
            .map_err(|_| ExplorerError::NotFound(src.to_string_lossy().to_string()))?;
        let is_symlink = sym.file_type().is_symlink();
        let is_real_dir = !is_symlink && sym.is_dir();

        if is_move && !seen_move_sources.insert(src.clone()) {
            continue;
        }

        let candidate_dst = resolve_input_path(&pair.to);
        let dst_parent = candidate_dst.parent().ok_or_else(|| {
            ExplorerError::InvalidInput(format!(
                "Destination has no parent folder: {}",
                candidate_dst.display()
            ))
        })?;
        let Some(name_os) = candidate_dst.file_name() else {
            continue;
        };
        let name = name_os.to_string_lossy().to_string();

        // Prevent moving/copying a real directory inside itself
        if is_real_dir
            && (dst_parent == src || dst_parent.starts_with(&src) || candidate_dst.starts_with(&src))
        {
            return Err(ExplorerError::InvalidInput(format!(
                "The destination folder is a subfolder of the source folder '{}'.",
                src.file_name().unwrap_or_default().to_string_lossy()
            )));
        }

        // Same source and destination path
        if candidate_dst == src {
            if is_move || !same_path_duplicate_on_copy {
                skipped.push(src.to_string_lossy().to_string());
                continue;
            } else {
                let dup_dst = generate_unique_path_reserved(
                    dst_parent,
                    &name,
                    is_real_dir,
                    true,
                    &reserved_keys,
                );
                let key = collision_key(&dup_dst);
                let idx = plan.len();
                reserved_keys.insert(key.clone());
                reserved_owner.insert(key, (idx, src.clone()));
                plan.push(PlannedTransfer {
                    src,
                    dst: dup_dst,
                    replace_existing: false,
                    active: true,
                });
                continue;
            }
        }

        let cand_key = collision_key(&candidate_dst);
        let disk_conflict = path_exists_lexically(&candidate_dst);
        let batch_conflict = reserved_owner.get(&cand_key).cloned();

        let effective_strategy = if strategy == ConflictStrategy::Ask && pair.replace_target && disk_conflict && batch_conflict.is_none() {
            ConflictStrategy::Replace
        } else {
            strategy
        };

        if disk_conflict || batch_conflict.is_some() {
            match effective_strategy {
                ConflictStrategy::Ask => {
                    let src_meta = fs::metadata(&src).ok().or_else(|| Some(sym.clone()));
                    let (conflict_ref_path, conflict_kind, conflicting_src) = if disk_conflict {
                        (candidate_dst.as_path(), "existing".to_string(), None)
                    } else {
                        let prev = &batch_conflict.as_ref().unwrap().1;
                        (
                            prev.as_path(),
                            "intraBatch".to_string(),
                            Some(prev.to_string_lossy().to_string()),
                        )
                    };
                    let dst_meta = fs::metadata(conflict_ref_path)
                        .ok()
                        .or_else(|| fs::symlink_metadata(conflict_ref_path).ok());
                    conflicts.push(ConflictInfo {
                        source_path: src.to_string_lossy().to_string(),
                        dest_path: candidate_dst.to_string_lossy().to_string(),
                        name,
                        is_dir: is_real_dir,
                        source_size: src_meta.as_ref().map(|m| m.len()).unwrap_or(0),
                        dest_size: dst_meta.as_ref().map(|m| m.len()).unwrap_or(0),
                        source_modified_ms: src_meta.and_then(|m| system_time_to_ms(m.modified())),
                        dest_modified_ms: dst_meta.and_then(|m| system_time_to_ms(m.modified())),
                        conflict_kind,
                        conflicting_source_path: conflicting_src,
                    });
                }
                ConflictStrategy::Skip => {
                    skipped.push(src.to_string_lossy().to_string());
                }
                ConflictStrategy::Replace => {
                    if let Some((prev_idx, prev_src)) = batch_conflict {
                        // Supersede earlier intra-batch item targeting the exact same destination
                        // so `Move + Replace` never deletes the earlier source item!
                        plan[prev_idx].active = false;
                        skipped.push(prev_src.to_string_lossy().to_string());
                    }
                    let idx = plan.len();
                    reserved_keys.insert(cand_key.clone());
                    reserved_owner.insert(cand_key, (idx, src.clone()));
                    plan.push(PlannedTransfer {
                        src,
                        dst: candidate_dst,
                        replace_existing: disk_conflict,
                        active: true,
                    });
                }
                ConflictStrategy::KeepBoth => {
                    let unique_dst = generate_unique_path_reserved(
                        dst_parent,
                        &name,
                        is_real_dir,
                        true,
                        &reserved_keys,
                    );
                    let key = collision_key(&unique_dst);
                    let idx = plan.len();
                    reserved_keys.insert(key.clone());
                    reserved_owner.insert(key, (idx, src.clone()));
                    plan.push(PlannedTransfer {
                        src,
                        dst: unique_dst,
                        replace_existing: false,
                        active: true,
                    });
                }
            }
        } else {
            let idx = plan.len();
            reserved_keys.insert(cand_key.clone());
            reserved_owner.insert(cand_key, (idx, src.clone()));
            plan.push(PlannedTransfer {
                src,
                dst: candidate_dst,
                replace_existing: false,
                active: true,
            });
        }
    }

    if !conflicts.is_empty() && strategy == ConflictStrategy::Ask {
        return Ok(TransferResult {
            completed: Vec::new(),
            conflicts,
            skipped,
        });
    }

    let mut completed = Vec::new();
    for item in plan {
        if !item.active {
            continue;
        }
        let replaced_backup_id = execute_single_transfer_with_hook(
            &item.src,
            &item.dst,
            is_move,
            item.replace_existing,
            force_staged_move,
            hook,
        )?;
        let dest_snapshot = snapshot_undo_target_path(&item.dst).ok();
        completed.push(TransferredPair {
            from: item.src.to_string_lossy().to_string(),
            to: item.dst.to_string_lossy().to_string(),
            replace_target: replaced_backup_id.is_some(),
            replaced_backup_id,
            dest_snapshot,
            source_snapshot: None,
            target_snapshot: None,
        });
    }

    Ok(TransferResult {
        completed,
        conflicts: Vec::new(),
        skipped,
    })
}

pub fn transfer_pairs(
    pairs: &[TransferredPair],
    is_move: bool,
    strategy: ConflictStrategy,
) -> ExplorerResult<TransferResult> {
    let mut noop = |_: &Path, _: &Path| Ok(());
    transfer_pairs_with_hook(pairs, is_move, strategy, false, false, &mut noop)
}

pub fn transfer_items_with_hook<F>(
    sources: &[String],
    dest_dir: &str,
    is_move: bool,
    strategy: ConflictStrategy,
    force_staged_move: bool,
    hook: &mut F,
) -> ExplorerResult<TransferResult>
where
    F: FnMut(&Path, &Path) -> io::Result<()>,
{
    let dst_root = resolve_input_path(dest_dir);
    if !dst_root.is_dir() {
        return Err(ExplorerError::InvalidInput(format!(
            "Destination is not a folder: {}",
            dst_root.to_string_lossy()
        )));
    }

    let mut pairs = Vec::with_capacity(sources.len());
    for raw_src in sources {
        let src = resolve_input_path(raw_src);
        if !path_exists_lexically(&src) {
            return Err(ExplorerError::NotFound(src.to_string_lossy().to_string()));
        }
        let Some(name_os) = src.file_name() else {
            continue;
        };
        let target = dst_root.join(name_os);
        pairs.push(TransferredPair {
            from: src.to_string_lossy().to_string(),
            to: target.to_string_lossy().to_string(),
            ..Default::default()
        });
    }

    transfer_pairs_with_hook(&pairs, is_move, strategy, true, force_staged_move, hook)
}

pub fn transfer_items(
    sources: &[String],
    dest_dir: &str,
    is_move: bool,
    strategy: ConflictStrategy,
) -> ExplorerResult<TransferResult> {
    let mut noop = |_: &Path, _: &Path| Ok(());
    transfer_items_with_hook(sources, dest_dir, is_move, strategy, false, &mut noop)
}

/// Inspects a previously created file or folder before `Undo Create` trashes it,
/// verifying both inode/device identity and whether content/children were added afterward.
pub fn check_undo_create(
    raw_path: &str,
    expected_inode: u64,
    expected_dev: u64,
    expected_is_dir: bool,
    expected_size: u64,
    expected_modified_ms: Option<i64>,
) -> ExplorerResult<CreateUndoCheck> {
    let path = resolve_input_path(raw_path);
    let Ok(sym) = fs::symlink_metadata(&path) else {
        return Ok(CreateUndoCheck {
            exists: false,
            current_path: path.to_string_lossy().to_string(),
            is_dir: false,
            identity_matches: false,
            is_modified: false,
            child_count: 0,
            size: 0,
        });
    };

    let is_symlink = sym.file_type().is_symlink();
    let is_dir = !is_symlink && sym.is_dir();
    let identity_matches = !is_symlink
        && is_dir == expected_is_dir
        && sym.ino() == expected_inode
        && sym.dev() == expected_dev;

    let mut child_count = 0usize;
    let size = if is_dir { 0 } else { sym.len() };
    let cur_modified = system_time_to_ms(sym.modified());

    let is_modified = if !identity_matches {
        true
    } else if is_dir {
        if let Ok(rd) = fs::read_dir(&path) {
            child_count = rd
                .flatten()
                .filter(|e| e.file_name().to_string_lossy() != ".DS_Store")
                .count();
        }
        child_count > 0
    } else {
        size != expected_size || cur_modified != expected_modified_ms
    };

    Ok(CreateUndoCheck {
        exists: true,
        current_path: path.to_string_lossy().to_string(),
        is_dir,
        identity_matches,
        is_modified,
        child_count,
        size,
    })
}

fn manifest_file() -> PathBuf {
    trash_storage_root().join("manifest.json")
}

fn load_trash_manifest() -> HashMap<String, TrashedRecord> {
    let path = manifest_file();
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_trash_manifest(map: &HashMap<String, TrashedRecord>) -> io::Result<()> {
    let json = serde_json::to_string_pretty(map).unwrap_or_else(|_| "{}".to_string());
    let root = trash_storage_root();
    let tmp = unique_temp_sibling(&root, "trash_manifest");
    fs::write(&tmp, json)?;
    fs::rename(&tmp, manifest_file())
}

pub fn trash_items(paths: &[String], permanent: bool) -> ExplorerResult<TrashResult> {
    let mut trashed = Vec::new();
    let mut permanently_deleted = Vec::new();

    if permanent {
        for raw in paths {
            let p = resolve_input_path(raw);
            if p == Path::new("/") {
                return Err(ExplorerError::InvalidInput("Cannot delete root volume".to_string()));
            }
            if path_exists_lexically(&p) {
                remove_any(&p)?;
                permanently_deleted.push(p.to_string_lossy().to_string());
            }
        }
        return Ok(TrashResult {
            trashed,
            permanently_deleted,
        });
    }

    // Prefer ~/.Trash on macOS when present, otherwise ~/.macexplorer-trash/files
    let mac_trash = home_directory().join(".Trash");
    let files_dir = if cfg!(target_os = "macos") && mac_trash.is_dir() {
        mac_trash
    } else {
        trash_storage_root().join("files")
    };
    fs::create_dir_all(&files_dir)?;

    let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut manifest = load_trash_manifest();
    let ts = now_ms();
    let mut reserved_keys = HashSet::new();

    for (idx, raw) in paths.iter().enumerate() {
        let src = resolve_input_path(raw);
        if src == Path::new("/") {
            return Err(ExplorerError::InvalidInput("Cannot trash root volume".to_string()));
        }
        let Ok(sym) = fs::symlink_metadata(&src) else {
            continue;
        };
        let name = src
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "item".to_string());
        let is_dir = !sym.file_type().is_symlink() && sym.is_dir();
        let dst = generate_unique_path_reserved(&files_dir, &name, is_dir, false, &reserved_keys);
        reserved_keys.insert(collision_key(&dst));

        let mut noop = |_: &Path, _: &Path| Ok(());
        let _ = execute_single_transfer_with_hook(&src, &dst, true, false, false, &mut noop)?;

        let seq = TEMP_SEQ.fetch_add(1, AtomicOrdering::Relaxed);
        let trash_id = format!("trash_{}_{}_{}", ts, idx, seq);
        let rec = TrashedRecord {
            trash_id: trash_id.clone(),
            trash_path: dst.to_string_lossy().to_string(),
            original_path: src.to_string_lossy().to_string(),
            name,
            is_dir,
            deleted_at_ms: ts,
        };
        manifest.insert(trash_id, rec.clone());
        trashed.push(rec);
    }

    let _ = save_trash_manifest(&manifest);

    Ok(TrashResult {
        trashed,
        permanently_deleted,
    })
}

pub fn list_trash() -> ExplorerResult<Vec<FileEntry>> {
    let manifest = {
        let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        load_trash_manifest()
    };
    let mut entries = Vec::new();
    let mut tracked_paths = HashSet::new();

    for (id, rec) in &manifest {
        let p = PathBuf::from(&rec.trash_path);
        if path_exists_lexically(&p) {
            tracked_paths.insert(rec.trash_path.clone());
            if let Ok(mut entry) = build_file_entry(&p) {
                entry.name = rec.name.clone();
                entry.original_path = Some(rec.original_path.clone());
                entry.deleted_at_ms = Some(rec.deleted_at_ms);
                entry.trash_id = Some(id.clone());
                entries.push(entry);
            }
        }
    }

    // Also include untracked items already present in macOS ~/.Trash
    let mac_trash = home_directory().join(".Trash");
    if mac_trash.is_dir() {
        if let Ok(rd) = fs::read_dir(&mac_trash) {
            for item in rd.flatten() {
                let p = item.path();
                let p_str = p.to_string_lossy().to_string();
                if tracked_paths.contains(&p_str) {
                    continue;
                }
                let fname = item.file_name().to_string_lossy().to_string();
                if fname == ".DS_Store" {
                    continue;
                }
                if let Ok(mut entry) = build_file_entry(&p) {
                    entry.original_path = Some(home_directory().to_string_lossy().to_string());
                    entry.deleted_at_ms = entry.modified_ms;
                    entry.trash_id = Some(format!("native::{}", p_str));
                    entries.push(entry);
                }
            }
        }
    }

    entries.sort_by(|a, b| compare_opt_ms_desc(a.deleted_at_ms, b.deleted_at_ms));
    Ok(entries)
}

pub fn restore_trash_items(trash_ids: &[String]) -> ExplorerResult<Vec<TransferredPair>> {
    let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut manifest = load_trash_manifest();
    let mut restored = Vec::new();
    let mut reserved_keys = HashSet::new();

    for id in trash_ids {
        if let Some(native_path) = id.strip_prefix("native::") {
            let src = PathBuf::from(native_path);
            if let Ok(sym) = fs::symlink_metadata(&src) {
                let name = src
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_else(|| "Restored_Item".to_string());
                let is_dir = !sym.file_type().is_symlink() && sym.is_dir();
                let desktop = home_directory().join("Desktop");
                fs::create_dir_all(&desktop)?;
                let dest = generate_unique_path_reserved(&desktop, &name, is_dir, false, &reserved_keys);
                reserved_keys.insert(collision_key(&dest));
                let mut noop = |_: &Path, _: &Path| Ok(());
                let _ = execute_single_transfer_with_hook(&src, &dest, true, false, false, &mut noop)?;
                let dest_snapshot = snapshot_undo_target_path(&dest).ok();
                restored.push(TransferredPair {
                    from: native_path.to_string(),
                    to: dest.to_string_lossy().to_string(),
                    dest_snapshot,
                    ..Default::default()
                });
            }
            continue;
        }

        if let Some(rec) = manifest.get(id).cloned() {
            let src = PathBuf::from(&rec.trash_path);
            let Ok(sym) = fs::symlink_metadata(&src) else {
                manifest.remove(id);
                continue;
            };
            let orig = PathBuf::from(&rec.original_path);
            let parent = orig
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_else(home_directory);
            fs::create_dir_all(&parent)?;
            let name = orig
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or(rec.name);
            let is_dir = !sym.file_type().is_symlink() && sym.is_dir();
            let final_dst = generate_unique_path_reserved(&parent, &name, is_dir, false, &reserved_keys);
            reserved_keys.insert(collision_key(&final_dst));

            let mut noop = |_: &Path, _: &Path| Ok(());
            let _ = execute_single_transfer_with_hook(&src, &final_dst, true, false, false, &mut noop)?;
            manifest.remove(id);
            let dest_snapshot = snapshot_undo_target_path(&final_dst).ok();
            restored.push(TransferredPair {
                from: rec.trash_path,
                to: final_dst.to_string_lossy().to_string(),
                dest_snapshot,
                ..Default::default()
            });
        }
    }

    let _ = save_trash_manifest(&manifest);
    Ok(restored)
}

pub fn empty_trash() -> ExplorerResult<usize> {
    let _guard = MANIFEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut count = 0usize;
    let mut manifest = load_trash_manifest();

    for (_, rec) in manifest.drain() {
        let p = PathBuf::from(&rec.trash_path);
        if p.exists() || fs::symlink_metadata(&p).is_ok() {
            let _ = remove_any(&p);
            count += 1;
        }
    }
    let _ = save_trash_manifest(&manifest);

    let internal_files = trash_storage_root().join("files");
    if let Ok(rd) = fs::read_dir(&internal_files) {
        for item in rd.flatten() {
            if remove_any(&item.path()).is_ok() {
                count += 1;
            }
        }
    }

    Ok(count)
}

pub fn set_readonly(raw_path: &str, readonly: bool) -> ExplorerResult<FileEntry> {
    let p = resolve_input_path(raw_path);
    let meta = fs::metadata(&p)?;
    let mut perms = meta.permissions();
    perms.set_readonly(readonly);
    fs::set_permissions(&p, perms)?;
    build_file_entry(&p)
}

pub use std::os::unix::fs::MetadataExt as UnixMetaExt;
pub fn blocks_bytes(meta: &fs::Metadata) -> u64 {
    meta.blocks().saturating_mul(512)
}
