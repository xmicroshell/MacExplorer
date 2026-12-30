use crate::fs_ops::{
    atomic_rename_no_overwrite, blocks_bytes, build_file_entry, collision_key, compare_opt_ms_desc,
    find_existing_ancestor, format_unix_mode, generate_unique_path_reserved, home_directory,
    path_exists_lexically, remove_any, resolve_input_path, restore_undo_backups,
    snapshot_undo_target_path, stash_path_into_undo_vault, system_time_to_ms, unique_temp_sibling,
    ExplorerError, ExplorerResult,
};
use crate::models::*;
use md5::Md5;
use sha1::Sha1;
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use walkdir::WalkDir;

pub fn preview_file(raw_path: &str) -> ExplorerResult<FilePreview> {
    let path = resolve_input_path(raw_path);
    if !path.exists() && fs::symlink_metadata(&path).is_err() {
        return Err(ExplorerError::NotFound(path.to_string_lossy().to_string()));
    }

    let entry = build_file_entry(&path)?;
    if entry.is_dir && !entry.is_app_bundle {
        let child_count = fs::read_dir(&path)
            .map(|rd| rd.flatten().count())
            .unwrap_or(0);
        return Ok(FilePreview {
            path: entry.path,
            name: entry.name,
            preview_type: "directory".to_string(),
            language: "plaintext".to_string(),
            text_content: None,
            hex_dump: None,
            truncated: false,
            size: 0,
            line_count: None,
            archive_entries: None,
            child_count: Some(child_count),
        });
    }

    let ext = entry.extension.as_str();
    match ext {
        "png" | "jpg" | "jpeg" | "gif" | "svg" | "webp" | "ico" | "avif" | "bmp" => {
            return Ok(FilePreview {
                path: entry.path,
                name: entry.name,
                preview_type: "image".to_string(),
                language: ext.to_string(),
                text_content: None,
                hex_dump: None,
                truncated: false,
                size: entry.size,
                line_count: None,
                archive_entries: None,
                child_count: None,
            });
        }
        "mp4" | "webm" | "mov" => {
            return Ok(FilePreview {
                path: entry.path,
                name: entry.name,
                preview_type: "video".to_string(),
                language: ext.to_string(),
                text_content: None,
                hex_dump: None,
                truncated: false,
                size: entry.size,
                line_count: None,
                archive_entries: None,
                child_count: None,
            });
        }
        "mp3" | "wav" | "ogg" | "m4a" | "flac" => {
            return Ok(FilePreview {
                path: entry.path,
                name: entry.name,
                preview_type: "audio".to_string(),
                language: ext.to_string(),
                text_content: None,
                hex_dump: None,
                truncated: false,
                size: entry.size,
                line_count: None,
                archive_entries: None,
                child_count: None,
            });
        }
        "pdf" => {
            return Ok(FilePreview {
                path: entry.path,
                name: entry.name,
                preview_type: "pdf".to_string(),
                language: "pdf".to_string(),
                text_content: None,
                hex_dump: None,
                truncated: false,
                size: entry.size,
                line_count: None,
                archive_entries: None,
                child_count: None,
            });
        }
        "zip" => {
            if let Ok(file) = File::open(&path) {
                if let Ok(mut archive) = zip::ZipArchive::new(file) {
                    let total = archive.len();
                    let mut names = Vec::new();
                    for i in 0..total.min(100) {
                        if let Ok(zf) = archive.by_index(i) {
                            names.push(zf.name().to_string());
                        }
                    }
                    return Ok(FilePreview {
                        path: entry.path,
                        name: entry.name,
                        preview_type: "archive".to_string(),
                        language: "zip".to_string(),
                        text_content: None,
                        hex_dump: None,
                        truncated: total > 100,
                        size: entry.size,
                        line_count: None,
                        archive_entries: Some(names),
                        child_count: Some(total),
                    });
                }
            }
        }
        _ => {}
    }

    if entry.is_dir {
        let child_count = fs::read_dir(&path)
            .map(|rd| rd.flatten().count())
            .unwrap_or(0);
        return Ok(FilePreview {
            path: entry.path,
            name: entry.name,
            preview_type: "directory".to_string(),
            language: "app".to_string(),
            text_content: None,
            hex_dump: None,
            truncated: false,
            size: 0,
            line_count: None,
            archive_entries: None,
            child_count: Some(child_count),
        });
    }

    // Read up to 128 KB to inspect text or binary hex
    let max_bytes: usize = 128 * 1024;
    let mut f = File::open(&path)?;
    let mut buf = vec![0u8; (entry.size as usize).min(max_bytes)];
    let n = f.read(&mut buf)?;
    buf.truncate(n);
    let truncated = (entry.size as usize) > n;

    let sample_len = buf.len().min(4096);
    let has_nul = buf[..sample_len].contains(&0);

    if !has_nul {
        if let Ok(text) = std::str::from_utf8(&buf) {
            let line_count = text.lines().count();
            return Ok(FilePreview {
                path: entry.path,
                name: entry.name,
                preview_type: "text".to_string(),
                language: ext.to_string(),
                text_content: Some(text.to_string()),
                hex_dump: None,
                truncated,
                size: entry.size,
                line_count: Some(line_count),
                archive_entries: None,
                child_count: None,
            });
        }
    }

    // Binary hex dump of first 512 bytes
    let hex_slice = &buf[..buf.len().min(512)];
    let hex_dump = format_hex_dump(hex_slice);

    Ok(FilePreview {
        path: entry.path,
        name: entry.name,
        preview_type: "hex".to_string(),
        language: "hex".to_string(),
        text_content: None,
        hex_dump: Some(hex_dump),
        truncated: entry.size > 512,
        size: entry.size,
        line_count: None,
        archive_entries: None,
        child_count: None,
    })
}

fn format_hex_dump(bytes: &[u8]) -> String {
    let mut out = String::new();
    for (row_idx, chunk) in bytes.chunks(16).enumerate() {
        let offset = row_idx * 16;
        out.push_str(&format!("{:08x}  ", offset));
        for i in 0..16 {
            if i < chunk.len() {
                out.push_str(&format!("{:02x} ", chunk[i]));
            } else {
                out.push_str("   ");
            }
            if i == 7 {
                out.push(' ');
            }
        }
        out.push_str(" |");
        for &b in chunk {
            if (0x20..=0x7e).contains(&b) {
                out.push(b as char);
            } else {
                out.push('.');
            }
        }
        out.push_str("|\n");
    }
    out
}

pub fn get_properties(raw_path: &str) -> ExplorerResult<ItemProperties> {
    let path = resolve_input_path(raw_path);
    let sym_meta = fs::symlink_metadata(&path)?;
    let is_symlink = sym_meta.file_type().is_symlink();
    let meta = fs::metadata(&path).unwrap_or_else(|_| sym_meta.clone());
    let entry = build_file_entry(&path)?;

    let mut size_bytes = 0u64;
    let mut size_on_disk_bytes = 0u64;
    let mut file_count = 0u64;
    let mut folder_count = 0u64;

    if meta.is_dir() {
        for (idx, walk_item) in WalkDir::new(&path).min_depth(1).into_iter().flatten().enumerate() {
            if idx > 80_000 {
                break;
            }
            if let Ok(m) = walk_item.metadata() {
                if m.is_dir() {
                    folder_count += 1;
                } else {
                    file_count += 1;
                    size_bytes = size_bytes.saturating_add(m.len());
                    size_on_disk_bytes = size_on_disk_bytes.saturating_add(blocks_bytes(&m));
                }
            }
        }
    } else {
        size_bytes = meta.len();
        size_on_disk_bytes = blocks_bytes(&meta).max(size_bytes);
    }

    let mode = meta.permissions().mode();
    let (permissions, mode_octal) = format_unix_mode(mode, meta.is_dir(), is_symlink);

    Ok(ItemProperties {
        name: entry.name,
        path: entry.path,
        location: entry.parent_path,
        kind: entry.kind,
        category: entry.category,
        is_dir: meta.is_dir(),
        is_symlink,
        is_hidden: entry.is_hidden,
        is_readonly: entry.is_readonly,
        size_bytes,
        size_on_disk_bytes,
        file_count,
        folder_count,
        created_ms: system_time_to_ms(meta.created()),
        modified_ms: system_time_to_ms(meta.modified()),
        accessed_ms: system_time_to_ms(meta.accessed()),
        permissions,
        mode_octal,
    })
}

