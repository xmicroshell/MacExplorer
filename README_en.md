<div align="center">

<img src="./docs/assets/logo.png" alt="MacExplorer Logo" width="112" height="112" />

# MacExplorer

**A Native Desktop File Browser Bringing Windows 10 / 11 File Explorer UX to macOS & Linux**  
*Windows 10/11 File Explorer Anatomy × 9 Configurable Visual Skins × Transactional Rust Core*

[![CI](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml)
[![Release](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml)
[![Rust](https://img.shields.io/badge/Core-Rust%202021-dea584?logo=rust)](./crates/macexplorer-core)
[![Tauri v2](https://img.shields.io/badge/Desktop-Tauri%20v2-24c8db?logo=tauri)](./src-tauri)
[![Platform](https://img.shields.io/badge/Platform-macOS%20Universal%20%7C%20Linux-007aff?logo=apple)](https://github.com/xmicroshell/MacExplorer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

**[简体中文 (README.md)](./README.md)** · **English**

</div>

---

## ✨ Why MacExplorer?

Switching from **Windows 10 / Windows 11 File Explorer** to macOS Finder often breaks years of productive muscle memory—from pressing `Enter` expecting to open a folder (only to trigger rename), to missing a writable breadcrumb/path address bar, command bar Cut/Copy/Paste, expandable drive trees, and Windows-style drive capacity bars.

Built natively with **Rust + Tauri v2 + React 18 / TypeScript**, **MacExplorer** combines:
- **Authentic Windows 10 / 11 Layout & Interactions**: Multi-tab strip, dual-mode breadcrumb + raw path address bar (`Alt+D` / `Ctrl/⌘+L`), instant switching between the **Windows 11 Command Bar** and **Windows 10 Classic Ribbon**, drag-to-reorder **Quick Access**, and a dual-mode **Details / Live Preview** right pane.
- **9 Configurable Visual Skins**: Ships by default with **macOS Liquid Glass** so it feels right at home on macOS, while letting you switch in one click to **Windows 11 Fluent Mica**, **Windows 10 Classic Aero**, **JetBrains Islands (New UI)**, or **VS Code Modern**.
- **Zero-Data-Loss Transactional File Engine**: File replacements, batch transfers, ZIP extraction, and multi-cycle `Ctrl/⌘+Z` / `Ctrl/⌘+Y` Undo/Redo use **same-volume atomic temp staging**, a **persistent Undo Backup Vault**, and **`(dev, inode)` file identity verification** so interrupted writes or external edits never lose user data.
- **Deep macOS System Integration & 8 UI Languages**: Optional `NSFileViewer` integration routes `"Reveal in Finder"` from VS Code and browsers directly into MacExplorer (with zero-restart transparent forwarding back to Finder when disabled). Configurable **Terminal launcher** defaults to **macOS `Terminal.app`** and auto-detects installed terminals (`iTerm2`, `Tabby`, `Warp`, `Ghostty`, `WezTerm`, `Alacritty`, `kitty`). Follows **system language by default** with 8 built-in languages.

---

## 🖥️ Main Interface & Interactive Walkthrough

### Main Interface Overview (`macOS Liquid Glass` Skin + `Win11 Command Bar` + Multi-Tabs & Live Code Preview)

<div align="center">
  <img src="./docs/assets/main-liquid-glass-en.png" alt="MacExplorer Main Interface (English)" width="100%" />
</div>

### Core Workflow Walkthrough (Animated GIF)

> Showcasing: **This PC & Drive Capacity Bar** → **Multi-Tab Details + Live Preview** → **Classic Windows 10 Ribbon** → **Context Menu** → **System Language (8 Locales) & Terminal App (`Terminal` / `iTerm2` / `Tabby`) Settings** → **Properties & Rust SHA-256 Checksums** → **Photo Gallery Compact Zoom**

<div align="center">
  <img src="./docs/assets/workflow-demo.gif" alt="MacExplorer Core Workflow Animated Demo" width="100%" />
</div>

---

## 🎨 9 Configurable Visual Skins (Animated GIF)

Keep the exact same Windows 10 / 11 spatial layout while switching visual aesthetics on the fly:

<div align="center">
  <img src="./docs/assets/skins-demo.gif" alt="MacExplorer 9 Visual Skins Showcase" width="100%" />
</div>

| Skin Family | Variants | Recommended Toolbar | Visual Highlights |
| :--- | :--- | :--- | :--- |
| **macOS Liquid Glass** | `Daylight` / `Midnight` | Win11 Command Bar | Translucent Apple Liquid Glass refraction & specular borders tailored for macOS (Default) |
| **Windows 11 Fluent Mica** | `Light` / `Dark` | Win11 Command Bar | Authentic Win11 24H2 Mica surfaces, rounded tabs, and Segoe-inspired hierarchy |
| **Windows 10 Classic Aero** | `Classic Light` | Win10 Classic Ribbon | Crisp square borders, `#CCE8FF` selection rectangles, and full `File \| Home \| Share \| View` Ribbon |
| **JetBrains Islands** | `Dark` / `Light` | Win11 Command Bar | IntelliJ / RustRover New UI floating islands with crisp developer monospace metadata |
| **VS Code Modern** | `Dark` / `Light` | Win11 Command Bar | VS Code Dark/Light Modern palette, `#0078D4` focus rings, and signature status bar |

---

## 📸 Multi-View Feature Gallery

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-this-pc.png" alt="This PC and Drive Capacity Bar" width="100%" />
      <p align="center"><b>This PC</b>: System folders, Windows-style drive capacity progress bars, expandable directory tree, and drag-to-reorder Quick Access</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-win10-ribbon.png" alt="Windows 10 Classic Ribbon Mode" width="100%" />
      <p align="center"><b>Windows 10 Classic Aero + Ribbon</b>: Complete <code>File | Home | Share | View</code> command groups with stationary window chrome</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-jetbrains-properties.png" alt="JetBrains Dark Skin and SHA-256 Properties" width="100%" />
      <p align="center"><b>JetBrains Islands Dark + Properties</b>: Recursive folder counts, POSIX permissions, and native Rust <code>MD5 / SHA-1 / SHA-256</code> hashing</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-gallery-compact.png" alt="Photo Gallery Compact Zoom" width="100%" />
      <p align="center"><b>Photo Gallery & Compact Zoom</b>: Smooth thumbnail slider scaling down to ultra-dense <code>64px</code> grids with live metadata inspector</p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="./docs/assets/view-settings-lang-terminal.png" alt="Language and Terminal Settings" width="82%" />
  <p><b>Unified Settings (⚙)</b>: <b>Follows OS language by default</b> across 8 built-in languages (<code>English</code>, <code>简体中文</code>, <code>繁體中文</code>, <code>日本語</code>, <code>한국어</code>, <code>Deutsch</code>, <code>Français</code>, <code>Español</code>) and lets you pick your preferred <b>Terminal app</b> (macOS <code>Terminal.app</code> by default, or auto-detected <code>iTerm2</code>, <code>Tabby</code>, <code>Warp</code>, <code>Ghostty</code>, <code>WezTerm</code>, <code>Alacritty</code>, <code>kitty</code>, or a custom app)</p>
</div>

---

## 🏗️ Architecture & Core Engineering Flows

### 1. Layered System Architecture (`React 18 UI` ↔ `Tauri v2 / AppleEvents` ↔ `Rust Core`)

```mermaid
flowchart TB
    subgraph UI["Frontend UX & Multi-Skin Layer (React 18 + TypeScript)"]
        Chrome["Multi-Tab Strip + Dual Breadcrumb / Raw Path Address Bar"]
        Toolbars["Switchable Win11 Command Bar & Win10 Classic Ribbon"]
        Views["8 Explorer View Modes + Compact Gallery (64px-280px) + Live Preview"]
        SkinI18n["9-Theme CSS Skin Engine + System-Locale i18n (8 Languages)"]
    end

    subgraph Bridge["Native Desktop Bridge & macOS Integration (Tauri v2 + objc2)"]
        IPC["Typed Tauri Command IPC"]
        AE["NSAppleEventManager ('misc'/'mvis') & RunEvent::Opened"]
        ViewerProxy["NSFileViewer Status Check & Zero-Restart Finder Proxy"]
    end

    subgraph Core["macexplorer-core Pure Rust File & Safety Engine"]
        TxFS["Same-Volume Temp Staging + Atomic Replace (RENAME_EXCL / RENAME_NOREPLACE)"]
        Vault["Persistent Undo Backup Vault + (dev, inode) File Identity Guard"]
        Inspect["Streaming MD5/SHA-1/SHA-256 + Conflict-Aware ZIP + Hex/Code Preview"]
        Term["Auto-Discovered Terminal Launcher (Terminal / iTerm2 / Tabby / Warp / Ghostty...)"]
    end

    Chrome --> IPC
    Toolbars --> IPC
    Views --> IPC
    SkinI18n --> Chrome
    AE --> ViewerProxy
    ViewerProxy -->|"MacExplorer Active"| Chrome
    ViewerProxy -->|"Restored to Finder"| Finder["macOS Finder (Direct AppleScript Reveal)"]
    IPC --> TxFS
    IPC --> Vault
    IPC --> Inspect
    IPC --> Term
```

### 2. Zero-Data-Loss Transactional Replace & `(dev, inode)` Identity-Verified Undo/Redo

Naive file managers delete an existing destination before copying—risking **permanent data loss** on disk-full or interrupted cross-volume transfers—and track Undo history by path alone, risking accidental deletion of newer files created by external editors. `macexplorer-core` eliminates both hazards:

```mermaid
flowchart TD
    Start["User Triggers Copy / Move / ZIP Extract"] --> Plan["Intra-Batch & Destination Conflict Scan"]
    Plan -->|"Conflict Detected"| Modal["Conflict Dialog: Replace / Skip / Keep Both (- Copy)"]
    Plan -->|"No Conflict"| Stage["Write to Hidden Same-Volume Staging File (.macexplorer_stage_*)"]
    Modal -->|"Replace"| Stage
    Modal -->|"Keep Both"| Unique["Reserve Unique Copy Name & Exclusive Commit"]
    Stage --> WriteOK{"Write & Metadata Sync Succeeded?"}
    WriteOK -->|"Failed Midway (e.g. Disk Full)"| Rollback["Clean Staging File · Original Target 100% Intact"]
    WriteOK -->|"Succeeded"| Backup["Move Previous Target into Persistent Undo Backup Vault"]
    Backup --> Commit["Atomically Rename Staged File into Destination"]
    Unique --> Snap["Capture Snapshot (dev, inode, size, mtime, symlink)"]
    Commit --> Snap

    Snap --> UndoReq["User Presses Ctrl/⌘ + Z (Undo) or Ctrl/⌘ + Y (Redo)"]
    UndoReq --> CheckID{"Verify On-Disk (dev, inode) & Content Fingerprint"}
    CheckID -->|"Modified or Replaced Externally"| Confirm["Prompt Safety Confirmation · Cancel Preserves History"]
    CheckID -->|"Identity Matches"| Restore["Trash New Item & Atomically Restore Previous Version from Vault"]
    Confirm -->|"User Confirms"| Restore
```

### 3. macOS `NSFileViewer` External Reveal & Configurable Terminal Dispatch

Take over `"Reveal in Finder"` from apps like VS Code or Chrome, and restore stock Finder at any time **without restarting running apps**; launch your preferred terminal directly at the selected folder:

```mermaid
flowchart LR
    subgraph External["External App File Reveal (e.g. VS Code 'Reveal in Finder')"]
        VSCode["VS Code / Browser Triggers Reveal"] --> Event["macOS Dispatches 'mvis' AppleEvent or file:// URL"]
        Event --> CheckViewer{"Check defaults -g NSFileViewer"}
        CheckViewer -->|"com.macexplorer.explorer"| FocusTab["Focus MacExplorer · Open Parent Folder & Select + Scroll to File"]
        CheckViewer -->|"Restored to Finder (Bypasses App Cache)"| ProxyFinder["Forward Directly to com.apple.finder via AppleScript"]
    end

    subgraph TerminalFlow["Configurable Terminal Launch ('Terminal' Button / Context Menu)"]
        ClickTerm["Click 'Terminal' or 'Open in Terminal'"] --> ReadPref{"Read Preferred Terminal Setting"}
        ReadPref -->|"Default (macOS Terminal)"| OpenAppleTerm["open -a Terminal.app <dir>"]
        ReadPref -->|"Tabby"| OpenTabby["Tabby.app/Contents/MacOS/Tabby open <dir>"]
        ReadPref -->|"iTerm2 / Warp / Ghostty"| OpenModern["open -a <Terminal.app> <dir>"]
        ReadPref -->|"WezTerm / Alacritty / kitty"| OpenCLI["Pass --cwd / --working-directory / --directory <dir>"]
    end
```

### 4. Zero-Queue Linux → macOS Universal Cross-Compilation Release Pipeline

To avoid GitHub Actions hosted `macos-latest` runner queues, releases cross-compile, sign, and package universal macOS bundles directly on `ubuntu-24.04` runners with **zero queue wait**:

```mermaid
flowchart LR
    Trigger["Manual GitHub Actions Release Dispatch"] --> Runner["ubuntu-24.04 Runner (0s Queue)"]
    Runner --> Web["Vite + TypeScript Production Frontend Build"]
    Web --> Arm64["Rust Cross-Compile aarch64-apple-darwin (Apple Silicon)"]
    Web --> X64["Rust Cross-Compile x86_64-apple-darwin (Intel)"]
    Arm64 --> Lipo["llvm-lipo Universal Binary Merge"]
    X64 --> Lipo
    Lipo --> Sign["rcodesign Deep Ad-hoc SHA-256 Bundle Signing"]
    Sign --> Pack["genisoimage + libdmg-hfsplus Apple UDIF .dmg & .app.zip"]
    Pack --> Pub["Publish Git Tag, GitHub Release & SHA256SUMS.txt"]
```

---

## ⌨️ Keyboard Shortcuts (`Ctrl` & `⌘ Command` Dual Support)

Both Windows muscle memory (`Ctrl`) and Mac modifiers (`⌘ Command`) work interchangeably:

| Shortcut | Action |
| :--- | :--- |
| `Enter` | **Open** selected folder or file (eliminates Finder's Enter-to-rename trap) |
| `F2` | **Inline rename** (auto-selects filename stem while preserving `.ext`) |
| `Alt + D` / `Ctrl/⌘ + L` / `F4` | Focus Address Bar to type or paste paths (`/Users/...`, `~`, or `C:\...`) |
| `Backspace` / `Alt + Up` | Go up one parent directory level |
| `Alt + Left` / `Alt + Right` | Navigate Back / Forward in tab history |
| `Ctrl/⌘ + T` / `Ctrl/⌘ + W` | New tab / Close active tab (**Middle-click** any folder to open in background tab) |
| `Ctrl/⌘ + C` / `X` / `V` | Copy / Cut (with dimmed icon feedback) / Paste (same-folder creates `- Copy`) |
| `Ctrl/⌘ + Shift + N` | Create New Folder and start inline rename immediately |
| `Ctrl/⌘ + Shift + C` | Copy full POSIX path(s) of selected items to clipboard |
| `Ctrl/⌘ + Z` / `Ctrl/⌘ + Y` | **Undo / Redo** (Create, Copy, Move, Rename, Trash, ZIP Compress & Extract) |
| `Delete` / `⌘ + Backspace` | Move selected items to Recycle Bin (macOS `~/.Trash` with 1-click Restore) |
| `Shift + Delete` | Permanently delete selected items |
| `Alt + Enter` | Open **Properties** dialog (recursive item counts, permissions & `MD5 / SHA-1 / SHA-256`) |
| `Alt + P` / `Alt + Shift + P` | Toggle **Live Preview Pane** / **Details Pane** |
| `F5` / `Esc` | Refresh current directory & preview cache / Dismiss top-most modal or menu |

---

## 🚀 Installation & One-Click GitHub Release

### Option 1: One-Click Release via GitHub Actions
1. Open the repository **Actions** tab → select **Release MacExplorer**.
2. Click **Run workflow**:
   - **`tag`**: Release version tag (e.g. `v0.2.0`).
   - **`target_platforms`**: Defaults to `macos-only` (produces Universal `arm64 + x86_64` `.dmg` and `.app.zip`); choose `macos-and-linux` to also build Linux `.deb` and `.AppImage` bundles.
   - **`macos_builder`**: Defaults to **`ubuntu-24.04-cross`** (0-second queue Linux → macOS Universal cross-compilation); native `macos-15-intel` and `macos-latest` runners are also selectable.
3. Download the generated `.dmg` / `.app.zip` and `SHA256SUMS.txt` from **Releases**.

> [!TIP]
> **First Launch on macOS (Ad-hoc Signed Builds)**: Open-source builds use ad-hoc code signing rather than a paid Apple Developer notarization certificate. If Gatekeeper blocks first launch after dragging `MacExplorer.app` to `/Applications`, run once in Terminal:
> ```bash
> xattr -cr /Applications/MacExplorer.app
> ```

### Option 2: Build Locally from Source

Prerequisites: **Rust (`rustup`)** + **Node.js (>= 20)**.

```bash
# 1. Install frontend dependencies & run all 16 Rust file-safety unit tests
npm install
cargo test

# 2. Build native MacExplorer.app and DMG on macOS
./scripts/build-macos.sh

# 3. (Optional) Cross-compile macOS Universal (arm64 + x86_64) .dmg & .app.zip on Ubuntu Linux
./scripts/cross-build-macos-linux.sh

# 4. Install to /Applications and launch on macOS
cp -R src-tauri/target/release/bundle/macos/MacExplorer.app /Applications/
open /Applications/MacExplorer.app
```

Live development mode:
```bash
npm run tauri:dev
```

---

## 📄 License

Released under the [MIT License](./LICENSE).
