use crate::fs_ops::{home_directory, now_ms};
use crate::models::{UpdateCheckResult, UpdateInstallResult, UpdateProgressPayload};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::Duration;

pub const GITHUB_REPO: &str = "xmicroshell/MacExplorer";
pub const GITHUB_RELEASES_HTML: &str = "https://github.com/xmicroshell/MacExplorer/releases";
pub const GITHUB_LATEST_API: &str =
    "https://api.github.com/repos/xmicroshell/MacExplorer/releases/latest";

#[derive(Debug, Clone, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

#[derive(Debug, Clone, Deserialize)]
struct GithubRelease {
    tag_name: String,
    name: Option<String>,
    body: Option<String>,
    html_url: Option<String>,
    published_at: Option<String>,
    draft: Option<bool>,
    assets: Vec<GithubAsset>,
}

pub fn current_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

pub fn normalize_version_str(raw: &str) -> String {
    let trimmed = raw.trim();
    trimmed
        .strip_prefix('v')
        .or_else(|| trimmed.strip_prefix('V'))
        .unwrap_or(trimmed)
        .trim()
        .to_string()
}

/// Parses a semantic version like `1.2.3` or `0.2.0-beta.1` into `([major, minor, patch], prerelease)`.
fn parse_semver(raw: &str) -> ([u64; 3], Option<String>) {
    let clean = normalize_version_str(raw);
    let (core_part, pre_part) = match clean.split_once('-') {
        Some((c, p)) => (c, Some(p.to_string())),
        None => (clean.as_str(), None),
    };
    let mut nums = [0u64; 3];
    for (idx, seg) in core_part.split('.').take(3).enumerate() {
        let digits: String = seg.chars().take_while(|c| c.is_ascii_digit()).collect();
        nums[idx] = digits.parse::<u64>().unwrap_or(0);
    }
    (nums, pre_part)
}

/// Returns `true` when `candidate` is strictly newer than `current`.
pub fn is_newer_version(current: &str, candidate: &str) -> bool {
    let (cur_nums, cur_pre) = parse_semver(current);
    let (cand_nums, cand_pre) = parse_semver(candidate);
    if cand_nums != cur_nums {
        return cand_nums > cur_nums;
    }
    match (cur_pre, cand_pre) {
        // Stable 0.2.0 is newer than pre-release 0.2.0-rc.1
        (Some(_), None) => true,
        (None, Some(_)) => false,
        (Some(a), Some(b)) => b > a,
        (None, None) => false,
    }
}

/// Parses `scutil --proxy` output on macOS to discover active System Settings HTTP/HTTPS/SOCKS proxies
/// (critical in mainland China when GUI apps launched from Dock don't inherit shell HTTPS_PROXY).
pub fn parse_macos_scutil_proxy(scutil_stdout: &str) -> Option<String> {
    let mut kv = HashMap::new();
    for line in scutil_stdout.lines() {
        if let Some((k, v)) = line.split_once(':') {
            kv.insert(k.trim().to_string(), v.trim().to_string());
        }
    }
    if kv.get("HTTPSEnable").map(|s| s.as_str()) == Some("1") {
        if let (Some(host), Some(port)) = (kv.get("HTTPSProxy"), kv.get("HTTPSPort")) {
            if !host.is_empty() && !port.is_empty() {
                return Some(format!("http://{}:{}", host, port));
            }
        }
    }
    if kv.get("HTTPEnable").map(|s| s.as_str()) == Some("1") {
        if let (Some(host), Some(port)) = (kv.get("HTTPProxy"), kv.get("HTTPPort")) {
            if !host.is_empty() && !port.is_empty() {
                return Some(format!("http://{}:{}", host, port));
            }
        }
    }
    if kv.get("SOCKSEnable").map(|s| s.as_str()) == Some("1") {
        if let (Some(host), Some(port)) = (kv.get("SOCKSProxy"), kv.get("SOCKSPort")) {
            if !host.is_empty() && !port.is_empty() {
                return Some(format!("socks5h://{}:{}", host, port));
            }
        }
    }
    None
}