pub fn compute_checksums(raw_path: &str) -> ExplorerResult<FileChecksums> {
    let path = resolve_input_path(raw_path);
    if path.is_dir() {
        return Err(ExplorerError::InvalidInput(
            "Checksums can only be computed for files.".to_string(),
        ));
    }
    let mut file = File::open(&path)?;
    let mut md5_hasher = Md5::new();
    let mut sha1_hasher = Sha1::new();
    let mut sha256_hasher = Sha256::new();

    let mut buffer = [0u8; 64 * 1024];
    loop {
        let count = file.read(&mut buffer)?;
        if count == 0 {
            break;
        }
        md5_hasher.update(&buffer[..count]);
        sha1_hasher.update(&buffer[..count]);
        sha256_hasher.update(&buffer[..count]);
    }

    Ok(FileChecksums {
        path: path.to_string_lossy().to_string(),
        md5: hex::encode(md5_hasher.finalize()),
        sha1: hex::encode(sha1_hasher.finalize()),
        sha256: hex::encode(sha256_hasher.finalize()),
    })
}

pub fn compress_to_zip(sources: &[String], dest_zip_raw: Option<&str>) -> ExplorerResult<FileEntry> {
    if sources.is_empty() {
        return Err(ExplorerError::InvalidInput("No items selected to compress.".to_string()));
    }
    let first_src = resolve_input_path(&sources[0]);
    let parent_dir = first_src
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(home_directory);

    let zip_path = if let Some(custom) = dest_zip_raw {
        resolve_input_path(custom)
    } else {
        let stem = first_src
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "Archive".to_string());
        let base_zip = format!("{}.zip", stem);
        let mut candidate = parent_dir.join(&base_zip);
        let mut idx = 2;
        while candidate.exists() {
            candidate = parent_dir.join(format!("{} ({}).zip", stem, idx));
            idx += 1;
        }
        candidate
    };

    let zip_file = File::create(&zip_path)?;
    let mut zip_writer = zip::ZipWriter::new(zip_file);
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .unix_permissions(0o644);

    for raw in sources {
        let src = resolve_input_path(raw);
        if src == zip_path || !src.exists() {
            continue;
        }
        let base_parent = src.parent().unwrap_or(Path::new("/"));
        if src.is_dir() {
            for entry in WalkDir::new(&src).into_iter().flatten() {
                let ep = entry.path();
                let Ok(rel) = ep.strip_prefix(base_parent) else {
                    continue;
                };
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                if ep.is_dir() {
                    let _ = zip_writer.add_directory(format!("{}/", rel_str.trim_end_matches('/')), options);
                } else if ep.is_file() {
                    zip_writer
                        .start_file(rel_str, options)
                        .map_err(|e| ExplorerError::Io(e.to_string()))?;
                    let mut f = File::open(ep)?;
                    let mut buf = Vec::new();
                    f.read_to_end(&mut buf)?;
                    zip_writer.write_all(&buf)?;
                }
            }
        } else if src.is_file() {
            let name = src
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "file".to_string());
            zip_writer
                .start_file(name, options)
                .map_err(|e| ExplorerError::Io(e.to_string()))?;
            let mut f = File::open(&src)?;
            let mut buf = Vec::new();
            f.read_to_end(&mut buf)?;
            zip_writer.write_all(&buf)?;
        }
    }

    zip_writer
        .finish()
        .map_err(|e| ExplorerError::Io(e.to_string()))?;
    build_file_entry(&zip_path)
}

fn ensure_dir_tracking_roots(dir: &Path, created_roots: &mut Vec<PathBuf>) -> std::io::Result<()> {
    if path_exists_lexically(dir) {
        return fs::create_dir_all(dir);
    }
    let mut cur = dir;
    let mut shallowest_missing = dir.to_path_buf();
    while !path_exists_lexically(cur) {
        shallowest_missing = cur.to_path_buf();
        match cur.parent() {
            Some(p) if !p.as_os_str().is_empty() && p != cur => cur = p,
            _ => break,
        }
    }
    fs::create_dir_all(dir)?;
    if !created_roots.iter().any(|r| shallowest_missing.starts_with(r)) {
        created_roots.push(shallowest_missing);
    }
    Ok(())
}

struct PlannedZipEntry {
    index: usize,
    is_dir: bool,
    dst: PathBuf,
    replace_existing: bool,
    active: bool,
}

