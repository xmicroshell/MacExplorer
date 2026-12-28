<div align="center">

<img src="./docs/assets/logo.png" alt="MacExplorer Logo" width="112" height="112" />

# MacExplorer

**Windows 10 / 11 File Explorer Muscle Memory on macOS, Paired with Native-Grade Visual Aesthetics**  
*Windows 10 / 11 Explorer UX × Configurable Desktop Skins*

[![CI](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml)
[![Release](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml)
[![Platform](https://img.shields.io/badge/Platform-macOS%20Universal%20%7C%20Linux-007aff?logo=apple)](https://github.com/xmicroshell/MacExplorer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

**[简体中文 (README.md)](./README.md)** · **English**

</div>

---

## 💡 Design Philosophy: Familiar Muscle Memory, Flexible Aesthetics

Anyone moving from Windows to macOS—or working across both systems daily—runs into the same friction: **macOS looks refined, yet Finder constantly fights Windows File Explorer habits**. Pressing `Enter` renames instead of opening, there is no writable breadcrumb/path bar at the top, duplicating a file in place with `Ctrl+C / Ctrl+V` doesn't work the way you expect, and drive capacity bars are hidden away.

**MacExplorer is built around one core design philosophy—decoupling spatial interaction habits from visual styling:**

```mermaid
flowchart LR
    subgraph UX["1. Authentic Windows Explorer UX (Zero Re-learning)"]
        A1["Multi-Tabs + Dual Breadcrumb / Path Address Bar"]
        A2["Enter Opens · F2 Renames · Ctrl & ⌘ Both Work"]
        A3["Win11 Modern Command Bar / Win10 Classic Ribbon"]
    end

    UX --> Core["Design Philosophy: Keep Muscle Memory · Match Your Aesthetic"]

    subgraph Style["2. Configurable Skins & Seamless macOS Workflow"]
        B1["9 Visual Skins: Liquid Glass / Win11 / Win10 / JetBrains / VS Code"]
        B2["Workflow Links: VS Code File Reveal · 1-Click Terminal Launch"]
        B3["Peace-of-Mind Safety: Reversible Replacements · Multi-Step Undo/Redo"]
    end

    Core --> Style
```

1. **Strict Windows 10 / 11 Interaction Anatomy**: Every toolbar zone, address bar gesture, context menu action, and keyboard shortcut follows Windows File Explorer so years of muscle memory transfer to macOS effortlessly.
2. **Aesthetics That Belong on Your Desktop**: Ships by default with **macOS Liquid Glass** so it blends naturally into macOS, while letting you switch anytime to authentic **Windows 11 Fluent Mica**, **Windows 10 Classic Aero**, **JetBrains Islands**, or **VS Code Modern**.
3. **Fearless, Reversible File Management**: Every file operation—including overwriting existing files, extracting ZIP archives into populated folders, and batch cross-folder moves—is fully reversible via Undo/Redo and warns you before touching externally edited files.

---

## 🖥️ Main Interface & Interactive Walkthrough

### Main Interface View (`macOS Liquid Glass` Skin + `Win11 Command Bar` + Multi-Tabs & Live Preview)

<div align="center">
  <img src="./docs/assets/main-liquid-glass-en.png" alt="MacExplorer Main Interface" width="100%" />
</div>

### Everyday Workflow Tour (Animated GIF)

> Tour: **This PC & Drive Capacity Bar** → **Multi-Tab Details & Live Code Preview** → **Classic Win10 Ribbon Switch** → **Context Menu** → **Language & Terminal App Settings** → **Properties & Checksums** → **Photo Gallery Compact Zoom**

<div align="center">
  <img src="./docs/assets/workflow-demo.gif" alt="MacExplorer Workflow Demo" width="100%" />
</div>

---

## 🚀 Key Advantages Over Stock macOS Finder

| Everyday Scenario | Stock macOS Finder Friction | MacExplorer Advantage |
| :--- | :--- | :--- |
| **Opening vs. Renaming** | Pressing `Enter` triggers rename instead of opening | **`Enter` opens** folders & files; **`F2` renames inline** (automatically preserving `.ext`) |
| **Path Navigation** | Path bar is read-only at the bottom; pasting paths requires a modal | **Dual Breadcrumb + Raw Path Address Bar** (`Alt+D` / `⌘L` to type or paste paths; click `›` to peek subfolders) |
| **Keyboard Muscle Memory** | Requires `⌘`-only shortcuts and lacks straightforward Cut (`Ctrl+X`) | **Both `Ctrl` and `⌘` work interchangeably**, including `Ctrl/⌘ + X` Cut and same-folder `Ctrl/⌘ + V` (`- Copy`) |
| **Toolbar Preference** | Commands scattered across system menu bar | Instant switch between **Win11 Command Bar** and **Win10 Classic Ribbon** with stationary window controls |
| **Overwrites & Undo** | Overwriting a file cannot be undone to recover the previous version | **Reversible replacements**: Copy/Move replace and ZIP compress/extract support multi-step `⌘Z` / `⌘Y` Undo & Redo |
| **Opening a Terminal** | Buried in secondary Services menu; tied to a single terminal | 1-click **Open in Terminal** at the current folder; defaults to macOS `Terminal.app` and auto-detects **iTerm2, Tabby, Warp, Ghostty, WezTerm, Alacritty, kitty** |
| **IDE "Reveal" Integration** | Always opens stock Finder | Optional system default viewer mode routes **VS Code "Reveal in Finder"** directly to MacExplorer and highlights the file (with instant fallback when restored) |
| **Native Inter-App Drag & Marquee** | Web-based tools often fail to drag files to native apps | Native **AppKit inter-app file drag-and-drop** (drag files out to OSS Browser, Slack, Chrome, Desktop, Finder, or drop files in) + crisp rubber-band marquee & permanent right/bottom blank gutters |
| **Sorting & Auto-Updates** | Rigid folder sorting & manual update hunting | Switch anytime between **Folders on top (Separate)** and **Mixed sorting**; menu bar **`Check for Updates…`** auto-downloads & installs matching GitHub Releases with proxy/fallback guidance |
| **Visual Skins & Languages** | Single fixed appearance | **9 configurable visual skins** + **follows OS language by default** (8 built-in languages) |

---

## 🎨 9 Configurable Visual Skins (Animated GIF)

Keep the exact same Windows 10 / 11 workflow while tailoring the look to your desktop or IDE:

<div align="center">
  <img src="./docs/assets/skins-demo.gif" alt="MacExplorer 9 Visual Skins Showcase" width="100%" />
</div>

| Skin Family | Built-in Variants | Style & Best Fit |
| :--- | :--- | :--- |
| **macOS Liquid Glass** | `Daylight` / `Midnight` | **Default**: Translucent Apple Liquid Glass refraction and specular highlights made for macOS |
| **Windows 11 Fluent Mica** | `Light` / `Dark` | Authentic Win11 24H2 Mica layering, rounded tabs, and crisp modern contrast |
| **Windows 10 Classic Aero** | `Classic Light` | High-density square borders, `#CCE8FF` selection boxes, and full **Classic Ribbon** |
| **JetBrains Islands** | `Dark` / `Light` | Floating island panels and crisp monospace metadata matching IntelliJ / PyCharm / RustRover |
| **VS Code Modern** | `Dark` / `Light` | Clean Dark/Light Modern palette and signature status bar matching VS Code |

---

## ✨ Feature Highlights & Multi-View Gallery

```mermaid
flowchart TD
    Nav["Navigate Fast: Multi-Tabs · Drag-Reorderable Quick Access · Breadcrumb Path Bar · Recursive Search"] --> Browse["Inspect Effortlessly: 8 View Modes · Compact Photo Gallery · Live Code / Image / Archive Preview"]
    Browse --> Act["Manage Safely: Cut / Copy / Paste · Clear Conflict Choices · ZIP Archive Tools · Reversible Undo & Redo"]
    Act --> Connect["Stay in Flow: 1-Click Terminal / iTerm2 / Tabby at Folder · VS Code File Reveal Integration"]
```

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-this-pc.png" alt="This PC and Drive Capacity Bar" width="100%" />
      <p align="center"><b>This PC</b>: System folders, Windows-style drive capacity bars, expandable folder tree, and drag-to-reorder Quick Access</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-win10-ribbon.png" alt="Windows 10 Classic Ribbon Mode" width="100%" />
      <p align="center"><b>Windows 10 Classic Ribbon</b>: Full <code>File | Home | Share | View</code> command groups keep every action one click away</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-jetbrains-properties.png" alt="JetBrains Dark Skin and Properties Dialog" width="100%" />
      <p align="center"><b>Properties & File Hashes (Alt+Enter)</b>: Recursive folder counts, read/write permissions, and 1-click <code>MD5 / SHA-1 / SHA-256</code> verification</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-gallery-compact.png" alt="Photo Gallery Compact Zoom" width="100%" />
      <p align="center"><b>Photo Gallery</b>: Unified photo stream with smooth thumbnail zoom scaling down to compact <code>64px</code> grids</p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="./docs/assets/view-settings-lang-terminal.png" alt="Language and Terminal Settings" width="82%" />
  <p><b>Unified Settings (⚙)</b>: <b>Follows system language by default</b> (with 8 common languages: <code>English</code>, <code>简体中文</code>, <code>繁體中文</code>, <code>日本語</code>, <code>한국어</code>, <code>Deutsch</code>, <code>Français</code>, <code>Español</code>) and lets you choose which <b>Terminal app</b> opens (macOS <code>Terminal.app</code> by default, or installed <code>iTerm2</code>, <code>Tabby</code>, <code>Warp</code>, <code>Ghostty</code>, <code>WezTerm</code>, <code>Alacritty</code>, <code>kitty</code>, or custom app)</p>
</div>

---

## ⌨️ Keyboard Shortcuts (`Ctrl` & `⌘ Command` Both Supported)

| Shortcut | Action |
| :--- | :--- |
| `Enter` / `F2` | **Open** selected item / **Inline rename** (auto-selects filename stem, preserves `.ext`) |
| `Alt + D` / `Ctrl/⌘ + L` / `F4` | Focus Address Bar to type or paste paths (`/Users/...`, `~`, or `C:\...`) |
| `Backspace` / `Alt + Up` | Go up one parent directory |
| `Alt + Left` / `Alt + Right` | Navigate Back / Forward in tab history |
| `Ctrl/⌘ + T` / `Ctrl/⌘ + W` | New tab / Close active tab (**Middle-click** a folder to open in a background tab) |
| `Ctrl/⌘ + C` / `X` / `V` | Copy / Cut / Paste (pasting in the same folder creates `- Copy`) |
| `Ctrl/⌘ + Shift + N` | Create New Folder and start renaming immediately |
| `Ctrl/⌘ + Shift + C` | Copy full path(s) of selected items |
| `Ctrl/⌘ + Z` / `Ctrl/⌘ + Y` | **Undo / Redo** (Create, Copy, Move, Rename, Replace restore, Trash & ZIP operations) |
| `Delete` / `Shift + Delete` | Move to Recycle Bin (macOS Trash with 1-click Restore) / Delete permanently |
| `Alt + Enter` | Open **Properties** dialog (item counts, permissions & file hashes) |
| `Alt + P` / `Alt + Shift + P` | Toggle **Live Preview Pane** / **Details Pane** |
| `F5` / `Esc` | Refresh directory / Close active dialog or menu |

---

## 📦 Download & Installation

### 1. Prebuilt Releases
- Download `MacExplorer_<version>_macos_universal.dmg` (supports both Apple Silicon and Intel Macs) from [**Releases**](https://github.com/xmicroshell/MacExplorer/releases).
- Maintainers can also trigger a fresh release anytime via **Actions → Release MacExplorer → Run workflow**.

> [!TIP]
> **First Launch on macOS**: Open-source builds are not notarized with a paid Apple Developer certificate. If macOS Gatekeeper blocks first launch after dragging `MacExplorer.app` into `/Applications`, run once in Terminal:
> ```bash
> xattr -cr /Applications/MacExplorer.app
> ```

### 2. Build from Source

Requires **Rust (`rustup`)** and **Node.js (>= 20)**:

```bash
npm install
./scripts/build-macos.sh

cp -R src-tauri/target/release/bundle/macos/MacExplorer.app /Applications/
open /Applications/MacExplorer.app
```

---

## 📄 License

Released under the [MIT License](./LICENSE).