fn detect_system_proxy() -> Option<String> {
    for key in ["HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy", "HTTP_PROXY", "http_proxy"]
    {
        if let Ok(val) = std::env::var(key) {
            let trimmed = val.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = Command::new("/usr/sbin/scutil").arg("--proxy").output() {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                return parse_macos_scutil_proxy(&text);
            }
        }
    }
    None
}

fn curl_binary() -> &'static str {
    if Path::new("/usr/bin/curl").is_file() {
        "/usr/bin/curl"
    } else {
        "curl"
    }
}

/// Selects the best matching release asset for the given `(os, arch)` tuple.
pub fn select_compatible_asset<'a>(
    assets: &'a [(&'a str, &'a str, u64)],
    os: &str,
    arch: &str,
    prefer_appimage: bool,
) -> Option<(&'a str, &'a str, u64)> {
    let mut best: Option<(i32, (&'a str, &'a str, u64))> = None;

    for &(name, url, size) in assets {
        let lower = name.to_ascii_lowercase();
        if lower.ends_with(".txt") || lower.ends_with(".sig") || lower.ends_with(".sha256") {
            continue;
        }

        let is_arm64 = lower.contains("arm64") || lower.contains("aarch64");
        let is_x64 = lower.contains("x86_64") || lower.contains("amd64") || lower.contains("x64") || lower.contains("intel");
        let is_universal = lower.contains("universal");

        let score = if os == "macos" {
            let is_app_zip = lower.ends_with(".app.zip") || lower.ends_with(".app.tar.gz");
            let is_dmg = lower.ends_with(".dmg");
            if !is_app_zip && !is_dmg {
                continue;
            }
            // Reject wrong CPU architecture
            if arch == "aarch64" && is_x64 && !is_universal {
                continue;
            }
            if arch == "x86_64" && is_arm64 && !is_universal {
                continue;
            }

            let mut s = 0;
            // Prefer .app.zip for direct fast in-place bundle extraction, with .dmg right behind
            if is_app_zip {
                s += 100;
            } else if is_dmg {
                s += 80;
            }
            if is_universal {
                s += 30;
            } else if (arch == "aarch64" && is_arm64) || (arch == "x86_64" && is_x64) {
                s += 35;
            } else {
                s += 15;
            }
            s
        } else if os == "linux" {
            let is_appimage = lower.ends_with(".appimage");
            let is_deb = lower.ends_with(".deb");
            if !is_appimage && !is_deb {
                continue;
            }
            if arch == "aarch64" && is_x64 {
                continue;
            }
            if arch == "x86_64" && is_arm64 {
                continue;
            }

            let mut s = 0;
            if prefer_appimage {
                s += if is_appimage { 100 } else { 60 };
            } else {
                s += if is_appimage { 90 } else { 85 };
            }
            if (arch == "aarch64" && is_arm64) || (arch == "x86_64" && is_x64) {
                s += 30;
            }
            s
        } else {
            continue;
        };

        if best.map(|(b_score, _)| score > b_score).unwrap_or(true) {
            best = Some((score, (name, url, size)));
        }
    }

    best.map(|(_, item)| item)
}

fn classify_curl_failure(exit_code: Option<i32>, stderr: &str) -> (String, String) {
    let lower = stderr.to_ascii_lowercase();
    let kind = if exit_code == Some(28) || lower.contains("timed out") || lower.contains("timeout") {
        "timeout"
    } else {
        "connection_failed"
    };
    let clean_msg = stderr.trim();
    let detail = if clean_msg.is_empty() {
        format!("curl exited with code {:?}", exit_code)
    } else {
        clean_msg.to_string()
    };
    (kind.to_string(), detail)
}