pub fn extract_zip(
    zip_raw: &str,
    dest_dir_raw: Option<&str>,
    strategy: ConflictStrategy,
) -> ExplorerResult<ExtractZipResult> {
    let zip_path = resolve_input_path(zip_raw);
    let file = File::open(&zip_path)?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| ExplorerError::Io(e.to_string()))?;

    let target_dir = match dest_dir_raw.map(str::trim).filter(|s| !s.is_empty()) {
        Some(d) => resolve_input_path(d),
        None => {
            let parent = zip_path
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_else(home_directory);
            let stem = zip_path
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "Extracted".to_string());
            let mut cand = parent.join(&stem);
            let mut idx = 2;
            while path_exists_lexically(&cand) {
                cand = parent.join(format!("{} ({})", stem, idx));
                idx += 1;
            }
            cand
        }
    };

    if path_exists_lexically(&target_dir) && !target_dir.is_dir() {
        return Err(ExplorerError::InvalidInput(format!(
            "Destination path is an existing file, not a folder: {}",
            target_dir.display()
        )));
    }

    let zip_display = zip_path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();

    // Phase 1: Plan & detect both disk conflicts and intra-archive duplicate name conflicts (zero disk writes)
    let mut conflicts = Vec::new();
    let mut plan: Vec<PlannedZipEntry> = Vec::new();
    let mut skipped_count = 0usize;
    let mut reserved_keys: HashSet<String> = HashSet::new();
    let mut reserved_dir_keys: HashSet<String> = HashSet::new();
    let mut reserved_owner: HashMap<String, (usize, String, u64)> = HashMap::new();

    for i in 0..archive.len() {
        let zf = archive
            .by_index(i)
            .map_err(|e| ExplorerError::Io(e.to_string()))?;
        let Some(safe_rel) = zf.enclosed_name().map(|p| p.to_path_buf()) else {
            continue;
        };
        if safe_rel.as_os_str().is_empty() {
            continue;
        }
        let is_dir = zf.is_dir() || zf.name().ends_with('/');
        let src_size = zf.size();
        drop(zf);

        let candidate_dst = target_dir.join(&safe_rel);
        let entry_source_label = format!("{}::{}", zip_display, safe_rel.to_string_lossy());

        // Validate intermediate directory prefixes inside target_dir aren't blocked by existing regular files
        let mut anc_opt = candidate_dst.parent();
        while let Some(anc) = anc_opt {
            if anc == target_dir || !anc.starts_with(&target_dir) {
                break;
            }
            if path_exists_lexically(anc) && !anc.is_dir() {
                return Err(ExplorerError::InvalidInput(format!(
                    "Cannot extract into '{}' because '{}' is an existing file.",
                    target_dir.display(),
                    anc.display()
                )));
            }
            reserved_dir_keys.insert(collision_key(anc));
            anc_opt = anc.parent();
        }

        if is_dir {
            let cand_key = collision_key(&candidate_dst);
            if path_exists_lexically(&candidate_dst) {
                if candidate_dst.is_dir() {
                    // Merging into an existing subfolder is standard archive extraction behavior (not a conflict)
                    reserved_dir_keys.insert(cand_key);
                } else {
                    // Existing regular file/symlink blocks a directory entry of the same name
                    let name = candidate_dst
                        .file_name()
                        .unwrap_or_default()
                        .to_string_lossy()
                        .to_string();
                    match strategy {
                        ConflictStrategy::Ask => {
                            let dst_meta = fs::symlink_metadata(&candidate_dst).ok();
                            conflicts.push(ConflictInfo {
                                source_path: entry_source_label,
                                dest_path: candidate_dst.to_string_lossy().to_string(),
                                name,
                                is_dir: true,
                                source_size: 0,
                                dest_size: dst_meta.as_ref().map(|m| m.len()).unwrap_or(0),
                                source_modified_ms: None,
                                dest_modified_ms: dst_meta
                                    .and_then(|m| system_time_to_ms(m.modified())),
                                conflict_kind: "existing".to_string(),
                                conflicting_source_path: None,
                            });
                        }
                        ConflictStrategy::Skip => {
                            skipped_count += 1;
                        }
                        ConflictStrategy::Replace => {
                            reserved_dir_keys.insert(cand_key);
                            plan.push(PlannedZipEntry {
                                index: i,
                                is_dir: true,
                                dst: candidate_dst,
                                replace_existing: true,
                                active: true,
                            });
                        }
                        ConflictStrategy::KeepBoth => {
                            let Some(dst_parent) = candidate_dst.parent() else {
                                continue;
                            };
                            let mut all_reserved = reserved_keys.clone();
                            all_reserved.extend(reserved_dir_keys.iter().cloned());
                            let unique_dst = generate_unique_path_reserved(
                                dst_parent,
                                &name,
                                true,
                                true,
                                &all_reserved,
                            );
                            reserved_dir_keys.insert(collision_key(&unique_dst));
                            plan.push(PlannedZipEntry {
                                index: i,
                                is_dir: true,
                                dst: unique_dst,
                                replace_existing: false,
                                active: true,
                            });
                        }
                    }
                }
            } else {
                reserved_dir_keys.insert(cand_key);
                plan.push(PlannedZipEntry {
                    index: i,
                    is_dir: true,
                    dst: candidate_dst,
                    replace_existing: false,
                    active: true,
                });
            }
            continue;
        }

        let Some(dst_parent) = candidate_dst.parent() else {
            continue;
        };
        let Some(name_os) = candidate_dst.file_name() else {
            continue;
        };
        let name = name_os.to_string_lossy().to_string();
        let cand_key = collision_key(&candidate_dst);
        let disk_conflict = path_exists_lexically(&candidate_dst);
        let batch_conflict = reserved_owner.get(&cand_key).cloned();
        let dir_batch_conflict = reserved_dir_keys.contains(&cand_key);

        if disk_conflict || batch_conflict.is_some() || dir_batch_conflict {
            match strategy {
                ConflictStrategy::Ask => {
                    let (dest_size, dest_mod, conflict_kind, conflicting_src) = if disk_conflict {
                        let dst_meta = fs::metadata(&candidate_dst)
                            .ok()
                            .or_else(|| fs::symlink_metadata(&candidate_dst).ok());
                        (
                            dst_meta.as_ref().map(|m| m.len()).unwrap_or(0),
                            dst_meta.and_then(|m| system_time_to_ms(m.modified())),
                            "existing".to_string(),
                            None,
                        )
                    } else if let Some((_, prev_src, prev_sz)) = batch_conflict {
                        (prev_sz, None, "intraBatch".to_string(), Some(prev_src))
                    } else {
                        (0, None, "intraBatch".to_string(), None)
                    };
                    conflicts.push(ConflictInfo {
                        source_path: entry_source_label,
                        dest_path: candidate_dst.to_string_lossy().to_string(),
                        name,
                        is_dir: false,
                        source_size: src_size,
                        dest_size,
                        source_modified_ms: None,
                        dest_modified_ms: dest_mod,
                        conflict_kind,
                        conflicting_source_path: conflicting_src,
                    });
                }
                ConflictStrategy::Skip => {
                    skipped_count += 1;
                }
                ConflictStrategy::Replace => {
                    if dir_batch_conflict {
                        return Err(ExplorerError::InvalidInput(format!(
                            "Archive contains conflicting directory and file named '{}'.",
                            name
                        )));
                    }
                    if let Some((prev_idx, _, _)) = batch_conflict {
                        plan[prev_idx].active = false;
                        skipped_count += 1;
                    }
                    let idx = plan.len();
                    reserved_keys.insert(cand_key.clone());
                    reserved_owner.insert(cand_key, (idx, entry_source_label, src_size));
                    plan.push(PlannedZipEntry {
                        index: i,
                        is_dir: false,
                        dst: candidate_dst,
                        replace_existing: disk_conflict,
                        active: true,
                    });
                }
                ConflictStrategy::KeepBoth => {
                    let mut all_reserved = reserved_keys.clone();
                    all_reserved.extend(reserved_dir_keys.iter().cloned());
                    let unique_dst = generate_unique_path_reserved(
                        dst_parent,
                        &name,
                        false,
                        true,
                        &all_reserved,
                    );
                    let key = collision_key(&unique_dst);
                    let idx = plan.len();
                    reserved_keys.insert(key.clone());
                    reserved_owner.insert(key, (idx, entry_source_label, src_size));
                    plan.push(PlannedZipEntry {
                        index: i,
                        is_dir: false,
                        dst: unique_dst,
                        replace_existing: false,
                        active: true,
                    });
                }
            }
        } else {
            let idx = plan.len();
            reserved_keys.insert(cand_key.clone());
            reserved_owner.insert(cand_key, (idx, entry_source_label, src_size));
            plan.push(PlannedZipEntry {
                index: i,
                is_dir: false,
                dst: candidate_dst,
                replace_existing: false,
                active: true,
            });
        }
    }

    if !conflicts.is_empty() && strategy == ConflictStrategy::Ask {
        return Ok(ExtractZipResult {
            target_dir: build_file_entry(&target_dir).ok(),
            target_dir_path: target_dir.to_string_lossy().to_string(),
            conflicts,
            undo_items: Vec::new(),
            extracted_count: 0,
            skipped_count,
        });
    }

    let active_indices: Vec<usize> = (0..plan.len()).filter(|&k| plan[k].active).collect();
    if active_indices.is_empty() && path_exists_lexically(&target_dir) {
        return Ok(ExtractZipResult {
            target_dir: build_file_entry(&target_dir).ok(),
            target_dir_path: target_dir.to_string_lossy().to_string(),
            conflicts: Vec::new(),
            undo_items: Vec::new(),
            extracted_count: 0,
            skipped_count,
        });
    }

    // Phase 2: Decompress all active file entries into a staging directory on the destination volume
    let stage_parent = PathBuf::from(find_existing_ancestor(&target_dir.to_string_lossy()));
    let stage_root = unique_temp_sibling(&stage_parent, "zipstage");
    fs::create_dir_all(&stage_root)?;

    let staged_files = match (|| -> ExplorerResult<HashMap<usize, PathBuf>> {
        let mut map = HashMap::new();
        for &k in &active_indices {
            if plan[k].is_dir {
                continue;
            }
            let mut zf = archive
                .by_index(plan[k].index)
                .map_err(|e| ExplorerError::Io(e.to_string()))?;
            let stage_file = stage_root.join(format!("entry_{k}"));
            let mut outfile = File::create(&stage_file)?;
            std::io::copy(&mut zf, &mut outfile)?;
            if let Some(mode) = zf.unix_mode() {
                let safe_mode = (mode & 0o777) | 0o600;
                let _ = fs::set_permissions(&stage_file, fs::Permissions::from_mode(safe_mode));
            }
            map.insert(k, stage_file);
        }
        Ok(map)
    })() {
        Ok(m) => m,
        Err(e) => {
            let _ = remove_any(&stage_root);
            return Err(e);
        }
    };

    // Phase 3: Commit directories & staged files into target_dir with undo-vault backups and rollback on failure
    let mut created_roots: Vec<PathBuf> = Vec::new();
    let mut committed_items: Vec<(PathBuf, Option<String>)> = Vec::new();
    let mut extracted_count = 0usize;

    let commit_result: ExplorerResult<()> = (|| {
        if !path_exists_lexically(&target_dir) {
            ensure_dir_tracking_roots(&target_dir, &mut created_roots)?;
        }

        for &k in &active_indices {
            let item = &plan[k];
            if item.is_dir {
                if item.replace_existing && path_exists_lexically(&item.dst) {
                    let parent = item.dst.parent().ok_or_else(|| {
                        ExplorerError::InvalidInput("Invalid destination directory".to_string())
                    })?;
                    let backup = unique_temp_sibling(parent, "zbak");
                    fs::rename(&item.dst, &backup)?;
                    if let Err(dir_err) = fs::create_dir_all(&item.dst) {
                        let _ = fs::rename(&backup, &item.dst);
                        return Err(dir_err.into());
                    }
                    let bak_id = stash_path_into_undo_vault(&backup, &item.dst)?;
                    committed_items.push((item.dst.clone(), Some(bak_id)));
                } else {
                    ensure_dir_tracking_roots(&item.dst, &mut created_roots)?;
                }
                extracted_count += 1;
            } else {
                let parent = item.dst.parent().ok_or_else(|| {
                    ExplorerError::InvalidInput("Invalid destination file path".to_string())
                })?;
                ensure_dir_tracking_roots(parent, &mut created_roots)?;
                let stage_file = &staged_files[&k];

                if item.replace_existing && path_exists_lexically(&item.dst) {
                    let backup = unique_temp_sibling(parent, "zbak");
                    fs::rename(&item.dst, &backup)?;
                    if let Err(commit_err) = atomic_rename_no_overwrite(stage_file, &item.dst) {
                        let _ = fs::rename(&backup, &item.dst);
                        return Err(commit_err.into());
                    }
                    let bak_id = stash_path_into_undo_vault(&backup, &item.dst)?;
                    committed_items.push((item.dst.clone(), Some(bak_id)));
                } else {
                    atomic_rename_no_overwrite(stage_file, &item.dst)?;
                    committed_items.push((item.dst.clone(), None));
                }
                extracted_count += 1;
            }
        }
        Ok(())
    })();

    let _ = remove_any(&stage_root);

    if let Err(err) = commit_result {
        for (dst, bak_opt) in committed_items.into_iter().rev() {
            let _ = remove_any(&dst);
            if let Some(bak_id) = bak_opt {
                let _ = restore_undo_backups(&[bak_id]);
            }
        }
        for root in created_roots.into_iter().rev() {
            let _ = remove_any(&root);
        }
        return Err(err);
    }

    // Build item-level undo entries (newly created subtree roots + files placed/replaced inside pre-existing dirs)
    let mut undo_items = Vec::new();
    for root_dir in &created_roots {
        undo_items.push(CopyUndoItem {
            copied_path: root_dir.to_string_lossy().to_string(),
            replaced_backup_id: None,
            snapshot: snapshot_undo_target_path(root_dir).ok(),
        });
    }
    for (dst_path, replaced_backup_id) in committed_items {
        if created_roots.iter().any(|r| dst_path.starts_with(r)) {
            continue;
        }
        undo_items.push(CopyUndoItem {
            copied_path: dst_path.to_string_lossy().to_string(),
            replaced_backup_id,
            snapshot: snapshot_undo_target_path(&dst_path).ok(),
        });
    }

    let target_entry = build_file_entry(&target_dir)?;
    let target_dir_path = target_entry.path.clone();
    Ok(ExtractZipResult {
        target_dir: Some(target_entry),
        target_dir_path,
        conflicts: Vec::new(),
        undo_items,
        extracted_count,
        skipped_count,
    })
}

