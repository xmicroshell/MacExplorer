pub mod fs_ops;
pub mod inspect;
pub mod models;
pub mod updater;
pub mod watcher;

pub use fs_ops::*;
pub use inspect::*;
pub use models::*;
pub use updater::*;
pub use watcher::*;

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn test_windows_drive_path_normalization() {
        let p = resolve_input_path(r"C:\tmp\macexplorer_test");
        assert_eq!(p.to_string_lossy(), "/tmp/macexplorer_test");
        let root = resolve_input_path("C:\\");
        assert_eq!(root.to_string_lossy(), "/");
    }

    #[test]
    fn test_file_lifecycle_and_conflict_resolution() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_{}", now_ms()));
        fs::create_dir_all(&base).unwrap();
        let base_str = base.to_string_lossy().to_string();

        // Create folder & file
        let folder = create_folder(&base_str, Some("Docs")).unwrap();
        assert_eq!(folder.name, "Docs");
        let file = create_file(&base_str, "note.txt", Some("Hello Rust Explorer")).unwrap();
        assert_eq!(file.name, "note.txt");

        // Duplicate in same folder -> "note - Copy.txt"
        let dup = transfer_items(
            std::slice::from_ref(&file.path),
            &base_str,
            false,
            ConflictStrategy::Ask,
        )
        .unwrap();
        assert_eq!(dup.completed.len(), 1);
        assert!(dup.completed[0].to.ends_with("note - Copy.txt"));

        // Copy into Docs, then test conflict Ask
        let first_copy = transfer_items(
            std::slice::from_ref(&file.path),
            &folder.path,
            false,
            ConflictStrategy::Ask,
        )
        .unwrap();
        assert_eq!(first_copy.completed.len(), 1);

        let conflict_check = transfer_items(
            std::slice::from_ref(&file.path),
            &folder.path,
            false,
            ConflictStrategy::Ask,
        )
        .unwrap();
        assert_eq!(conflict_check.conflicts.len(), 1);

        // Resolve with KeepBoth
        let resolved = transfer_items(
            std::slice::from_ref(&file.path),
            &folder.path,
            false,
            ConflictStrategy::KeepBoth,
        )
        .unwrap();
        assert_eq!(resolved.completed.len(), 1);

        // Rename (F2)
        let renamed = rename_item(&file.path, "readme.md").unwrap();
        assert_eq!(renamed.name, "readme.md");

        // ZIP compress & extract
        let zipped = compress_to_zip(std::slice::from_ref(&folder.path), None).unwrap();
        assert!(zipped.name.ends_with(".zip"));
        let extracted = extract_zip(&zipped.path, None, ConflictStrategy::Ask).unwrap();
        assert!(extracted.target_dir.unwrap().is_dir);

        // Checksums & properties
        let sums = compute_checksums(&renamed.path).unwrap();
        assert_eq!(sums.sha256.len(), 64);
        let props = get_properties(&base_str).unwrap();
        assert!(props.file_count >= 3);

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_replace_failure_preserves_target_and_source() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_replace_{}", now_ms()));
        let src_dir = base.join("src").join("Bundle");
        let dst_root = base.join("dst");
        let dst_bundle = dst_root.join("Bundle");
        fs::create_dir_all(src_dir.join("nested")).unwrap();
        fs::create_dir_all(dst_bundle.join("old_sub")).unwrap();

        fs::write(src_dir.join("a.txt"), "NEW_A").unwrap();
        fs::write(src_dir.join("nested").join("b.txt"), "NEW_B").unwrap();

        fs::write(dst_bundle.join("keep.txt"), "ORIGINAL_KEEP_DATA").unwrap();
        fs::write(dst_bundle.join("old_sub").join("deep.txt"), "ORIGINAL_DEEP_DATA").unwrap();

        let src_str = src_dir.to_string_lossy().to_string();
        let dst_root_str = dst_root.to_string_lossy().to_string();

        // 1. Copy + Replace failing midway on nested file `b.txt`
        let mut copy_hook = |s: &std::path::Path, _: &std::path::Path| {
            if s.file_name().and_then(|n| n.to_str()) == Some("b.txt") {
                return Err( std::io::Error::new(std::io::ErrorKind::Other, "simulated disk full") );
            }
            Ok(())
        };
        let err_res = transfer_items_with_hook(
            std::slice::from_ref(&src_str),
            &dst_root_str,
            false,
            ConflictStrategy::Replace,
            false,
            &mut copy_hook,
        );
        assert!(err_res.is_err());

        // Old destination tree AND source tree must be 100% preserved!
        assert_eq!(fs::read_to_string(dst_bundle.join("keep.txt")).unwrap(), "ORIGINAL_KEEP_DATA");
        assert_eq!(
            fs::read_to_string(dst_bundle.join("old_sub").join("deep.txt")).unwrap(),
            "ORIGINAL_DEEP_DATA"
        );
        assert!(!dst_bundle.join("a.txt").exists());
        assert_eq!(fs::read_to_string(src_dir.join("a.txt")).unwrap(), "NEW_A");
        assert_eq!(fs::read_to_string(src_dir.join("nested").join("b.txt")).unwrap(), "NEW_B");

        // 2. Staged Cross-Volume Move + Replace failing midway on `b.txt`
        let mut move_hook = |s: &std::path::Path, _: &std::path::Path| {
            if s.file_name().and_then(|n| n.to_str()) == Some("b.txt") {
                return Err(std::io::Error::new(std::io::ErrorKind::Other, "simulated IO abort"));
            }
            Ok(())
        };
        let move_err = transfer_items_with_hook(
            std::slice::from_ref(&src_str),
            &dst_root_str,
            true,
            ConflictStrategy::Replace,
            true, // force staged cross-volume move path
            &mut move_hook,
        );
        assert!(move_err.is_err());

        // Both old destination AND source must remain 100% intact, with no leftover staging/backup dirs!
        assert_eq!(fs::read_to_string(dst_bundle.join("keep.txt")).unwrap(), "ORIGINAL_KEEP_DATA");
        assert_eq!(
            fs::read_to_string(dst_bundle.join("old_sub").join("deep.txt")).unwrap(),
            "ORIGINAL_DEEP_DATA"
        );
        assert_eq!(fs::read_to_string(src_dir.join("a.txt")).unwrap(), "NEW_A");
        assert_eq!(fs::read_to_string(src_dir.join("nested").join("b.txt")).unwrap(), "NEW_B");
        for item in fs::read_dir(&dst_root).unwrap().flatten() {
            let nm = item.file_name().to_string_lossy().to_string();
            assert!(!nm.starts_with(".macexplorer_"), "leftover temp artifact: {}", nm);
        }

        // 3. Normal Copy + Replace succeeds cleanly when no I/O error occurs
        let ok_res = transfer_items(
            std::slice::from_ref(&src_str),
            &dst_root_str,
            false,
            ConflictStrategy::Replace,
        )
        .unwrap();
        assert_eq!(ok_res.completed.len(), 1);
        assert_eq!(fs::read_to_string(dst_bundle.join("a.txt")).unwrap(), "NEW_A");
        assert_eq!(fs::read_to_string(dst_bundle.join("nested").join("b.txt")).unwrap(), "NEW_B");
        assert!(!dst_bundle.join("keep.txt").exists());

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_same_batch_duplicate_filenames_no_overwrite() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_batch_{}", now_ms()));
        let dir_a = base.join("A");
        let dir_b = base.join("B");
        let dest = base.join("dest");
        fs::create_dir_all(&dir_a).unwrap();
        fs::create_dir_all(&dir_b).unwrap();
        fs::create_dir_all(&dest).unwrap();

        let file_a = dir_a.join("report.txt");
        let file_b = dir_b.join("report.txt");
        fs::write(&file_a, "CONTENT_FROM_A").unwrap();
        fs::write(&file_b, "CONTENT_FROM_B").unwrap();

        let sources = vec![
            file_a.to_string_lossy().to_string(),
            file_b.to_string_lossy().to_string(),
        ];
        let dest_str = dest.to_string_lossy().to_string();

        // Ask strategy must detect intra-batch name collision even when `dest` is completely empty!
        let ask_res = transfer_items(&sources, &dest_str, false, ConflictStrategy::Ask).unwrap();
        assert_eq!(ask_res.completed.len(), 0);
        assert_eq!(ask_res.conflicts.len(), 1);

        // KeepBoth strategy must preserve BOTH files with distinct names and contents
        let keep_res = transfer_items(&sources, &dest_str, false, ConflictStrategy::KeepBoth).unwrap();
        assert_eq!(keep_res.completed.len(), 2);
        assert_eq!(fs::read_to_string(dest.join("report.txt")).unwrap(), "CONTENT_FROM_A");
        assert_eq!(fs::read_to_string(dest.join("report - Copy.txt")).unwrap(), "CONTENT_FROM_B");

        // Second KeepBoth batch when both already exist on disk allocates Copy (2) and Copy (3)
        let keep_res2 = transfer_items(&sources, &dest_str, false, ConflictStrategy::KeepBoth).unwrap();
        assert_eq!(keep_res2.completed.len(), 2);
        assert_eq!(fs::read_to_string(dest.join("report - Copy (2).txt")).unwrap(), "CONTENT_FROM_A");
        assert_eq!(fs::read_to_string(dest.join("report - Copy (3).txt")).unwrap(), "CONTENT_FROM_B");

        // Move + Replace on intra-batch collision must NOT destroy `file_a`!
        let dest_move = base.join("dest_move");
        fs::create_dir_all(&dest_move).unwrap();
        let move_rep = transfer_items(
            &sources,
            &dest_move.to_string_lossy(),
            true,
            ConflictStrategy::Replace,
        )
        .unwrap();
        assert_eq!(move_rep.completed.len(), 1);
        assert_eq!(move_rep.skipped.len(), 1);
        assert!(file_a.exists(), "superseded source file_a must remain intact");
        assert_eq!(fs::read_to_string(&file_a).unwrap(), "CONTENT_FROM_A");
        assert_eq!(fs::read_to_string(dest_move.join("report.txt")).unwrap(), "CONTENT_FROM_B");

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_transfer_pairs_restores_distinct_source_dirs() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_pairs_{}", now_ms()));
        let dir1 = base.join("dir1");
        let dir2 = base.join("dir2");
        let target = base.join("target");
        fs::create_dir_all(&dir1).unwrap();
        fs::create_dir_all(&dir2).unwrap();
        fs::create_dir_all(&target).unwrap();

        let f1 = dir1.join("alpha.txt");
        let f2 = dir2.join("alpha.txt");
        fs::write(&f1, "ONE").unwrap();
        fs::write(&f2, "TWO").unwrap();

        let moved = transfer_items(
            &[
                f1.to_string_lossy().to_string(),
                f2.to_string_lossy().to_string(),
            ],
            &target.to_string_lossy(),
            true,
            ConflictStrategy::KeepBoth,
        )
        .unwrap();
        assert_eq!(moved.completed.len(), 2);
        assert!(!f1.exists() && !f2.exists());

        // Undo via transfer_pairs restores each file back to its own original parent directory & original filename!
        let reverse: Vec<TransferredPair> = moved
            .completed
            .iter()
            .map(|p| TransferredPair {
                from: p.to.clone(),
                to: p.from.clone(),
                ..Default::default()
            })
            .collect();
        let undone = transfer_pairs(&reverse, true, ConflictStrategy::Ask).unwrap();
        assert_eq!(undone.completed.len(), 2);
        assert_eq!(fs::read_to_string(&f1).unwrap(), "ONE");
        assert_eq!(fs::read_to_string(&f2).unwrap(), "TWO");

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_symlink_copy_preserves_file_dir_and_broken_links() {
        use std::os::unix::fs::symlink;

        let base = std::env::temp_dir().join(format!("macexplorer_ut_sym_{}", now_ms()));
        let src = base.join("src");
        let dst = base.join("dst");
        fs::create_dir_all(src.join("real_dir")).unwrap();
        fs::create_dir_all(&dst).unwrap();
        fs::write(src.join("real_file.txt"), "hello symlink").unwrap();
        fs::write(src.join("real_dir").join("inside.txt"), "inside").unwrap();

        let file_link = src.join("link_file");
        let dir_link = src.join("link_dir");
        let broken_link = src.join("link_broken");

        symlink("real_file.txt", &file_link).unwrap();
        symlink("real_dir", &dir_link).unwrap();
        symlink("does_not_exist_target.txt", &broken_link).unwrap();

        let res = transfer_items(
            &[
                file_link.to_string_lossy().to_string(),
                dir_link.to_string_lossy().to_string(),
                broken_link.to_string_lossy().to_string(),
            ],
            &dst.to_string_lossy(),
            false,
            ConflictStrategy::Ask,
        )
        .unwrap();
        assert_eq!(res.completed.len(), 3);

        for (name, expected_target) in [
            ("link_file", "real_file.txt"),
            ("link_dir", "real_dir"),
            ("link_broken", "does_not_exist_target.txt"),
        ] {
            let copied = dst.join(name);
            let meta = fs::symlink_metadata(&copied).unwrap();
            assert!(meta.file_type().is_symlink(), "{} should remain a symlink", name);
            assert_eq!(
                fs::read_link(&copied).unwrap().to_string_lossy(),
                expected_target
            );
        }

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_check_undo_create_and_epoch_zero_timestamps() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_undo_{}", now_ms()));
        fs::create_dir_all(&base).unwrap();
        let base_str = base.to_string_lossy().to_string();

        // Epoch 0 vs Error timestamp
        assert_eq!(system_time_to_ms(Ok(std::time::UNIX_EPOCH)), Some(0));
        assert_eq!(
            system_time_to_ms(Err(std::io::Error::new(std::io::ErrorKind::Other, "unsupported"))),
            None
        );

        // Newly created empty folder -> unmodified & matching identity
        let folder = create_folder(&base_str, Some("FreshFolder")).unwrap();
        let chk1 = check_undo_create(
            &folder.path,
            folder.inode,
            folder.dev,
            true,
            0,
            folder.modified_ms,
        )
        .unwrap();
        assert!(chk1.exists && chk1.identity_matches && !chk1.is_modified);

        // Adding a file inside the folder -> flags is_modified = true
        fs::write(std::path::Path::new(&folder.path).join("work.txt"), "user work").unwrap();
        let chk2 = check_undo_create(
            &folder.path,
            folder.inode,
            folder.dev,
            true,
            0,
            folder.modified_ms,
        )
        .unwrap();
        assert!(chk2.exists && chk2.identity_matches && chk2.is_modified && chk2.child_count == 1);

        // Newly created empty file -> replaced by different inode
        let file = create_file(&base_str, "fresh.txt", Some("")).unwrap();
        let chk3 = check_undo_create(
            &file.path,
            file.inode,
            file.dev,
            false,
            file.size,
            file.modified_ms,
        )
        .unwrap();
        assert!(chk3.exists && chk3.identity_matches && !chk3.is_modified);

        let replacement = base.join("other.txt");
        fs::write(&replacement, "important external data").unwrap();
        fs::rename(&replacement, &file.path).unwrap();
        let chk4 = check_undo_create(
            &file.path,
            file.inode,
            file.dev,
            false,
            file.size,
            file.modified_ms,
        )
        .unwrap();
        assert!(chk4.exists && !chk4.identity_matches && chk4.is_modified);

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_copy_replace_undo_redo_cycles_restore_old_and_new_contents() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_copy_rep_{}", now_ms()));
        let src_dir = base.join("src");
        let inbox = base.join("Inbox");
        fs::create_dir_all(&src_dir).unwrap();
        fs::create_dir_all(&inbox).unwrap();

        let new_40b = "NEW_40_BYTES_CONTENT_0123456789_ABCDEFGH";
        assert_eq!(new_40b.len(), 40);
        let src_file = src_dir.join("epoch.txt");
        let dst_file = inbox.join("epoch.txt");
        fs::write(&src_file, new_40b).unwrap();
        fs::write(&dst_file, "old").unwrap(); // 3 B original

        let copy_res = transfer_items(
            &[src_file.to_string_lossy().to_string()],
            &inbox.to_string_lossy(),
            false,
            ConflictStrategy::Replace,
        )
        .unwrap();
        assert_eq!(copy_res.completed.len(), 1);
        assert!(copy_res.completed[0].replaced_backup_id.is_some());
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), new_40b);

        let undo_items = vec![CopyUndoItem {
            copied_path: copy_res.completed[0].to.clone(),
            replaced_backup_id: copy_res.completed[0].replaced_backup_id.clone(),
            snapshot: copy_res.completed[0].dest_snapshot.clone(),
        }];

        // Cycle 1: Undo -> restores 3 B "old"; Redo -> restores 40 B new
        let undo_res_1 = undo_copy_batch(&undo_items).unwrap();
        assert_eq!(undo_res_1.undone_count, 1);
        assert!(undo_res_1.unredoable_targets.is_empty());
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "old");

        let redo_res_1 = redo_copy_batch(&undo_res_1.redo_items).unwrap();
        assert!(redo_res_1.missing_targets.is_empty());
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), new_40b);

        // Cycle 2: Undo -> restores 3 B "old" again; Redo -> restores 40 B new again
        let undo_res_2 = undo_copy_batch(&redo_res_1.undo_items).unwrap();
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "old");

        let _redo_res_2 = redo_copy_batch(&undo_res_2.redo_items).unwrap();
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), new_40b);

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_move_replace_undo_redo_cycles_restore_old_and_new_contents() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_move_rep_{}", now_ms()));
        let dir_a = base.join("A");
        let inbox = base.join("Inbox");
        fs::create_dir_all(&dir_a).unwrap();
        fs::create_dir_all(&inbox).unwrap();

        let new_40b = "NEW_40_BYTES_CONTENT_0123456789_ABCDEFGH";
        let src_file = dir_a.join("epoch.txt");
        let dst_file = inbox.join("epoch.txt");
        fs::write(&src_file, new_40b).unwrap();
        fs::write(&dst_file, "old").unwrap();

        let move_res = transfer_items(
            &[src_file.to_string_lossy().to_string()],
            &inbox.to_string_lossy(),
            true,
            ConflictStrategy::Replace,
        )
        .unwrap();
        assert_eq!(move_res.completed.len(), 1);
        assert!(!src_file.exists());
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), new_40b);
        let bak_id_1 = move_res.completed[0].replaced_backup_id.clone().unwrap();

        // Undo Move + Replace: move 40 B back to A/epoch.txt AND restore 3 B "old" to Inbox/epoch.txt
        let rev_pairs = vec![TransferredPair {
            from: move_res.completed[0].to.clone(),
            to: move_res.completed[0].from.clone(),
            ..Default::default()
        }];
        let undone_1 = transfer_pairs(&rev_pairs, true, ConflictStrategy::Ask).unwrap();
        assert_eq!(undone_1.completed.len(), 1);
        restore_undo_backups(&[bak_id_1]).unwrap();
        assert_eq!(fs::read_to_string(&src_file).unwrap(), new_40b);
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "old");

        // Redo Move + Replace (with replace_target: true on the pair that originally replaced!)
        let redo_pairs = vec![TransferredPair {
            from: undone_1.completed[0].to.clone(),
            to: undone_1.completed[0].from.clone(),
            replace_target: true,
            ..Default::default()
        }];
        let redone_1 = transfer_pairs(&redo_pairs, true, ConflictStrategy::Ask).unwrap();
        assert_eq!(redone_1.completed.len(), 1);
        assert!(!src_file.exists());
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), new_40b);
        let bak_id_2 = redone_1.completed[0].replaced_backup_id.clone().unwrap();

        // Undo a second time -> both 40 B source and 3 B target remain intact!
        let rev_pairs_2 = vec![TransferredPair {
            from: redone_1.completed[0].to.clone(),
            to: redone_1.completed[0].from.clone(),
            ..Default::default()
        }];
        transfer_pairs(&rev_pairs_2, true, ConflictStrategy::Ask).unwrap();
        restore_undo_backups(&[bak_id_2]).unwrap();
        assert_eq!(fs::read_to_string(&src_file).unwrap(), new_40b);
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "old");

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_batch_copy_modification_check_and_conflict_kind() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_copy_chk_{}", now_ms()));
        let dir_a = base.join("A");
        let dir_b = base.join("B");
        let dest = base.join("dest");
        fs::create_dir_all(dir_a.join("sub")).unwrap();
        fs::create_dir_all(&dir_b).unwrap();
        fs::create_dir_all(&dest).unwrap();

        let f1 = dir_a.join("one.txt");
        let f2 = dir_a.join("two.txt");
        let sub_dir = dir_a.join("sub");
        fs::write(&f1, "1").unwrap();
        fs::write(&f2, "2").unwrap();
        fs::write(sub_dir.join("inner.txt"), "hello").unwrap();

        // Verify intraBatch vs existing conflictKind
        let dup_a = dir_a.join("dup.txt");
        let dup_b = dir_b.join("dup.txt");
        fs::write(&dup_a, "A").unwrap();
        fs::write(&dup_b, "B").unwrap();
        let intra = transfer_items(
            &[
                dup_a.to_string_lossy().to_string(),
                dup_b.to_string_lossy().to_string(),
            ],
            &dest.to_string_lossy(),
            false,
            ConflictStrategy::Ask,
        )
        .unwrap();
        assert_eq!(intra.conflicts.len(), 1);
        assert_eq!(intra.conflicts[0].conflict_kind, "intraBatch");

        // Copy f1, f2, and sub_dir into dest
        let copied = transfer_items(
            &[
                f1.to_string_lossy().to_string(),
                f2.to_string_lossy().to_string(),
                sub_dir.to_string_lossy().to_string(),
            ],
            &dest.to_string_lossy(),
            false,
            ConflictStrategy::Ask,
        )
        .unwrap();
        assert_eq!(copied.completed.len(), 3);

        // Existing conflictKind check
        let existing_chk = transfer_items(
            &[f1.to_string_lossy().to_string()],
            &dest.to_string_lossy(),
            false,
            ConflictStrategy::Ask,
        )
        .unwrap();
        assert_eq!(existing_chk.conflicts.len(), 1);
        assert_eq!(existing_chk.conflicts[0].conflict_kind, "existing");

        let snaps: Vec<UndoTargetSnapshot> = copied
            .completed
            .iter()
            .filter_map(|c| c.dest_snapshot.clone())
            .collect();
        assert_eq!(snaps.len(), 3);

        // Right after copy: 0 modifications (including non-empty copied directory `sub`!)
        let chk_clean = check_undo_targets(&snaps).unwrap();
        assert_eq!(chk_clean.existing_count, 3);
        assert!(chk_clean.modified_or_replaced.is_empty());

        // Externally edit `dest/two.txt` from 1 B -> 17 B
        fs::write(dest.join("two.txt"), "edited_17_bytes!!").unwrap();
        let chk_dirty = check_undo_targets(&snaps).unwrap();
        assert_eq!(chk_dirty.modified_count, 1);
        assert_eq!(chk_dirty.modified_or_replaced.len(), 1);
        assert!(chk_dirty.modified_or_replaced[0].ends_with("two.txt"));

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_find_existing_ancestor_falls_back_when_nested_dir_deleted() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_anc_{}", now_ms()));
        let extracted = base.join("epoch").join("nested");
        fs::create_dir_all(&extracted).unwrap();

        let extracted_str = extracted.to_string_lossy().to_string();
        assert_eq!(find_existing_ancestor(&extracted_str), extracted_str);

        // Simulate Undo Extract moving `base/epoch` away while user was viewing `base/epoch` or `base/epoch/nested`
        fs::remove_dir_all(base.join("epoch")).unwrap();
        let ancestor = find_existing_ancestor(&extracted_str);
        assert_eq!(ancestor, base.to_string_lossy().to_string());

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_extract_zip_into_existing_dir_conflict_replace_and_post_undo_edit_detection() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_zip_conflict_{}", now_ms()));
        let src_dir = base.join("src");
        let dest_dir = base.join("Dest");
        fs::create_dir_all(&src_dir).unwrap();
        fs::create_dir_all(&dest_dir).unwrap();

        let src_epoch = src_dir.join("epoch.txt");
        let new_payload = "0123456789_forty_bytes_new_zip_content!!";
        assert_eq!(new_payload.len(), 40);
        fs::write(&src_epoch, new_payload).unwrap();

        let zip_entry = compress_to_zip(
            &[src_epoch.to_string_lossy().to_string()],
            Some(&base.join("epoch.zip").to_string_lossy()),
        )
        .unwrap();

        // Pre-populate Dest with `same.txt` (5 B) and `epoch.txt` (3 B "old")
        fs::write(dest_dir.join("same.txt"), "delta").unwrap();
        fs::write(dest_dir.join("epoch.txt"), "old").unwrap();
        let dest_str = dest_dir.to_string_lossy().to_string();

        // 1. Ask strategy MUST NOT overwrite `epoch.txt`; must report 1 existing conflict
        let ask_res = extract_zip(&zip_entry.path, Some(&dest_str), ConflictStrategy::Ask).unwrap();
        assert_eq!(ask_res.conflicts.len(), 1);
        assert_eq!(ask_res.conflicts[0].conflict_kind, "existing");
        assert_eq!(ask_res.extracted_count, 0);
        assert_eq!(fs::read_to_string(dest_dir.join("epoch.txt")).unwrap(), "old");

        // 2. Skip strategy keeps 3 B "old" untouched and records 0 undo items
        let skip_res =
            extract_zip(&zip_entry.path, Some(&dest_str), ConflictStrategy::Skip).unwrap();
        assert!(skip_res.conflicts.is_empty());
        assert_eq!(skip_res.extracted_count, 0);
        assert_eq!(skip_res.skipped_count, 1);
        assert!(skip_res.undo_items.is_empty());
        assert_eq!(fs::read_to_string(dest_dir.join("epoch.txt")).unwrap(), "old");

        // 3. Replace strategy backs up 3 B "old", writes 40 B payload, and records item-level undo
        let rep_res =
            extract_zip(&zip_entry.path, Some(&dest_str), ConflictStrategy::Replace).unwrap();
        assert!(rep_res.conflicts.is_empty());
        assert_eq!(rep_res.extracted_count, 1);
        assert_eq!(rep_res.undo_items.len(), 1);
        assert!(rep_res.undo_items[0].replaced_backup_id.is_some());
        assert_eq!(
            fs::read_to_string(dest_dir.join("epoch.txt")).unwrap(),
            new_payload
        );
        assert_eq!(fs::read_to_string(dest_dir.join("same.txt")).unwrap(), "delta");

        // 4. Undo Extract+Replace MUST keep `Dest/` and `same.txt` intact and restore 3 B "old"!
        let undo_res = undo_copy_batch(&rep_res.undo_items).unwrap();
        assert!(dest_dir.is_dir());
        assert_eq!(fs::read_to_string(dest_dir.join("same.txt")).unwrap(), "delta");
        assert_eq!(fs::read_to_string(dest_dir.join("epoch.txt")).unwrap(), "old");
        assert_eq!(undo_res.redo_items.len(), 1);
        assert!(undo_res.unredoable_targets.is_empty());
        let restored_snap = undo_res.redo_items[0].restored_snapshot.clone().unwrap();

        // 5. P2 check: Externally editing restored "old" -> "delta_edit" is detected via restored_snapshot
        let clean_redo_chk = check_undo_targets(std::slice::from_ref(&restored_snap)).unwrap();
        assert!(clean_redo_chk.modified_or_replaced.is_empty());

        fs::write(dest_dir.join("epoch.txt"), "delta_edit").unwrap();
        let dirty_redo_chk = check_undo_targets(std::slice::from_ref(&restored_snap)).unwrap();
        assert_eq!(dirty_redo_chk.modified_count, 1);

        // If user confirms Redo Replace, 40 B payload is restored AND "delta_edit" is preserved for next Undo!
        let next_redo_res = redo_copy_batch(&undo_res.redo_items).unwrap();
        assert_eq!(
            fs::read_to_string(dest_dir.join("epoch.txt")).unwrap(),
            new_payload
        );
        let _ = undo_copy_batch(&next_redo_res.undo_items).unwrap();
        assert_eq!(
            fs::read_to_string(dest_dir.join("epoch.txt")).unwrap(),
            "delta_edit"
        );
        assert_eq!(fs::read_to_string(dest_dir.join("same.txt")).unwrap(), "delta");

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_extract_zip_into_existing_dir_undo_only_removes_extracted_items() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_zip_twin_{}", now_ms()));
        let src_dir = base.join("src");
        let twin_dir = base.join("Twin");
        fs::create_dir_all(src_dir.join("sub")).unwrap();
        fs::create_dir_all(&twin_dir).unwrap();

        fs::write(src_dir.join("epoch.txt"), "extracted_root_file").unwrap();
        fs::write(src_dir.join("sub").join("inner.txt"), "extracted_nested").unwrap();
        let zip_entry = compress_to_zip(
            &[
                src_dir.join("epoch.txt").to_string_lossy().to_string(),
                src_dir.join("sub").to_string_lossy().to_string(),
            ],
            Some(&base.join("bundle.zip").to_string_lossy()),
        )
        .unwrap();

        // Twin already has `same.txt`
        fs::write(twin_dir.join("same.txt"), "delta").unwrap();
        let twin_str = twin_dir.to_string_lossy().to_string();

        let ext_res =
            extract_zip(&zip_entry.path, Some(&twin_str), ConflictStrategy::Ask).unwrap();
        assert!(ext_res.conflicts.is_empty());
        assert!(twin_dir.join("same.txt").exists());
        assert!(twin_dir.join("epoch.txt").exists());
        assert!(twin_dir.join("sub").join("inner.txt").exists());

        // Undo MUST keep Twin/ and Twin/same.txt untouched while removing epoch.txt and sub/
        let undo_res = undo_copy_batch(&ext_res.undo_items).unwrap();
        assert!(twin_dir.is_dir());
        assert_eq!(fs::read_to_string(twin_dir.join("same.txt")).unwrap(), "delta");
        assert!(!twin_dir.join("epoch.txt").exists());
        assert!(!twin_dir.join("sub").exists());

        // Redo restores both extracted items alongside same.txt
        let redo_res = redo_copy_batch(&undo_res.redo_items).unwrap();
        assert_eq!(fs::read_to_string(twin_dir.join("same.txt")).unwrap(), "delta");
        assert_eq!(
            fs::read_to_string(twin_dir.join("epoch.txt")).unwrap(),
            "extracted_root_file"
        );
        assert_eq!(
            fs::read_to_string(twin_dir.join("sub").join("inner.txt")).unwrap(),
            "extracted_nested"
        );

        let _ = undo_copy_batch(&redo_res.undo_items).unwrap();
        let _ = empty_trash();
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_identity_mismatch_detected_for_trash_rename_and_move_path_hijack() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_hijack_{}", now_ms()));
        let empty_dir = base.join("Empty");
        fs::create_dir_all(&empty_dir).unwrap();

        // 1. Delete -> Restore (Undo) -> External rename + path hijack -> Redo check catches inode mismatch
        let sample = base.join("sample.txt");
        fs::write(&sample, "orig_8_b").unwrap();
        let tr = trash_items(&[sample.to_string_lossy().to_string()], false).unwrap();
        let restored = restore_trash_items(&[tr.trashed[0].trash_id.clone()]).unwrap();
        let restored_snap = restored[0].dest_snapshot.clone().unwrap();

        fs::rename(&sample, base.join("saved.txt")).unwrap();
        fs::write(&sample, "unrelated_14_b").unwrap();
        let chk_trash = check_undo_targets(&[restored_snap]).unwrap();
        assert_eq!(chk_trash.replaced_count, 1);

        // 2. Rename -> External rename + path hijack -> Undo check catches inode mismatch
        let ren_src = base.join("SAMPLE2.txt");
        fs::write(&ren_src, "original_12b").unwrap();
        let renamed = rename_item(&ren_src.to_string_lossy(), "renamed.txt").unwrap();
        let ren_snap = snapshot_undo_target(&renamed.path).unwrap();

        fs::rename(&renamed.path, base.join("away.txt")).unwrap();
        fs::write(&renamed.path, "unrelated").unwrap();
        let chk_rename = check_undo_targets(&[ren_snap]).unwrap();
        assert_eq!(chk_rename.replaced_count, 1);

        // 3. Move -> External rename + path hijack -> Undo check catches inode mismatch
        let mv_res = transfer_items(
            &[base.join("saved.txt").to_string_lossy().to_string()],
            &empty_dir.to_string_lossy(),
            true,
            ConflictStrategy::Ask,
        )
        .unwrap();
        let mv_snap = mv_res.completed[0].dest_snapshot.clone().unwrap();

        fs::rename(empty_dir.join("saved.txt"), empty_dir.join("relocated.txt")).unwrap();
        fs::write(empty_dir.join("saved.txt"), "brand_new_24_byte_file!!").unwrap();
        let chk_move = check_undo_targets(&[mv_snap]).unwrap();
        assert_eq!(chk_move.replaced_count, 1);

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_undo_replace_when_new_file_moved_externally_produces_no_noop_redo_and_lists_mixed_missing() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_ext_move_rep_{}", now_ms()));
        let src_dir = base.join("Src");
        let copy_dir = base.join("Copy");
        let swap_dir = base.join("Swap");
        fs::create_dir_all(&src_dir).unwrap();
        fs::create_dir_all(&copy_dir).unwrap();
        fs::create_dir_all(&swap_dir).unwrap();

        // Single-item scenario from Round 5 P2-2:
        // Original Copy/edit.txt = "delta"; replaced by "bravo"; then "bravo" moved externally to Swap/external.txt
        fs::write(src_dir.join("edit.txt"), "bravo").unwrap();
        fs::write(copy_dir.join("edit.txt"), "delta").unwrap();

        let rep = transfer_items(
            &[src_dir.join("edit.txt").to_string_lossy().to_string()],
            &copy_dir.to_string_lossy(),
            false,
            ConflictStrategy::Replace,
        )
        .unwrap();
        let single_undo = vec![CopyUndoItem {
            copied_path: rep.completed[0].to.clone(),
            replaced_backup_id: rep.completed[0].replaced_backup_id.clone(),
            snapshot: rep.completed[0].dest_snapshot.clone(),
        }];

        fs::rename(copy_dir.join("edit.txt"), swap_dir.join("external.txt")).unwrap();
        assert!(!copy_dir.join("edit.txt").exists());

        // Undo MUST restore "delta" AND produce 0 redo_items (with edit.txt in unredoable_targets)
        let single_res = undo_copy_batch(&single_undo).unwrap();
        assert_eq!(single_res.undone_count, 1);
        assert!(single_res.redo_items.is_empty());
        assert_eq!(single_res.unredoable_targets.len(), 1);
        assert!(single_res.unredoable_targets[0].ends_with("edit.txt"));
        assert_eq!(fs::read_to_string(copy_dir.join("edit.txt")).unwrap(), "delta");
        assert_eq!(fs::read_to_string(swap_dir.join("external.txt")).unwrap(), "bravo");

        // Mixed-batch scenario: `a.txt` still present, `b.txt` moved externally before Undo
        fs::write(src_dir.join("a.txt"), "new_a").unwrap();
        fs::write(src_dir.join("b.txt"), "new_b").unwrap();
        fs::write(copy_dir.join("a.txt"), "old_a").unwrap();
        fs::write(copy_dir.join("b.txt"), "old_b").unwrap();

        let batch_rep = transfer_items(
            &[
                src_dir.join("a.txt").to_string_lossy().to_string(),
                src_dir.join("b.txt").to_string_lossy().to_string(),
            ],
            &copy_dir.to_string_lossy(),
            false,
            ConflictStrategy::Replace,
        )
        .unwrap();
        let batch_undo: Vec<CopyUndoItem> = batch_rep
            .completed
            .iter()
            .map(|c| CopyUndoItem {
                copied_path: c.to.clone(),
                replaced_backup_id: c.replaced_backup_id.clone(),
                snapshot: c.dest_snapshot.clone(),
            })
            .collect();

        fs::rename(copy_dir.join("b.txt"), swap_dir.join("moved_b.txt")).unwrap();
        let mixed_undo_res = undo_copy_batch(&batch_undo).unwrap();
        assert_eq!(mixed_undo_res.undone_count, 2);
        assert_eq!(mixed_undo_res.redo_items.len(), 1);
        assert!(mixed_undo_res.redo_items[0].target_path.ends_with("a.txt"));
        assert_eq!(mixed_undo_res.unredoable_targets.len(), 1);
        assert!(mixed_undo_res.unredoable_targets[0].ends_with("b.txt"));
        assert_eq!(fs::read_to_string(copy_dir.join("a.txt")).unwrap(), "old_a");
        assert_eq!(fs::read_to_string(copy_dir.join("b.txt")).unwrap(), "old_b");

        // Redoing the remaining actionable item `a.txt` restores "new_a" while keeping `b.txt` at "old_b"
        let mixed_redo_res = redo_copy_batch(&mixed_undo_res.redo_items).unwrap();
        assert_eq!(mixed_redo_res.undo_items.len(), 1);
        assert!(mixed_redo_res.missing_targets.is_empty());
        assert_eq!(fs::read_to_string(copy_dir.join("a.txt")).unwrap(), "new_a");
        assert_eq!(fs::read_to_string(copy_dir.join("b.txt")).unwrap(), "old_b");

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_list_terminal_apps_default_entry_first() {
        let terms = list_terminal_apps();
        assert!(!terms.is_empty());
        assert_eq!(terms[0].id, "terminal");
        assert!(terms[0].is_default);
        assert!(terms[0].installed);
        assert!(terms.iter().any(|t| t.id == "tabby"));
        assert!(terms.iter().any(|t| t.id == "iterm2"));
    }

    #[test]
    fn test_updater_semver_proxy_and_asset_matching() {
        assert!(is_newer_version("0.1.0", "v0.1.1"));
        assert!(is_newer_version("0.1.9", "0.2.0"));
        assert!(is_newer_version("0.2.0-beta.1", "0.2.0"));
        assert!(!is_newer_version("0.2.0", "v0.2.0"));
        assert!(!is_newer_version("0.2.0", "0.1.9"));
        assert!(!is_newer_version("0.2.0", "0.2.0-rc.1"));

        let scutil_sample = "\
<dictionary> {
  HTTPEnable : 1
  HTTPPort : 7890
  HTTPProxy : 127.0.0.1
  HTTPSEnable : 1
  HTTPSPort : 7890
  HTTPSProxy : 127.0.0.1
}";
        assert_eq!(
            parse_macos_scutil_proxy(scutil_sample).as_deref(),
            Some("http://127.0.0.1:7890")
        );

        let assets = vec![
            ("SHA256SUMS.txt", "https://example.com/sums.txt", 256),
            (
                "MacExplorer_0.2.0_macos_universal.dmg",
                "https://example.com/u.dmg",
                8_200_000,
            ),
            (
                "MacExplorer_0.2.0_macos_universal.app.zip",
                "https://example.com/u.app.zip",
                8_000_000,
            ),
            (
                "MacExplorer_0.2.0_amd64.AppImage",
                "https://example.com/l.AppImage",
                70_000_000,
            ),
        ];

        let mac_arm = select_compatible_asset(&assets, "macos", "aarch64", false).unwrap();
        assert_eq!(mac_arm.0, "MacExplorer_0.2.0_macos_universal.app.zip");

        let mac_x64 = select_compatible_asset(&assets, "macos", "x86_64", false).unwrap();
        assert_eq!(mac_x64.0, "MacExplorer_0.2.0_macos_universal.app.zip");

        let linux_x64 = select_compatible_asset(&assets, "linux", "x86_64", true).unwrap();
        assert_eq!(linux_x64.0, "MacExplorer_0.2.0_amd64.AppImage");
        assert!(select_compatible_asset(&assets, "linux", "aarch64", true).is_none());
    }

    #[test]
    fn test_read_and_save_text_file_preserves_bom_crlf_permissions_and_symlinks() {
        use std::os::unix::fs::{symlink, PermissionsExt};

        let base = std::env::temp_dir().join(format!("macexplorer_ut_editor_{}", now_ms()));
        fs::create_dir_all(&base).unwrap();

        // 1. UTF-8 BOM + CRLF preservation & executable mode preservation
        let crlf_path = base.join("LAKE资产.txt");
        let mut raw_bytes = vec![0xEF, 0xBB, 0xBF];
        raw_bytes.extend_from_slice("第一行\r\n第二行: 100\r\n".as_bytes());
        fs::write(&crlf_path, &raw_bytes).unwrap();
        fs::set_permissions(&crlf_path, fs::Permissions::from_mode(0o750)).unwrap();

        let doc = read_text_file(&crlf_path.to_string_lossy()).unwrap();
        assert_eq!(doc.encoding, "UTF-8 with BOM");
        assert!(doc.has_bom);
        assert_eq!(doc.line_ending, "CRLF");
        assert_eq!(doc.content, "第一行\n第二行: 100\n");
        assert!(!doc.readonly && !doc.is_binary);

        // Edit via symlink -> must update target file, preserve symlink, BOM, CRLF, and 0o750 mode!
        let link_path = base.join("link_lake.txt");
        symlink(&crlf_path, &link_path).unwrap();

        let saved_entry = save_text_file(
            &link_path.to_string_lossy(),
            "第一行\n第二行: 200\n第三行\n",
            Some("CRLF"),
        )
        .unwrap();
        assert!(saved_entry.is_symlink);

        let disk_bytes = fs::read(&crlf_path).unwrap();
        assert!(disk_bytes.starts_with(&[0xEF, 0xBB, 0xBF]));
        assert_eq!(
            std::str::from_utf8(&disk_bytes[3..]).unwrap(),
            "第一行\r\n第二行: 200\r\n第三行\r\n"
        );
        let mode = fs::metadata(&crlf_path).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o750);

        // 2. Binary file guard marks is_binary = true and refuses save
        let bin_path = base.join("sample.bin");
        fs::write(&bin_path, [0x89, b'P', b'N', b'G', 0x00, 0x01, 0x02]).unwrap();
        let bin_doc = read_text_file(&bin_path.to_string_lossy()).unwrap();
        assert!(bin_doc.is_binary && bin_doc.readonly);
        assert!(save_text_file(&bin_path.to_string_lossy(), "corrupt", Some("LF")).is_err());

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_directory_watcher_detects_external_file_creation() {
        use std::sync::mpsc;
        use std::time::Duration;

        let base = std::env::temp_dir().join(format!("macexplorer_ut_watch_{}", now_ms()));
        fs::create_dir_all(&base).unwrap();
        let base_str = base.to_string_lossy().to_string();

        let (tx, rx) = mpsc::channel::<Vec<String>>();
        let watcher = DirectoryWatcher::new(move |paths| {
            let _ = tx.send(paths);
        });
        watcher.set_watched_directories(std::slice::from_ref(&base_str));

        // Give OS watcher registration a brief moment, then externally create `events.jsonl`
        std::thread::sleep(Duration::from_millis(40));
        fs::write(base.join("events.jsonl"), "{\"event\":\"created\"}\n").unwrap();

        let notified = rx
            .recv_timeout(Duration::from_secs(2))
            .expect("watcher should report external file creation within 2s");
        assert!(
            notified.iter().any(|p| p == &base_str),
            "expected watched directory {} in {:?}",
            base_str,
            notified
        );

        drop(watcher);
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn test_reveal_batch_parent_dir_coalescing() {
        let base = std::env::temp_dir().join(format!("macexplorer_ut_reveal_{}", now_ms()));
        fs::create_dir_all(&base).unwrap();
        let child = base.join("xdl-pod-start-and-failover.html");
        fs::write(&child, b"<html></html>").unwrap();

        let dir_str = base.to_string_lossy().to_string();
        let file_str = child.to_string_lossy().to_string();

        assert!(is_redundant_parent_dir_batch(
            std::slice::from_ref(&dir_str),
            false,
            std::slice::from_ref(&file_str),
            true
        ));
        assert!(is_redundant_parent_dir_batch(
            std::slice::from_ref(&dir_str),
            false,
            std::slice::from_ref(&file_str),
            false
        ));
        assert!(!is_redundant_parent_dir_batch(
            std::slice::from_ref(&file_str),
            true,
            std::slice::from_ref(&dir_str),
            false
        ));
        assert!(!is_redundant_parent_dir_batch(
            std::slice::from_ref(&dir_str),
            true,
            std::slice::from_ref(&file_str),
            true
        ));

        let _ = fs::remove_dir_all(&base);
    }
}