fn fetch_url_with_fallback(url: &str, connect_timeout_secs: u32, max_time_secs: u32) -> Result<(u16, String), (String, String)> {
    let proxy = detect_system_proxy();
    let run_once = |use_proxy: Option<&str>| -> Result<(u16, String), (Option<i32>, String)> {
        let mut cmd = Command::new(curl_binary());
        cmd.args([
            "-sS",
            "-L",
            "--connect-timeout",
            &connect_timeout_secs.to_string(),
            "--max-time",
            &max_time_secs.to_string(),
            "-H",
            "Accept: application/vnd.github+json",
            "-H",
            "User-Agent: MacExplorer-Updater",
            "-w",
            "\n__MACEXPLORER_HTTP_STATUS__:%{http_code}",
        ]);
        if let Some(px) = use_proxy {
            cmd.args(["--proxy", px]);
        }
        cmd.arg(url);

        let out = cmd.output().map_err(|e| (None, e.to_string()))?;
        if !out.status.success() {
            let err_txt = String::from_utf8_lossy(&out.stderr).to_string();
            return Err((out.status.code(), err_txt));
        }
        let body_and_code = String::from_utf8_lossy(&out.stdout).to_string();
        if let Some((body, status_str)) = body_and_code.rsplit_once("\n__MACEXPLORER_HTTP_STATUS__:") {
            let code = status_str.trim().parse::<u16>().unwrap_or(200);
            Ok((code, body.to_string()))
        } else {
            Ok((200, body_and_code))
        }
    };

    if let Some(ref px) = proxy {
        match run_once(Some(px.as_str())) {
            Ok(res) => return Ok(res),
            Err(_) => {
                // Fallback to direct connection if local proxy port wasn't actually running
            }
        }
    }

    run_once(None).map_err(|(code, err)| classify_curl_failure(code, &err))
}

pub fn check_github_update() -> UpdateCheckResult {
    let cur_ver = current_app_version();
    let sys_os = std::env::consts::OS.to_string();
    let sys_arch = std::env::consts::ARCH.to_string();

    let base_err = |status: &str, kind: Option<String>, detail: Option<String>| UpdateCheckResult {
        status: status.to_string(),
        current_version: cur_ver.clone(),
        latest_version: None,
        release_name: None,
        release_notes: None,
        published_at: None,
        html_url: GITHUB_RELEASES_HTML.to_string(),
        asset_name: None,
        asset_download_url: None,
        asset_size: None,
        sha256sums_url: None,
        system_os: sys_os.clone(),
        system_arch: sys_arch.clone(),
        error_kind: kind,
        error_detail: detail,
    };

    let (http_code, body) = match fetch_url_with_fallback(GITHUB_LATEST_API, 8, 18) {
        Ok(r) => r,
        Err((kind, detail)) => {
            return base_err("network_error", Some(kind), Some(detail));
        }
    };

    if http_code == 404 {
        // Repo exists and is reachable, or no formal Release published yet -> check /releases?per_page=1 to cover pre-releases
        if let Ok((list_code, list_body)) = fetch_url_with_fallback(
            "https://api.github.com/repos/xmicroshell/MacExplorer/releases?per_page=1",
            8,
            15,
        ) {
            if list_code == 200 {
                if let Ok(mut list) = serde_json::from_str::<Vec<GithubRelease>>(&list_body) {
                    list.retain(|r| !r.draft.unwrap_or(false));
                    if let Some(first) = list.into_iter().next() {
                        return evaluate_github_release(first, &cur_ver, &sys_os, &sys_arch);
                    }
                }
                return UpdateCheckResult {
                    status: "up_to_date".to_string(),
                    current_version: cur_ver.clone(),
                    latest_version: Some(cur_ver),
                    release_name: None,
                    release_notes: None,
                    published_at: None,
                    html_url: GITHUB_RELEASES_HTML.to_string(),
                    asset_name: None,
                    asset_download_url: None,
                    asset_size: None,
                    sha256sums_url: None,
                    system_os: sys_os,
                    system_arch: sys_arch,
                    error_kind: None,
                    error_detail: None,
                };
            }
        }
        return UpdateCheckResult {
            status: "up_to_date".to_string(),
            current_version: cur_ver.clone(),
            latest_version: Some(cur_ver),
            release_name: None,
            release_notes: None,
            published_at: None,
            html_url: GITHUB_RELEASES_HTML.to_string(),
            asset_name: None,
            asset_download_url: None,
            asset_size: None,
            sha256sums_url: None,
            system_os: sys_os,
            system_arch: sys_arch,
            error_kind: None,
            error_detail: None,
        };
    }

    if http_code == 403 || http_code == 429 {
        return base_err(
            "network_error",
            Some("rate_limited".to_string()),
            Some(format!("GitHub API HTTP {} (rate limit or access restricted)", http_code)),
        );
    }

    if http_code >= 400 {
        return base_err(
            "network_error",
            Some("http_error".to_string()),
            Some(format!("GitHub API returned HTTP {}", http_code)),
        );
    }

    let release: GithubRelease = match serde_json::from_str(&body) {
        Ok(r) => r,
        Err(e) => {
            return base_err(
                "network_error",
                Some("parse_error".to_string()),
                Some(format!("Invalid GitHub API response: {}", e)),
            );
        }
    };

    evaluate_github_release(release, &cur_ver, &sys_os, &sys_arch)
}