pub fn search_files(params: &SearchQuery) -> ExplorerResult<Vec<FileEntry>> {
    let root = resolve_input_path(&params.root_path);
    if !root.exists() {
        return Err(ExplorerError::NotFound(root.to_string_lossy().to_string()));
    }
    let needle = params.query.trim().to_ascii_lowercase();
    let max_results = params.max_results.unwrap_or(250).min(1000);
    let max_depth = if params.recursive { 8 } else { 1 };

    let mut matches = Vec::new();
    let walker = WalkDir::new(&root)
        .min_depth(1)
        .max_depth(max_depth)
        .into_iter()
        .filter_entry(|e| {
            if params.include_hidden {
                return true;
            }
            let name = e.file_name().to_string_lossy();
            !name.starts_with('.') && name != "node_modules" && name != "target"
        });

    for (visited, item) in walker.flatten().enumerate() {
        if visited > 35_000 || matches.len() >= max_results {
            break;
        }
        let name = item.file_name().to_string_lossy().to_ascii_lowercase();
        if !needle.is_empty() && !name.contains(&needle) {
            continue;
        }
        if let Ok(entry) = build_file_entry(item.path()) {
            if let Some(ref cat) = params.category_filter {
                if !cat.is_empty() && cat != "all" && &entry.category != cat {
                    continue;
                }
            }
            matches.push(entry);
        }
    }

    Ok(matches)
}

pub fn list_gallery_images() -> ExplorerResult<Vec<FileEntry>> {
    let home = home_directory();
    let roots = [
        home.join("Pictures"),
        home.join("Desktop"),
        home.join("Downloads"),
    ];
    let mut images = Vec::new();

    for r in roots {
        if !r.is_dir() {
            continue;
        }
        for item in WalkDir::new(&r).min_depth(1).max_depth(4).into_iter().flatten() {
            if images.len() >= 200 {
                break;
            }
            if item.file_type().is_dir() {
                continue;
            }
            if let Ok(entry) = build_file_entry(item.path()) {
                if entry.category == "image" && !entry.is_hidden {
                    images.push(entry);
                }
            }
        }
    }

    images.sort_by(|a, b| compare_opt_ms_desc(a.modified_ms, b.modified_ms));
    Ok(images)
}

pub fn list_recent_files() -> ExplorerResult<Vec<FileEntry>> {
    let home = home_directory();
    let roots = [
        home.join("Desktop"),
        home.join("Documents"),
        home.join("Downloads"),
        home.join("Pictures"),
    ];
    let mut files = Vec::new();

    for r in roots {
        if !r.is_dir() {
            continue;
        }
        for item in WalkDir::new(&r).min_depth(1).max_depth(3).into_iter().flatten() {
            if files.len() >= 120 {
                break;
            }
            if item.file_type().is_dir() {
                continue;
            }
            let fname = item.file_name().to_string_lossy();
            if fname.starts_with('.') {
                continue;
            }
            if let Ok(entry) = build_file_entry(item.path()) {
                if !entry.is_hidden && !entry.is_dir {
                    files.push(entry);
                }
            }
        }
    }

    files.sort_by(|a, b| compare_opt_ms_desc(a.modified_ms, b.modified_ms));
    files.truncate(30);
    Ok(files)
}

pub fn open_with_system(raw_path: &str) -> ExplorerResult<String> {
    let path = resolve_input_path(raw_path);
    if !path.exists() {
        return Err(ExplorerError::NotFound(path.to_string_lossy().to_string()));
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("/usr/bin/open")
            .arg(&path)
            .spawn()
            .map_err(|e| ExplorerError::Io(e.to_string()))?;
        return Ok(format!("Opened '{}' via macOS LaunchServices", path.display()));
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = Command::new("xdg-open").arg(&path).spawn();
        Ok(format!("Requested system open for '{}'", path.display()))
    }
}

pub fn reveal_paths_in_finder(raw_paths: &[String]) -> ExplorerResult<String> {
    let mut valid_paths = Vec::new();
    for raw in raw_paths {
        let p = resolve_input_path(raw);
        if p.exists() || p.symlink_metadata().is_ok() {
            valid_paths.push(p);
        }
    }
    if valid_paths.is_empty() {
        let missing = raw_paths.first().cloned().unwrap_or_default();
        return Err(ExplorerError::NotFound(missing));
    }

    #[cfg(target_os = "macos")]
    {
        let str_args: Vec<String> = valid_paths
            .iter()
            .map(|p| p.to_string_lossy().to_string())
            .collect();

        // Target com.apple.finder directly via AppleEvents so this never loops back into NSFileViewer
        let script = r#"on run argv
            set targetItems to {}
            repeat with p in argv
                set end of targetItems to (POSIX file (contents of p))
            end repeat
            tell application id "com.apple.finder"
                reveal targetItems
                activate
            end tell
        end run"#;

        let osa_ok = Command::new("/usr/bin/osascript")
            .arg("-e")
            .arg(script)
            .arg("--")
            .args(&str_args)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);

        if !osa_ok {
            Command::new("/usr/bin/open")
                .args(["-R", "-b", "com.apple.finder"])
                .args(&valid_paths)
                .spawn()
                .map_err(|e| ExplorerError::Io(e.to_string()))?;
        }
        return Ok(format!(
            "Revealed {} item(s) in macOS Finder",
            valid_paths.len()
        ));
    }

    #[cfg(not(target_os = "macos"))]
    {
        let first = &valid_paths[0];
        let target = if first.is_dir() {
            first.clone()
        } else {
            first
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_else(|| first.clone())
        };
        let _ = Command::new("xdg-open").arg(&target).spawn();
        Ok(format!(
            "Revealed '{}' in system file manager",
            target.display()
        ))
    }
}

pub fn reveal_in_finder(raw_path: &str) -> ExplorerResult<String> {
    reveal_paths_in_finder(&[raw_path.to_string()])
}

#[cfg(target_os = "macos")]
fn macos_app_search_dirs() -> Vec<PathBuf> {
    let home = home_directory();
    vec![
        PathBuf::from("/System/Applications/Utilities"),
        PathBuf::from("/System/Applications"),
        PathBuf::from("/Applications/Utilities"),
        PathBuf::from("/Applications"),
        home.join("Applications"),
        home.join("Applications/Home Manager Apps"),
    ]
}

#[cfg(target_os = "macos")]
fn find_macos_app_bundle(bundle_names: &[&str]) -> Option<PathBuf> {
    let dirs = macos_app_search_dirs();
    for bundle in bundle_names {
        for dir in &dirs {
            let candidate = dir.join(bundle);
            if candidate.exists() {
                return Some(candidate);
            }
        }
    }
    None
}

#[cfg(not(target_os = "macos"))]
fn find_executable_in_path(bin_name: &str) -> Option<PathBuf> {
    if let Some(paths) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&paths) {
            let full = dir.join(bin_name);
            if full.is_file() {
                return Some(full);
            }
        }
    }
    for fallback_dir in ["/usr/bin", "/usr/local/bin", "/bin"] {
        let full = Path::new(fallback_dir).join(bin_name);
        if full.is_file() {
            return Some(full);
        }
    }
    None
}

