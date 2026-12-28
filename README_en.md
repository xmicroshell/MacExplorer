<div align="center">

<img src="./docs/assets/logo.png" alt="MacExplorer Logo" width="104" height="104" />

# MacExplorer

**A desktop file browser for macOS modeled on the Windows 10 / 11 File Explorer layout, with configurable visual themes**

[![CI](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml)
[![Release](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml)
[![Platform](https://img.shields.io/badge/Platform-macOS%20Universal%20%7C%20Linux-007aff?logo=apple)](https://github.com/xmicroshell/MacExplorer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

**[简体中文 (README.md)](./README.md)** · **English**

</div>

---

## Interface Preview

### Main Window (`macOS Liquid Glass` Theme + `Win11 Command Bar` + Multi-Tabs & Preview Pane)

<div align="center">
  <img src="./docs/assets/main-liquid-glass-en.png" alt="MacExplorer Main Window" width="100%" />
</div>

### Workflow Walkthrough (GIF)

> Covers: This PC & drive capacity bar → Multi-tab details & text preview → Win10 Ribbon toggle → Context menu → Language & terminal settings → Properties & checksums → Gallery thumbnail zoom

<div align="center">
  <img src="./docs/assets/workflow-demo.gif" alt="MacExplorer Workflow Demo" width="100%" />
</div>

### 9 Visual Themes (GIF)

<div align="center">
  <img src="./docs/assets/skins-demo.gif" alt="MacExplorer Visual Themes Demo" width="100%" />
</div>

### Additional Views & Settings

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-this-pc.png" alt="This PC and Drive Capacity Bar" width="100%" />
      <p align="center"><b>This PC</b>: Common user folders, drive usage bars, expandable folder tree, and drag-reorderable Quick Access</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-win10-ribbon.png" alt="Windows 10 Classic Ribbon Mode" width="100%" />
      <p align="center"><b>Windows 10 Ribbon Mode</b>: Grouped <code>File | Home | Share | View</code> toolbar, switchable with the compact Win11 Command Bar</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-jetbrains-properties.png" alt="JetBrains Dark Theme and Properties Dialog" width="100%" />
      <p align="center"><b>Properties & Hashes (Alt+Enter)</b>: Folder item counts, read/write permissions, and <code>MD5 / SHA-1 / SHA-256</code> calculation</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-gallery-compact.png" alt="Gallery Compact Zoom" width="100%" />
      <p align="center"><b>Gallery</b>: Chronological image and screenshot view with thumbnail sizing down to <code>64px</code></p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="./docs/assets/view-settings-lang-terminal.png" alt="Language and Terminal Settings" width="82%" />
  <p><b>Settings</b>: Follows the OS language by default (8 UI languages available), configures which terminal app opens (macOS <code>Terminal.app</code> by default, or installed <code>iTerm2</code>, <code>Tabby</code>, <code>Warp</code>, <code>Ghostty</code>, <code>WezTerm</code>, <code>Alacritty</code>, <code>kitty</code>, etc.), and controls separate vs. mixed folder/file sorting</p>
</div>

---

## Design Notes: Separating Layout Habits from Visual Styling

For users working across Windows and macOS, stock Finder differs from Windows File Explorer in several everyday interactions—for example, pressing `Enter` renames an item rather than opening it, the path bar is not directly editable at the top of the window, and duplicating files in the same folder uses different shortcuts.

MacExplorer separates **interaction structure** from **visual theme**:

```mermaid
flowchart LR
    subgraph Layout["1. Windows 10 / 11 Interaction Layout"]
        A1["Multi-Tabs + Breadcrumb / Raw Path Address Bar"]
        A2["Enter Opens · F2 Renames · Space Quick Look"]
        A3["Win11 Command Bar / Win10 Ribbon"]
    end

    Layout --> Core["Familiar Explorer Layout · Configurable Visual Themes"]

    subgraph Theme["2. Visual Themes & macOS Integration"]
        B1["9 Themes: Liquid Glass / Win11 / Win10 / JetBrains / VS Code"]
        B2["OS Links: Native AppKit Drag-and-Drop · VS Code Reveal · Terminal Picker"]
        B3["Safety Checks: Multi-Step Undo/Redo for Replacements · External Edit Prompts"]
    end

    Core --> Theme
```

1. **Windows 10 / 11 Structural Layout**: The navigation pane, dual-mode address bar, command bar / ribbon, details table, and context menus follow Windows File Explorer conventions, accepting both `Ctrl` and `⌘ Command` shortcuts.
2. **Configurable Visual Themes**: Defaults to `macOS Liquid Glass` so it fits into a macOS desktop, with options for `Windows 11`, `Windows 10`, `JetBrains`, and `VS Code` light/dark themes.
3. **Reversible File Operations**: File replacements, batch moves, ZIP compression/extraction, and Trash deletions are tracked in an Undo/Redo stack (`⌘Z` / `⌘Y`). If a target file is modified externally in the meantime, MacExplorer asks for confirmation before overwriting or moving it.

---

## Key Differences from macOS Finder

| Scenario | Stock macOS Finder | MacExplorer |
| :--- | :--- | :--- |
| **Opening vs. Renaming** | `Enter` starts rename | `Enter` opens folders and files; `F2` renames inline (preserving `.ext`) |
| **Spacebar Quick Look** | `Space` opens Quick Look | `Space` opens macOS's native in-process `Quick Look` panel (without launching `Preview.app` in the Dock; `↑ / ↓` switches files) |
| **Path Input** | Read-only bottom path bar; modal needed to type a path | Top address bar supports clickable breadcrumbs, `›` subfolder menus, and `Alt+D` / `⌘L` raw path input |
| **Cut & In-Place Duplicate** | Different workflow for Cut and duplicate | Supports both `Ctrl` and `⌘`, including `Ctrl/⌘ + X` Cut and same-folder `Ctrl/⌘ + V` (`- Copy`) |
| **Inter-App Drag & Marquee** | Native file drag with external apps | Uses native AppKit dragging sessions to drag files to external apps (OSS Browser, browsers, chat apps, Desktop) and accept external drops, with visible marquee selection and left/right/bottom blank gutters |
| **Sorting & Toolbars** | Fixed folder grouping behavior | Toggle between **Folders on top (Separate)** and **Mixed sorting**; switch between Win11 Command Bar and Win10 Ribbon |
| **Overwrites & Undo** | Overwritten files are not restored via Undo | Retains session backups for Copy/Move replacements and ZIP extractions so previous versions can be restored via Undo |
| **Terminal & IDE Reveal** | Terminal opened via secondary Services menu | 1-click Terminal launch with selectable terminal app; optional `NSFileViewer` mode handles VS Code "Reveal in Finder" requests |
| **Update Checks** | Manual download for standalone releases | Menu bar `Check for Updates…` under `MacExplorer` and `Help` downloads matching GitHub Releases, with proxy support and fallback links on unstable networks |

---

## Built-in Visual Themes

| Theme Family | Variants | Notes |
| :--- | :--- | :--- |
| **macOS Liquid Glass** | `Daylight` / `Midnight` | Default translucent glass surface tuned for macOS desktops |
| **Windows 11 Fluent Mica** | `Light` / `Dark` | Win11 Mica surface hierarchy and rounded tab chrome |
| **Windows 10 Classic Aero** | `Classic Light` | Square borders, light-blue selection accents, and Classic Ribbon |
| **JetBrains Islands** | `Dark` / `Light` | Island panel layout and monospace metadata matching JetBrains IDEs |
| **VS Code Modern** | `Dark` / `Light` | Matches VS Code Dark/Light Modern editor and status bar palettes |

---

## Keyboard Shortcuts (`Ctrl` & `⌘ Command` Supported)

```mermaid
flowchart TD
    Nav["Navigate: Multi-Tabs · Reorderable Quick Access · Breadcrumb Path Bar · Recursive Search"] --> Browse["Inspect: 8 View Modes · Space Native Quick Look · Right Preview / Details Panes"]
    Browse --> Act["File Ops: Cut / Copy / Paste · Inter-App Drag · Conflict Prompts · ZIP Tools · Undo & Redo"]
    Act --> Sys["System: Open in Terminal / iTerm2 / Tabby · Optional VS Code Reveal · Menu Bar Update Check"]
```

| Shortcut | Action |
| :--- | :--- |
| `Space` | **Quick Look** (opens native macOS Quick Look floating panel; `↑ / ↓` steps through items) |
| `Enter` / `F2` | Open selected item / Inline rename (selects filename stem, preserves `.ext`) |
| `Alt + D` / `Ctrl/⌘ + L` / `F4` | Focus Address Bar to type or paste paths (`/Users/...`, `~`, or `C:\...`) |
| `Backspace` / `Alt + Up` | Go up one parent directory |
| `Alt + Left` / `Alt + Right` | Back / Forward in current tab history |
| `Ctrl/⌘ + T` / `Ctrl/⌘ + W` | New tab / Close active tab (optional confirmation when closing the last open tab) |
| `Ctrl/⌘ + C` / `X` / `V` | Copy / Cut / Paste |
| `Ctrl/⌘ + Shift + N` | Create New Folder and begin inline rename |
| `Ctrl/⌘ + Shift + C` | Copy full path(s) of selected items |
| `Ctrl/⌘ + Z` / `Ctrl/⌘ + Y` | Undo / Redo (Create, Copy, Move, Rename, Replace restore, Trash & ZIP operations) |
| `Delete` / `Shift + Delete` | Move to Recycle Bin (macOS Trash) / Delete permanently |
| `Alt + Enter` | Open Properties dialog (counts, permissions & checksums) |
| `Alt + P` / `Alt + Shift + P` | Toggle Preview Pane / Details Pane |
| `F5` / `Esc` | Refresh directory / Close active dialog or menu |

---

## Download & Installation

### 1. Prebuilt Releases
- Download `MacExplorer_<version>_macos_universal.dmg` (Apple Silicon & Intel Universal) from [**Releases**](https://github.com/xmicroshell/MacExplorer/releases).
- Existing installations can check for updates via **`MacExplorer → Check for Updates…`** (or **`Help → Check for Updates…`**) in the top menu bar.
- Maintainers can publish a new release via **Actions → Release MacExplorer → Run workflow**.

> [!TIP]
> **First Launch on macOS**: Open-source builds are not notarized with a paid Apple Developer certificate. If Gatekeeper blocks first launch after moving `MacExplorer.app` to `/Applications`, run once in Terminal:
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

## License

Released under the [MIT License](./LICENSE).