fn evaluate_github_release(
    release: GithubRelease,
    cur_ver: &str,
    sys_os: &str,
    sys_arch: &str,
) -> UpdateCheckResult {
    let latest_ver = normalize_version_str(&release.tag_name);
    let html_url = release
        .html_url
        .unwrap_or_else(|| GITHUB_RELEASES_HTML.to_string());

    if !is_newer_version(cur_ver, &latest_ver) {
        return UpdateCheckResult {
            status: "up_to_date".to_string(),
            current_version: cur_ver.to_string(),
            latest_version: Some(latest_ver),
            release_name: release.name,
            release_notes: release.body,
            published_at: release.published_at,
            html_url,
            asset_name: None,
            asset_download_url: None,
            asset_size: None,
            sha256sums_url: None,
            system_os: sys_os.to_string(),
            system_arch: sys_arch.to_string(),
            error_kind: None,
            error_detail: None,
        };
    }

    let sha256sums_url = release
        .assets
        .iter()
        .find(|a| a.name.eq_ignore_ascii_case("SHA256SUMS.txt"))
        .map(|a| a.browser_download_url.clone());

    let prefer_appimage = std::env::var_os("APPIMAGE").is_some();
    let tuples: Vec<(&str, &str, u64)> = release
        .assets
        .iter()
        .map(|a| (a.name.as_str(), a.browser_download_url.as_str(), a.size))
        .collect();

    if let Some((asset_name, asset_url, asset_size)) =
        select_compatible_asset(&tuples, sys_os, sys_arch, prefer_appimage)
    {
        UpdateCheckResult {
            status: "update_available".to_string(),
            current_version: cur_ver.to_string(),
            latest_version: Some(latest_ver),
            release_name: release.name,
            release_notes: release.body,
            published_at: release.published_at,
            html_url,
            asset_name: Some(asset_name.to_string()),
            asset_download_url: Some(asset_url.to_string()),
            asset_size: Some(asset_size),
            sha256sums_url,
            system_os: sys_os.to_string(),
            system_arch: sys_arch.to_string(),
            error_kind: None,
            error_detail: None,
        }
    } else {
        UpdateCheckResult {
            status: "no_compatible_asset".to_string(),
            current_version: cur_ver.to_string(),
            latest_version: Some(latest_ver),
            release_name: release.name,
            release_notes: release.body,
            published_at: release.published_at,
            html_url,
            asset_name: None,
            asset_download_url: None,
            asset_size: None,
            sha256sums_url,
            system_os: sys_os.to_string(),
            system_arch: sys_arch.to_string(),
            error_kind: None,
            error_detail: None,
        }
    }
}