pub fn list_terminal_apps() -> Vec<TerminalAppInfo> {
    #[cfg(target_os = "macos")]
    {
        let known_specs: &[(&str, &str, &[&str], bool)] = &[
            ("terminal", "Terminal", &["Terminal.app"], true),
            ("iterm2", "iTerm2", &["iTerm.app", "iTerm2.app"], false),
            ("tabby", "Tabby", &["Tabby.app"], false),
            ("warp", "Warp", &["Warp.app", "WarpPreview.app"], false),
            ("ghostty", "Ghostty", &["Ghostty.app"], false),
            ("wezterm", "WezTerm", &["WezTerm.app"], false),
            ("alacritty", "Alacritty", &["Alacritty.app"], false),
            ("kitty", "kitty", &["kitty.app"], false),
            ("hyper", "Hyper", &["Hyper.app"], false),
            ("wave", "Wave Terminal", &["Wave.app"], false),
            ("rio", "Rio", &["Rio.app"], false),
            ("cmux", "cmux", &["cmux.app"], false),
        ];

        let mut seen_paths = HashSet::new();
        let mut installed_list = Vec::new();
        let mut uninstalled_list = Vec::new();

        for (id, name, bundles, is_default) in known_specs {
            if let Some(found_path) = find_macos_app_bundle(bundles) {
                let path_str = found_path.to_string_lossy().to_string();
                seen_paths.insert(path_str.to_ascii_lowercase());
                installed_list.push(TerminalAppInfo {
                    id: (*id).to_string(),
                    name: (*name).to_string(),
                    app_path: path_str,
                    installed: true,
                    is_default: *is_default,
                });
            } else if *is_default {
                installed_list.push(TerminalAppInfo {
                    id: (*id).to_string(),
                    name: (*name).to_string(),
                    app_path: "/System/Applications/Utilities/Terminal.app".to_string(),
                    installed: true,
                    is_default: true,
                });
            } else {
                uninstalled_list.push(TerminalAppInfo {
                    id: (*id).to_string(),
                    name: (*name).to_string(),
                    app_path: format!("/Applications/{}", bundles[0]),
                    installed: false,
                    is_default: false,
                });
            }
        }

        // Also dynamically discover any additional installed *Term*.app bundles in /Applications or ~/Applications
        let home = home_directory();
        for scan_dir in [PathBuf::from("/Applications"), home.join("Applications")] {
            if let Ok(rd) = fs::read_dir(&scan_dir) {
                for entry in rd.flatten() {
                    let p = entry.path();
                    let Some(ext) = p.extension().and_then(|e| e.to_str()) else {
                        continue;
                    };
                    if !ext.eq_ignore_ascii_case("app") {
                        continue;
                    }
                    let path_str = p.to_string_lossy().to_string();
                    if seen_paths.contains(&path_str.to_ascii_lowercase()) {
                        continue;
                    }
                    let stem = p
                        .file_stem()
                        .and_then(|s| s.to_str())
                        .unwrap_or_default()
                        .to_string();
                    let lower = stem.to_ascii_lowercase();
                    if (lower.contains("term") || lower.contains("shell"))
                        && !lower.contains("macexplorer")
                    {
                        seen_paths.insert(path_str.to_ascii_lowercase());
                        installed_list.push(TerminalAppInfo {
                            id: format!("app:{}", path_str),
                            name: stem,
                            app_path: path_str,
                            installed: true,
                            is_default: false,
                        });
                    }
                }
            }
        }

        installed_list.extend(uninstalled_list);
        installed_list
    }
    #[cfg(not(target_os = "macos"))]
    {
        let linux_specs: &[(&str, &str, &[&str])] = &[
            ("tabby", "Tabby", &["tabby"]),
            ("ghostty", "Ghostty", &["ghostty"]),
            ("wezterm", "WezTerm", &["wezterm"]),
            ("alacritty", "Alacritty", &["alacritty"]),
            ("kitty", "kitty", &["kitty"]),
            ("warp", "Warp", &["warp-terminal"]),
            ("gnome-terminal", "GNOME Terminal", &["gnome-terminal"]),
            ("konsole", "Konsole", &["konsole"]),
            ("xfce4-terminal", "XFCE Terminal", &["xfce4-terminal"]),
            ("xterm", "XTerm", &["xterm"]),
            ("iterm2", "iTerm2 (macOS)", &["iterm2"]),
        ];

        let default_path = find_executable_in_path("x-terminal-emulator")
            .or_else(|| find_executable_in_path("gnome-terminal"))
            .or_else(|| find_executable_in_path("xterm"))
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| "System Default Terminal".to_string());

        let mut installed_list = vec![TerminalAppInfo {
            id: "terminal".to_string(),
            name: "Terminal".to_string(),
            app_path: default_path,
            installed: true,
            is_default: true,
        }];
        let mut uninstalled_list = Vec::new();

        for (id, name, bins) in linux_specs {
            let found = bins.iter().find_map(|b| find_executable_in_path(b));
            if let Some(p) = found {
                installed_list.push(TerminalAppInfo {
                    id: (*id).to_string(),
                    name: (*name).to_string(),
                    app_path: p.to_string_lossy().to_string(),
                    installed: true,
                    is_default: false,
                });
            } else {
                uninstalled_list.push(TerminalAppInfo {
                    id: (*id).to_string(),
                    name: (*name).to_string(),
                    app_path: bins[0].to_string(),
                    installed: false,
                    is_default: false,
                });
            }
        }

        installed_list.extend(uninstalled_list);
        installed_list
    }
}

pub fn open_in_terminal(raw_path: &str, terminal_app: Option<&str>) -> ExplorerResult<String> {
    let path = resolve_input_path(raw_path);
    let dir = if path.is_dir() {
        path
    } else {
        path.parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(home_directory)
    };
    let pref = terminal_app.unwrap_or("default").trim();

    #[cfg(target_os = "macos")]
    {
        let open_default_macos_terminal = |target_dir: &Path| -> ExplorerResult<String> {
            let app_arg = find_macos_app_bundle(&["Terminal.app"])
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_else(|| "Terminal".to_string());
            Command::new("/usr/bin/open")
                .arg("-a")
                .arg(&app_arg)
                .arg(target_dir)
                .spawn()
                .map_err(|e| ExplorerError::Io(e.to_string()))?;
            Ok(format!("Opened Terminal at '{}'", target_dir.display()))
        };

        if pref.is_empty() || pref.eq_ignore_ascii_case("default") || pref.eq_ignore_ascii_case("terminal") {
            return open_default_macos_terminal(&dir);
        }

        match pref {
            "tabby" => {
                let Some(bundle) = find_macos_app_bundle(&["Tabby.app"]) else {
                    return open_default_macos_terminal(&dir);
                };
                let cli_bin = bundle.join("Contents/MacOS/Tabby");
                let spawned = if cli_bin.is_file() {
                    Command::new(&cli_bin).arg("open").arg(&dir).spawn()
                } else {
                    Command::new("/usr/bin/open")
                        .arg("-a")
                        .arg(&bundle)
                        .args(["--args", "open"])
                        .arg(&dir)
                        .spawn()
                };
                spawned.map_err(|e| ExplorerError::Io(e.to_string()))?;
                return Ok(format!("Opened Tabby at '{}'", dir.display()));
            }
            "wezterm" => {
                let Some(bundle) = find_macos_app_bundle(&["WezTerm.app"]) else {
                    return open_default_macos_terminal(&dir);
                };
                let cli_bin = bundle.join("Contents/MacOS/wezterm");
                let spawned = if cli_bin.is_file() {
                    Command::new(&cli_bin)
                        .args(["start", "--cwd"])
                        .arg(&dir)
                        .spawn()
                } else {
                    Command::new("/usr/bin/open")
                        .args(["-n", "-a"])
                        .arg(&bundle)
                        .args(["--args", "start", "--cwd"])
                        .arg(&dir)
                        .spawn()
                };
                spawned.map_err(|e| ExplorerError::Io(e.to_string()))?;
                return Ok(format!("Opened WezTerm at '{}'", dir.display()));
            }
            "alacritty" => {
                let Some(bundle) = find_macos_app_bundle(&["Alacritty.app"]) else {
                    return open_default_macos_terminal(&dir);
                };
                Command::new("/usr/bin/open")
                    .args(["-n", "-a"])
                    .arg(&bundle)
                    .args(["--args", "--working-directory"])
                    .arg(&dir)
                    .spawn()
                    .map_err(|e| ExplorerError::Io(e.to_string()))?;
                return Ok(format!("Opened Alacritty at '{}'", dir.display()));
            }
            "kitty" => {
                let Some(bundle) = find_macos_app_bundle(&["kitty.app"]) else {
                    return open_default_macos_terminal(&dir);
                };
                let cli_bin = bundle.join("Contents/MacOS/kitty");
                let spawned = if cli_bin.is_file() {
                    Command::new(&cli_bin)
                        .args(["--single-instance", "--directory"])
                        .arg(&dir)
                        .spawn()
                } else {
                    Command::new("/usr/bin/open")
                        .args(["-n", "-a"])
                        .arg(&bundle)
                        .args(["--args", "--directory"])
                        .arg(&dir)
                        .spawn()
                };
                spawned.map_err(|e| ExplorerError::Io(e.to_string()))?;
                return Ok(format!("Opened kitty at '{}'", dir.display()));
            }
            "rio" => {
                let Some(bundle) = find_macos_app_bundle(&["Rio.app"]) else {
                    return open_default_macos_terminal(&dir);
                };
                Command::new("/usr/bin/open")
                    .args(["-n", "-a"])
                    .arg(&bundle)
                    .args(["--args", "--working-dir"])
                    .arg(&dir)
                    .spawn()
                    .map_err(|e| ExplorerError::Io(e.to_string()))?;
                return Ok(format!("Opened Rio at '{}'", dir.display()));
            }
            "iterm2" | "warp" | "ghostty" | "hyper" | "wave" | "cmux" => {
                let bundles: &[&str] = match pref {
                    "iterm2" => &["iTerm.app", "iTerm2.app"],
                    "warp" => &["Warp.app", "WarpPreview.app"],
                    "ghostty" => &["Ghostty.app"],
                    "hyper" => &["Hyper.app"],
                    "wave" => &["Wave.app"],
                    "cmux" => &["cmux.app"],
                    _ => &["Terminal.app"],
                };
                let Some(bundle) = find_macos_app_bundle(bundles) else {
                    return open_default_macos_terminal(&dir);
                };
                Command::new("/usr/bin/open")
                    .arg("-a")
                    .arg(&bundle)
                    .arg(&dir)
                    .spawn()
                    .map_err(|e| ExplorerError::Io(e.to_string()))?;
                let label = bundle
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or(pref);
                return Ok(format!("Opened {} at '{}'", label, dir.display()));
            }
            other => {
                let raw_custom = other
                    .strip_prefix("app:")
                    .or_else(|| other.strip_prefix("custom:"))
                    .unwrap_or(other)
                    .trim();
                if raw_custom.is_empty() {
                    return open_default_macos_terminal(&dir);
                }
                let resolved_custom = resolve_input_path(raw_custom);
                if raw_custom.to_ascii_lowercase().ends_with(".app") || resolved_custom.is_dir() {
                    let target_app = if resolved_custom.exists() {
                        resolved_custom.to_string_lossy().to_string()
                    } else {
                        raw_custom.to_string()
                    };
                    Command::new("/usr/bin/open")
                        .arg("-a")
                        .arg(&target_app)
                        .arg(&dir)
                        .spawn()
                        .map_err(|e| ExplorerError::Io(e.to_string()))?;
                    return Ok(format!("Opened {} at '{}'", raw_custom, dir.display()));
                } else if resolved_custom.is_file() {
                    Command::new(&resolved_custom)
                        .current_dir(&dir)
                        .spawn()
                        .map_err(|e| ExplorerError::Io(e.to_string()))?;
                    return Ok(format!("Opened {} at '{}'", raw_custom, dir.display()));
                } else {
                    Command::new("/usr/bin/open")
                        .arg("-a")
                        .arg(raw_custom)
                        .arg(&dir)
                        .spawn()
                        .map_err(|e| ExplorerError::Io(e.to_string()))?;
                    return Ok(format!("Opened {} at '{}'", raw_custom, dir.display()));
                }
            }
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        if !pref.is_empty()
            && !pref.eq_ignore_ascii_case("default")
            && !pref.eq_ignore_ascii_case("terminal")
        {
            let raw_custom = pref
                .strip_prefix("app:")
                .or_else(|| pref.strip_prefix("custom:"))
                .unwrap_or(pref)
                .trim();
            let bin = match raw_custom {
                "warp" => "warp-terminal",
                other => other,
            };
            let launch_res = match bin {
                "tabby" => Command::new("tabby").arg("open").arg(&dir).spawn(),
                "wezterm" => Command::new("wezterm")
                    .args(["start", "--cwd"])
                    .arg(&dir)
                    .spawn(),
                "alacritty" => Command::new("alacritty")
                    .arg("--working-directory")
                    .arg(&dir)
                    .spawn(),
                "kitty" => Command::new("kitty").arg("--directory").arg(&dir).spawn(),
                "gnome-terminal" => Command::new("gnome-terminal")
                    .arg(format!("--working-directory={}", dir.display()))
                    .spawn(),
                "konsole" => Command::new("konsole").arg("--workdir").arg(&dir).spawn(),
                custom_bin => Command::new(custom_bin).current_dir(&dir).spawn(),
            };
            if launch_res.is_ok() {
                return Ok(format!("Opened {} at '{}'", bin, dir.display()));
            }
        }

        for bin in [
            "x-terminal-emulator",
            "gnome-terminal",
            "konsole",
            "xfce4-terminal",
            "kitty",
            "alacritty",
            "wezterm",
            "tabby",
        ] {
            if Command::new(bin).current_dir(&dir).spawn().is_ok() {
                return Ok(format!("Opened {} at '{}'", bin, dir.display()));
            }
        }
        Ok(format!("Terminal target ready: cd \"{}\"", dir.display()))
    }
}

pub fn open_folders_in_finder(raw_paths: &[String]) -> ExplorerResult<String> {
    let mut valid_paths: Vec<PathBuf> = Vec::new();
    for raw in raw_paths {
        let p = resolve_input_path(raw);
        if p.exists() || p.symlink_metadata().is_ok() {
            valid_paths.push(p);
        }
    }
    if valid_paths.is_empty() {
        let missing = raw_paths.first().cloned().unwrap_or_default();
        return Err(ExplorerError::NotFound(missing));
    }

    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("/usr/bin/open")
            .args(["-b", "com.apple.finder"])
            .args(&valid_paths)
            .spawn();
        return Ok(format!(
            "Opened {} folder(s) in macOS Finder",
            valid_paths.len()
        ));
    }

    #[cfg(not(target_os = "macos"))]
    {
        let _ = Command::new("xdg-open").arg(&valid_paths[0]).spawn();
        Ok(format!("Opened '{}' in system file manager", valid_paths[0].display()))
    }
}

#[cfg(target_os = "macos")]
mod macos_launch_services {
    use std::ffi::{c_char, c_void};
    use std::path::PathBuf;
    use std::process::Command;
    use std::ptr;

    type CFStringRef = *const c_void;
    type CFTypeRef = *const c_void;
    type CFAllocatorRef = *const c_void;
    type CFIndex = isize;
    type CFStringEncoding = u32;
    type LSRolesMask = u32;
    type OSStatus = i32;

    const K_CF_STRING_ENCODING_UTF8: CFStringEncoding = 0x0800_0100;
    const K_LS_ROLES_VIEWER: LSRolesMask = 0x0000_0002;
    const K_LS_ROLES_ALL: LSRolesMask = 0xFFFF_FFFF;

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFPreferencesAnyApplication: CFStringRef;
        static kCFPreferencesCurrentUser: CFStringRef;
        static kCFPreferencesAnyHost: CFStringRef;
        static kCFPreferencesCurrentHost: CFStringRef;