fn compute_file_sha256(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

fn download_file_with_progress<F>(
    url: &str,
    dest_file: &Path,
    expected_size: Option<u64>,
    on_progress: &mut F,
) -> Result<(), String>
where
    F: FnMut(UpdateProgressPayload),
{
    let proxy = detect_system_proxy();

    let run_download = |use_proxy: Option<&str>, progress_cb: &mut F| -> Result<(), String> {
        let _ = fs::remove_file(dest_file);
        let mut cmd = Command::new(curl_binary());
        cmd.args([
            "-sS",
            "-L",
            "--fail",
            "--connect-timeout",
            "12",
            "--speed-limit",
            "1024",
            "--speed-time",
            "20",
            "-H",
            "User-Agent: MacExplorer-Updater",
            "-o",
        ]);
        cmd.arg(dest_file);
        if let Some(px) = use_proxy {
            cmd.args(["--proxy", px]);
        }
        cmd.arg(url);
        cmd.stdout(Stdio::null());
        cmd.stderr(Stdio::piped());

        let mut child = cmd.spawn().map_err(|e| format!("Failed to start curl: {}", e))?;

        loop {
            match child.try_wait() {
                Ok(Some(status)) => {
                    if status.success() {
                        let final_bytes = fs::metadata(dest_file).map(|m| m.len()).unwrap_or(0);
                        progress_cb(UpdateProgressPayload {
                            stage: "downloading".to_string(),
                            percent: Some(100.0),
                            downloaded_bytes: final_bytes,
                            total_bytes: expected_size.or(Some(final_bytes)),
                        });
                        return Ok(());
                    } else {
                        let mut err_str = String::new();
                        if let Some(mut se) = child.stderr.take() {
                            let _ = se.read_to_string(&mut err_str);
                        }
                        let msg = err_str.trim();
                        return Err(if msg.is_empty() {
                            format!("Download failed (exit {:?})", status.code())
                        } else {
                            msg.to_string()
                        });
                    }
                }
                Ok(None) => {
                    let cur_bytes = fs::metadata(dest_file).map(|m| m.len()).unwrap_or(0);
                    let pct = expected_size.and_then(|tot| {
                        if tot > 0 {
                            Some(((cur_bytes as f64 / tot as f64) * 100.0).min(99.5))
                        } else {
                            None
                        }
                    });
                    progress_cb(UpdateProgressPayload {
                        stage: "downloading".to_string(),
                        percent: pct,
                        downloaded_bytes: cur_bytes,
                        total_bytes: expected_size,
                    });
                    thread::sleep(Duration::from_millis(180));
                }
                Err(e) => return Err(e.to_string()),
            }
        }
    };

    if let Some(ref px) = proxy {
        if run_download(Some(px.as_str()), on_progress).is_ok() {
            return Ok(());
        }
    }
    run_download(None, on_progress)
}

#[cfg(target_os = "macos")]
fn find_running_app_bundle() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    for anc in exe.ancestors() {
        if let Some(ext) = anc.extension().and_then(|e| e.to_str()) {
            if ext.eq_ignore_ascii_case("app") {
                return Some(anc.to_path_buf());
            }
        }
    }
    None
}

#[cfg(target_os = "macos")]
fn find_extracted_app_bundle(dir: &Path) -> Option<PathBuf> {
    if let Ok(rd) = fs::read_dir(dir) {
        for entry in rd.flatten() {
            let p = entry.path();
            if p.is_dir() {
                if p.extension()
                    .and_then(|e| e.to_str())
                    .map(|e| e.eq_ignore_ascii_case("app"))
                    .unwrap_or(false)
                {
                    return Some(p);
                }
            }
        }
    }
    None
}