        fn CFStringCreateWithBytes(
            alloc: CFAllocatorRef,
            bytes: *const u8,
            num_bytes: CFIndex,
            encoding: CFStringEncoding,
            is_external_representation: u8,
        ) -> CFStringRef;
        fn CFStringGetCString(
            the_string: CFStringRef,
            buffer: *mut c_char,
            buffer_size: CFIndex,
            encoding: CFStringEncoding,
        ) -> u8;
        fn CFRelease(cf: CFTypeRef);
        fn CFPreferencesSetValue(
            key: CFStringRef,
            value: CFTypeRef,
            application_id: CFStringRef,
            user_name: CFStringRef,
            host_name: CFStringRef,
        );
        fn CFPreferencesSynchronize(
            application_id: CFStringRef,
            user_name: CFStringRef,
            host_name: CFStringRef,
        ) -> u8;
    }

    #[link(name = "CoreServices", kind = "framework")]
    extern "C" {
        fn LSCopyDefaultRoleHandlerForContentType(
            in_content_type: CFStringRef,
            in_role: LSRolesMask,
        ) -> CFStringRef;
        fn LSSetDefaultRoleHandlerForContentType(
            in_content_type: CFStringRef,
            in_role: LSRolesMask,
            in_handler_bundle_id: CFStringRef,
        ) -> OSStatus;
    }

    struct CfStr(CFStringRef);

    impl CfStr {
        fn new(s: &str) -> Option<Self> {
            let ptr = unsafe {
                CFStringCreateWithBytes(
                    ptr::null(),
                    s.as_ptr(),
                    s.len() as CFIndex,
                    K_CF_STRING_ENCODING_UTF8,
                    0,
                )
            };
            if ptr.is_null() {
                None
            } else {
                Some(Self(ptr))
            }
        }
    }

    impl Drop for CfStr {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe { CFRelease(self.0) };
            }
        }
    }

    fn current_app_bundle_path() -> Option<PathBuf> {
        let exe = std::env::current_exe().ok()?;
        let mut cur = exe.as_path();
        while let Some(parent) = cur.parent() {
            if let Some(ext) = parent.extension().and_then(|e| e.to_str()) {
                if ext.eq_ignore_ascii_case("app") {
                    return Some(parent.to_path_buf());
                }
            }
            cur = parent;
        }
        None
    }

    pub fn ensure_current_bundle_registered() {
        let lsregister = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";
        if let Some(bundle) = current_app_bundle_path() {
            let _ = Command::new(lsregister).arg("-f").arg(bundle).status();
        }
    }

    pub fn query_folder_role_handler() -> Option<String> {
        let uti = CfStr::new("public.folder")?;
        unsafe {
            let raw = LSCopyDefaultRoleHandlerForContentType(uti.0, K_LS_ROLES_VIEWER);
            let raw = if raw.is_null() {
                LSCopyDefaultRoleHandlerForContentType(uti.0, K_LS_ROLES_ALL)
            } else {
                raw
            };
            if raw.is_null() {
                return None;
            }
            let mut buf = [0u8; 256];
            let ok = CFStringGetCString(
                raw,
                buf.as_mut_ptr() as *mut c_char,
                buf.len() as CFIndex,
                K_CF_STRING_ENCODING_UTF8,
            );
            CFRelease(raw);
            if ok == 0 {
                return None;
            }
            let nul_pos = buf.iter().position(|&b| b == 0).unwrap_or(buf.len());
            let s = String::from_utf8_lossy(&buf[..nul_pos]).trim().to_string();
            if s.is_empty() {
                None
            } else {
                Some(s)
            }
        }
    }

    pub fn apply_folder_handler_and_nsfileviewer(bundle_id: Option<&str>) {
        if bundle_id.is_some() {
            ensure_current_bundle_registered();
        }

        // 1. Synchronize NSFileViewer across CFPreferences global domains (AnyHost & CurrentHost)
        if let Some(key) = CfStr::new("NSFileViewer") {
            let val_cf = bundle_id.and_then(CfStr::new);
            let val_ptr = val_cf.as_ref().map(|c| c.0).unwrap_or(ptr::null());
            unsafe {
                CFPreferencesSetValue(
                    key.0,
                    val_ptr,
                    kCFPreferencesAnyApplication,
                    kCFPreferencesCurrentUser,
                    kCFPreferencesAnyHost,
                );
                let _ = CFPreferencesSynchronize(
                    kCFPreferencesAnyApplication,
                    kCFPreferencesCurrentUser,
                    kCFPreferencesAnyHost,
                );
                CFPreferencesSetValue(
                    key.0,
                    val_ptr,
                    kCFPreferencesAnyApplication,
                    kCFPreferencesCurrentUser,
                    kCFPreferencesCurrentHost,
                );
                let _ = CFPreferencesSynchronize(
                    kCFPreferencesAnyApplication,
                    kCFPreferencesCurrentUser,
                    kCFPreferencesCurrentHost,
                );
            }
        }

        // 2. Register LaunchServices default role handler for public.folder & public.directory
        //    (powers "Open Downloads Folder" in Edge/Chrome, Archive Utility folder auto-open, etc.)
        let target_handler = bundle_id.unwrap_or("com.apple.finder");
        if let Some(handler_cf) = CfStr::new(target_handler) {
            for content_type in ["public.folder", "public.directory"] {
                if let Some(uti_cf) = CfStr::new(content_type) {
                    unsafe {
                        let _ = LSSetDefaultRoleHandlerForContentType(
                            uti_cf.0,
                            K_LS_ROLES_ALL,
                            handler_cf.0,
                        );
                        let _ = LSSetDefaultRoleHandlerForContentType(
                            uti_cf.0,
                            K_LS_ROLES_VIEWER,
                            handler_cf.0,
                        );
                    }
                }
            }
        }
    }
}

pub fn get_default_file_viewer_status() -> ExplorerResult<DefaultFileViewerStatus> {
    #[cfg(target_os = "macos")]
    {
        let mut ns_viewer = String::new();
        if let Ok(output) = Command::new("/usr/bin/defaults")
            .args(["read", "-g", "NSFileViewer"])
            .output()
        {
            if output.status.success() {
                ns_viewer = String::from_utf8_lossy(&output.stdout).trim().to_string();
            }
        }

        let ls_handler = macos_launch_services::query_folder_role_handler().unwrap_or_default();

        if ns_viewer.eq_ignore_ascii_case("com.macexplorer.explorer")
            || ls_handler.eq_ignore_ascii_case("com.macexplorer.explorer")
        {
            return Ok(DefaultFileViewerStatus {
                is_mac_explorer: true,
                current_viewer: "com.macexplorer.explorer".to_string(),
            });
        }

        if !ns_viewer.is_empty() && !ns_viewer.eq_ignore_ascii_case("com.apple.finder") {
            return Ok(DefaultFileViewerStatus {
                is_mac_explorer: false,
                current_viewer: ns_viewer,
            });
        }

        if !ls_handler.is_empty() && !ls_handler.eq_ignore_ascii_case("com.apple.finder") {
            return Ok(DefaultFileViewerStatus {
                is_mac_explorer: false,
                current_viewer: ls_handler,
            });
        }

        return Ok(DefaultFileViewerStatus {
            is_mac_explorer: false,
            current_viewer: "com.apple.finder".to_string(),
        });
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(DefaultFileViewerStatus {
            is_mac_explorer: false,
            current_viewer: "com.apple.finder".to_string(),
        })
    }
}

pub fn is_macexplorer_default_file_viewer() -> bool {
    get_default_file_viewer_status()
        .map(|s| s.is_mac_explorer)
        .unwrap_or(false)
}