#[cfg(target_os = "macos")]
fn is_dir_writable(dir: &Path) -> bool {
    let probe = dir.join(format!(".macexplorer_upd_probe_{}", std::process::id()));
    match File::create(&probe) {
        Ok(_) => {
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

pub fn download_and_install_update<F>(
    asset_name: &str,
    asset_url: &str,
    asset_size: Option<u64>,
    sha256sums_url: Option<&str>,
    target_version: &str,
    mut on_progress: F,
) -> Result<UpdateInstallResult, String>
where
    F: FnMut(UpdateProgressPayload),
{
    // Sanitize filename
    let safe_name: String = Path::new(asset_name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("MacExplorer_update_pkg")
        .to_string();

    let staging_dir = std::env::temp_dir().join(format!("macexplorer_update_{}", now_ms()));
    fs::create_dir_all(&staging_dir).map_err(|e| e.to_string())?;
    let archive_path = staging_dir.join(&safe_name);

    // 1. Download asset with stall timeout & progress callbacks
    if let Err(err) = download_file_with_progress(asset_url, &archive_path, asset_size, &mut on_progress) {
        let _ = fs::remove_dir_all(&staging_dir);
        return Err(err);
    }

    // 2. Verify SHA-256 checksum if SHA256SUMS.txt is published on the release
    if let Some(sums_url) = sha256sums_url {
        on_progress(UpdateProgressPayload {
            stage: "verifying".to_string(),
            percent: Some(100.0),
            downloaded_bytes: asset_size.unwrap_or(0),
            total_bytes: asset_size,
        });
        if let Ok((200, sums_text)) = fetch_url_with_fallback(sums_url, 8, 15) {
            let expected_hash = sums_text.lines().find_map(|line| {
                let mut parts = line.split_whitespace();
                let hash = parts.next()?;
                let fname = parts.next()?.trim_start_matches('*');
                if fname == safe_name && hash.len() == 64 {
                    Some(hash.to_ascii_lowercase())
                } else {
                    None
                }
            });
            if let Some(exp) = expected_hash {
                let actual = compute_file_sha256(&archive_path)?;
                if actual.to_ascii_lowercase() != exp {
                    let _ = fs::remove_dir_all(&staging_dir);
                    return Err(format!(
                        "SHA-256 checksum mismatch (expected {}, got {})",
                        &exp[..12],
                        &actual[..12]
                    ));
                }
            }
        }
    }

    // 3. Platform-specific extraction & installation
    #[cfg(target_os = "macos")]
    {
        on_progress(UpdateProgressPayload {
            stage: "extracting".to_string(),
            percent: Some(100.0),
            downloaded_bytes: asset_size.unwrap_or(0),
            total_bytes: asset_size,
        });

        let extract_dir = staging_dir.join("extracted");
        fs::create_dir_all(&extract_dir).map_err(|e| e.to_string())?;
        let lower_name = safe_name.to_ascii_lowercase();

        if lower_name.ends_with(".zip") {
            let status = Command::new("/usr/bin/ditto")
                .args(["-x", "-k"])
                .arg(&archive_path)
                .arg(&extract_dir)
                .status()
                .map_err(|e| format!("Failed to extract update zip: {}", e))?;
            if !status.success() {
                let _ = fs::remove_dir_all(&staging_dir);
                return Err("Failed to extract downloaded .app.zip archive".to_string());
            }
        } else if lower_name.ends_with(".dmg") {
            let mnt_dir = staging_dir.join("mnt");
            fs::create_dir_all(&mnt_dir).map_err(|e| e.to_string())?;
            let attach = Command::new("/usr/bin/hdiutil")
                .args(["attach", "-nobrowse", "-readonly", "-mountpoint"])
                .arg(&mnt_dir)
                .arg(&archive_path)
                .status()
                .map_err(|e| format!("Failed to mount DMG: {}", e))?;
            if !attach.success() {
                let _ = fs::remove_dir_all(&staging_dir);
                return Err("Failed to mount downloaded DMG image".to_string());
            }
            let copied_res = if let Some(mnt_app) = find_extracted_app_bundle(&mnt_dir) {
                Command::new("/usr/bin/ditto")
                    .arg(&mnt_app)
                    .arg(extract_dir.join("MacExplorer.app"))
                    .status()
                    .map(|s| s.success())
                    .unwrap_or(false)
            } else {
                false
            };
            let _ = Command::new("/usr/bin/hdiutil")
                .args(["detach", "-quiet"])
                .arg(&mnt_dir)
                .status();
            if !copied_res {
                let _ = fs::remove_dir_all(&staging_dir);
                return Err("MacExplorer.app not found inside DMG image".to_string());
            }
        }

        let Some(new_app_bundle) = find_extracted_app_bundle(&extract_dir) else {
            let _ = fs::remove_dir_all(&staging_dir);
            return Err("Extracted archive did not contain MacExplorer.app".to_string());
        };

        // Strip Gatekeeper quarantine xattr on the extracted bundle
        let _ = Command::new("/usr/bin/xattr")
            .arg("-cr")
            .arg(&new_app_bundle)
            .status();

        if let Some(target_app_bundle) = find_running_app_bundle() {
            let parent_dir = target_app_bundle
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_else(|| PathBuf::from("/Applications"));

            if is_dir_writable(&parent_dir) {
                on_progress(UpdateProgressPayload {
                    stage: "installing".to_string(),
                    percent: Some(100.0),
                    downloaded_bytes: asset_size.unwrap_or(0),
                    total_bytes: asset_size,
                });

                let pid = std::process::id();
                let backup_bundle = parent_dir.join(format!(".MacExplorer.backup.{}.app", pid));
                let script_path = staging_dir.join("apply_update.sh");
                let script = r#"#!/bin/sh
PID="$1"
NEW_APP="$2"
TARGET_APP="$3"
BACKUP_APP="$4"
STAGING_DIR="$5"

i=0
while kill -0 "$PID" 2>/dev/null && [ "$i" -lt 40 ]; do
  sleep 0.15
  i=$((i + 1))
done

rm -rf "$BACKUP_APP" 2>/dev/null
if [ -d "$TARGET_APP" ]; then
  mv "$TARGET_APP" "$BACKUP_APP" || exit 1
fi

if mv "$NEW_APP" "$TARGET_APP"; then
  rm -rf "$BACKUP_APP" 2>/dev/null
  /usr/bin/xattr -cr "$TARGET_APP" 2>/dev/null
  /usr/bin/open "$TARGET_APP"
  rm -rf "$STAGING_DIR" 2>/dev/null
else
  if [ -d "$BACKUP_APP" ] && [ ! -d "$TARGET_APP" ]; then
    mv "$BACKUP_APP" "$TARGET_APP"
  fi
  /usr/bin/open "$TARGET_APP"
fi
"#;
                fs::write(&script_path, script).map_err(|e| e.to_string())?;
                Command::new("/bin/sh")
                    .arg(&script_path)
                    .arg(pid.to_string())
                    .arg(&new_app_bundle)
                    .arg(&target_app_bundle)
                    .arg(&backup_bundle)
                    .arg(&staging_dir)
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()
                    .map_err(|e| format!("Failed to spawn update installer: {}", e))?;

                return Ok(UpdateInstallResult {
                    action: "relaunching".to_string(),
                    installed_path: target_app_bundle.to_string_lossy().to_string(),
                    version: target_version.to_string(),
                });
            }
        }

        // Fallback when not running inside a writable .app bundle: save to ~/Downloads and reveal
        let downloads_dir = home_directory().join("Downloads");
        let _ = fs::create_dir_all(&downloads_dir);
        let saved_pkg = downloads_dir.join(&safe_name);
        let _ = fs::copy(&archive_path, &saved_pkg);
        let _ = crate::inspect::reveal_in_finder(&saved_pkg.to_string_lossy());
        let _ = fs::remove_dir_all(&staging_dir);
        return Ok(UpdateInstallResult {
            action: "saved_to_downloads".to_string(),
            installed_path: saved_pkg.to_string_lossy().to_string(),
            version: target_version.to_string(),
        });
    }

    #[cfg(not(target_os = "macos"))]
    {
        on_progress(UpdateProgressPayload {
            stage: "installing".to_string(),
            percent: Some(100.0),
            downloaded_bytes: asset_size.unwrap_or(0),
            total_bytes: asset_size,
        });

        if safe_name.to_ascii_lowercase().ends_with(".appimage") {
            if let Ok(running_appimage) = std::env::var("APPIMAGE") {
                let target_file = PathBuf::from(&running_appimage);
                if let Some(parent) = target_file.parent() {
                    let staged_next = parent.join(format!(".MacExplorer_next_{}.AppImage", std::process::id()));
                    if fs::copy(&archive_path, &staged_next).is_ok() {
                        #[cfg(unix)]
                        {
                            use std::os::unix::fs::PermissionsExt;
                            let _ = fs::set_permissions(&staged_next, fs::Permissions::from_mode(0o755));
                        }
                        if fs::rename(&staged_next, &target_file).is_ok() {
                            let _ = Command::new(&target_file).spawn();
                            let _ = fs::remove_dir_all(&staging_dir);
                            return Ok(UpdateInstallResult {
                                action: "relaunching".to_string(),
                                installed_path: running_appimage,
                                version: target_version.to_string(),
                            });
                        }
                    }
                }
            }
        }

        let downloads_dir = home_directory().join("Downloads");
        let _ = fs::create_dir_all(&downloads_dir);
        let saved_pkg = downloads_dir.join(&safe_name);
        fs::copy(&archive_path, &saved_pkg).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        if safe_name.to_ascii_lowercase().ends_with(".appimage") {
            use std::os::unix::fs::PermissionsExt;
            let _ = fs::set_permissions(&saved_pkg, fs::Permissions::from_mode(0o755));
        }
        let _ = fs::remove_dir_all(&staging_dir);
        Ok(UpdateInstallResult {
            action: "saved_to_downloads".to_string(),
            installed_path: saved_pkg.to_string_lossy().to_string(),
            version: target_version.to_string(),
        })
    }
}