pub fn set_default_file_viewer(enable: bool) -> ExplorerResult<String> {
    #[cfg(target_os = "macos")]
    {
        if enable {
            Command::new("/usr/bin/defaults")
                .args([
                    "write",
                    "-g",
                    "NSFileViewer",
                    "-string",
                    "com.macexplorer.explorer",
                ])
                .status()
                .map_err(|e| ExplorerError::Io(e.to_string()))?;
            macos_launch_services::apply_folder_handler_and_nsfileviewer(Some(
                "com.macexplorer.explorer",
            ));
            return Ok(
                "NSFileViewer & LaunchServices public.folder set to com.macexplorer.explorer"
                    .to_string(),
            );
        } else {
            let _ = Command::new("/usr/bin/defaults")
                .args(["delete", "-g", "NSFileViewer"])
                .status();
            let _ = Command::new("/usr/bin/defaults")
                .args(["delete", "NSGlobalDomain", "NSFileViewer"])
                .status();
            macos_launch_services::apply_folder_handler_and_nsfileviewer(None);
            return Ok(
                "Restored macOS Finder for NSFileViewer & LaunchServices public.folder".to_string(),
            );
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(if enable {
            "NSFileViewer enabled (macOS runtime setting)".to_string()
        } else {
            "NSFileViewer reset to Finder".to_string()
        })
    }
}

const MAX_EDITABLE_TEXT_BYTES: u64 = 8 * 1024 * 1024; // 8 MB safety ceiling for modal quick editor

fn detect_editor_language(name: &str, ext: &str) -> String {
    let lower_name = name.to_ascii_lowercase();
    match lower_name.as_str() {
        "dockerfile" | "containerfile" => return "Dockerfile".to_string(),
        "makefile" | "gnumakefile" => return "Makefile".to_string(),
        "cmakelists.txt" => return "CMake".to_string(),
        ".gitignore" | ".gitattributes" | ".dockerignore" | ".npmrc" | ".editorconfig" => {
            return "Config".to_string()
        }
        ".zshrc" | ".bashrc" | ".bash_profile" | ".zprofile" | ".profile" => {
            return "Shell Script".to_string()
        }
        _ => {}
    }

    match ext.to_ascii_lowercase().as_str() {
        "rs" => "Rust",
        "ts" | "mts" | "cts" => "TypeScript",
        "tsx" => "TypeScript React",
        "js" | "mjs" | "cjs" => "JavaScript",
        "jsx" => "JavaScript React",
        "json" => "JSON",
        "jsonl" | "ndjson" => "JSON Lines",
        "md" | "markdown" | "mdx" => "Markdown",
        "py" | "pyi" => "Python",
        "go" => "Go",
        "java" => "Java",
        "kt" | "kts" => "Kotlin",
        "swift" => "Swift",
        "c" | "h" => "C",
        "cc" | "cpp" | "cxx" | "hpp" | "hxx" => "C++",
        "cs" => "C#",
        "html" | "htm" => "HTML",
        "css" | "scss" | "less" => "CSS",
        "vue" => "Vue",
        "svelte" => "Svelte",
        "yaml" | "yml" => "YAML",
        "toml" => "TOML",
        "xml" | "plist" | "svg" => "XML",
        "sql" => "SQL",
        "sh" | "bash" | "zsh" | "fish" => "Shell Script",
        "ps1" => "PowerShell",
        "rb" => "Ruby",
        "php" => "PHP",
        "lua" => "Lua",
        "csv" | "tsv" => "CSV",
        "ini" | "cfg" | "conf" | "env" | "properties" => "Config",
        "log" => "Log",
        _ => "Plain Text",
    }
    .to_string()
}

pub fn read_text_file(raw_path: &str) -> ExplorerResult<TextDocumentPayload> {
    let path = resolve_input_path(raw_path);
    if !path.exists() && fs::symlink_metadata(&path).is_err() {
        return Err(ExplorerError::NotFound(path.to_string_lossy().to_string()));
    }

    let entry = build_file_entry(&path)?;
    if entry.is_dir {
        return Err(ExplorerError::InvalidInput(
            "Cannot open a directory in the plain-text editor".to_string(),
        ));
    }

    if entry.size > MAX_EDITABLE_TEXT_BYTES {
        return Err(ExplorerError::InvalidInput(format!(
            "File size ({:.1} MB) exceeds the 8 MB quick-editor limit; please open with an external editor",
            entry.size as f64 / (1024.0 * 1024.0)
        )));
    }

    let bytes = fs::read(&path)?;
    let language = detect_editor_language(&entry.name, &entry.extension);

    let (raw_decoded, encoding, has_bom, is_binary) = if bytes.is_empty() {
        (String::new(), "UTF-8".to_string(), false, false)
    } else if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        match std::str::from_utf8(&bytes[3..]) {
            Ok(s) => (s.to_string(), "UTF-8 with BOM".to_string(), true, false),
            Err(_) => (
                String::from_utf8_lossy(&bytes[3..]).into_owned(),
                "Lossy UTF-8".to_string(),
                true,
                false,
            ),
        }
    } else if bytes.len() >= 2
        && bytes.starts_with(&[0xFF, 0xFE])
        && !bytes.starts_with(&[0xFF, 0xFE, 0x00, 0x00])
    {
        let units: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        (
            String::from_utf16_lossy(&units),
            "UTF-16 LE".to_string(),
            true,
            false,
        )
    } else if bytes.len() >= 2 && bytes.starts_with(&[0xFE, 0xFF]) {
        let units: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_be_bytes([c[0], c[1]]))
            .collect();
        (
            String::from_utf16_lossy(&units),
            "UTF-16 BE".to_string(),
            true,
            false,
        )
    } else {
        let sample_len = bytes.len().min(8192);
        if bytes[..sample_len].contains(&0) {
            let preview_slice = &bytes[..bytes.len().min(64 * 1024)];
            let sanitized = String::from_utf8_lossy(preview_slice).replace('\0', "");
            (sanitized, "Binary".to_string(), false, true)
        } else {
            match std::str::from_utf8(&bytes) {
                Ok(s) => (s.to_string(), "UTF-8".to_string(), false, false),
                Err(_) => (
                    String::from_utf8_lossy(&bytes).into_owned(),
                    "Lossy UTF-8".to_string(),
                    false,
                    false,
                ),
            }
        }
    };

    let line_ending = if raw_decoded.contains("\r\n") {
        "CRLF".to_string()
    } else {
        "LF".to_string()
    };
    let normalized = raw_decoded.replace("\r\n", "\n").replace('\r', "\n");

    Ok(TextDocumentPayload {
        path: entry.path,
        name: entry.name,
        content: normalized,
        encoding,
        has_bom,
        line_ending,
        language,
        size: entry.size,
        modified_ms: entry.modified_ms,
        readonly: entry.is_readonly || is_binary,
        is_binary,
    })
}

pub fn save_text_file(
    raw_path: &str,
    content: &str,
    line_ending: Option<&str>,
) -> ExplorerResult<FileEntry> {
    let path = resolve_input_path(raw_path);
    if !path.exists() && fs::symlink_metadata(&path).is_err() {
        return Err(ExplorerError::NotFound(path.to_string_lossy().to_string()));
    }

    // Follow symlinks so saving a symlinked text file updates the target without breaking the link
    let target_path = fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
    let existing_meta = fs::metadata(&target_path)?;
    if existing_meta.is_dir() {
        return Err(ExplorerError::InvalidInput(
            "Cannot overwrite a directory as a plain-text file".to_string(),
        ));
    }
    if existing_meta.permissions().readonly() {
        return Err(ExplorerError::InvalidInput(
            "File is marked read-only".to_string(),
        ));
    }

    // Preserve existing UTF-8 BOM or UTF-16 encoding if present on disk
    let mut existing_prefix = [0u8; 4];
    let prefix_len = File::open(&target_path)
        .and_then(|mut f| f.read(&mut existing_prefix))
        .unwrap_or(0);
    let prefix_slice = &existing_prefix[..prefix_len];

    // Refuse overwriting non-UTF16 binary files containing NUL bytes
    if !(prefix_slice.starts_with(&[0xFF, 0xFE]) || prefix_slice.starts_with(&[0xFE, 0xFF])) {
        if let Ok(mut f) = File::open(&target_path) {
            let mut probe = vec![0u8; (existing_meta.len() as usize).min(8192)];
            if let Ok(n) = f.read(&mut probe) {
                if probe[..n].contains(&0) {
                    return Err(ExplorerError::InvalidInput(
                        "Refusing to save binary file in plain-text mode".to_string(),
                    ));
                }
            }
        }
    }

    let normalized_lf = content.replace("\r\n", "\n").replace('\r', "\n");
    let use_crlf = match line_ending {
        Some(le) => le.eq_ignore_ascii_case("CRLF"),
        None => false,
    };
    let final_text = if use_crlf {
        normalized_lf.replace('\n', "\r\n")
    } else {
        normalized_lf
    };

    let mut out_bytes: Vec<u8> = Vec::with_capacity(final_text.len() + 3);
    if prefix_slice.starts_with(&[0xEF, 0xBB, 0xBF]) {
        out_bytes.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
        out_bytes.extend_from_slice(final_text.as_bytes());
    } else if prefix_slice.starts_with(&[0xFF, 0xFE])
        && !prefix_slice.starts_with(&[0xFF, 0xFE, 0x00, 0x00])
    {
        out_bytes.extend_from_slice(&[0xFF, 0xFE]);
        for unit in final_text.encode_utf16() {
            out_bytes.extend_from_slice(&unit.to_le_bytes());
        }
    } else if prefix_slice.starts_with(&[0xFE, 0xFF]) {
        out_bytes.extend_from_slice(&[0xFE, 0xFF]);
        for unit in final_text.encode_utf16() {
            out_bytes.extend_from_slice(&unit.to_be_bytes());
        }
    } else {
        out_bytes.extend_from_slice(final_text.as_bytes());
    }

    let orig_perms = existing_meta.permissions();
    let mut saved_atomically = false;

    if let Some(parent) = target_path.parent() {
        let tmp_path = unique_temp_sibling(parent, "edit_tmp");
        let write_res = (|| -> std::io::Result<()> {
            let mut tmp_file = fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&tmp_path)?;
            tmp_file.write_all(&out_bytes)?;
            tmp_file.sync_all()?;
            drop(tmp_file);
            let _ = fs::set_permissions(&tmp_path, orig_perms.clone());
            fs::rename(&tmp_path, &target_path)?;
            Ok(())
        })();

        if write_res.is_ok() {
            saved_atomically = true;
        } else {
            let _ = fs::remove_file(&tmp_path);
        }
    }

    if !saved_atomically {
        let mut direct_file = fs::OpenOptions::new()
            .write(true)
            .truncate(true)
            .open(&target_path)?;
        direct_file.write_all(&out_bytes)?;
        direct_file.sync_all()?;
        let _ = fs::set_permissions(&target_path, orig_perms);
    }

    build_file_entry(&path)
}

pub fn is_redundant_parent_dir_batch(
    incoming_paths: &[String],
    incoming_select_in_parent: bool,
    prev_paths: &[String],
    prev_select_in_parent: bool,
) -> bool {
    if incoming_select_in_parent || incoming_paths.is_empty() || prev_paths.is_empty() {
        return false;
    }
    let mut prev_parent_dirs: Vec<PathBuf> = Vec::new();
    for pp in prev_paths {
        let p = Path::new(pp);
        if prev_select_in_parent || !p.is_dir() {
            if let Some(parent) = p.parent() {
                prev_parent_dirs.push(parent.to_path_buf());
            }
        }
    }
    if prev_parent_dirs.is_empty() {
        return false;
    }
    incoming_paths.iter().all(|inc| {
        let inc_path = Path::new(inc);
        inc_path.is_dir() && prev_parent_dirs.iter().any(|pd| pd == inc_path)
    })
}

