<div align="center">

<img src="./docs/assets/logo.png" alt="MacExplorer Logo" width="112" height="112" />

# MacExplorer

**在 macOS（及 Linux）上严格复刻 Windows 10 / 11 资源管理器交互直觉的原生桌面文件浏览器**  
*Windows 10/11 File Explorer UX Anatomy × 9 Configurable Visual Skins × Transactional Rust Core*

[![CI](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml)
[![Release](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml)
[![Rust](https://img.shields.io/badge/Core-Rust%202021-dea584?logo=rust)](./crates/macexplorer-core)
[![Tauri v2](https://img.shields.io/badge/Desktop-Tauri%20v2-24c8db?logo=tauri)](./src-tauri)
[![Platform](https://img.shields.io/badge/Platform-macOS%20Universal%20%7C%20Linux-007aff?logo=apple)](https://github.com/xmicroshell/MacExplorer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

**简体中文** · **[English (README_en.md)](./README_en.md)**

</div>

---

## ✨ 为什么做 MacExplorer？

如果你习惯了 **Windows 10 / Windows 11 资源管理器 (File Explorer)** 高效直接的路径地址栏、`Enter` 打开 / `F2` 重命名、工具栏剪切复制粘贴、分栏树状目录与磁盘容量条，切换到 macOS 原生 Finder 往往会遇到诸多水土不服。

**MacExplorer** 基于 **Rust + Tauri v2 + React 18 / TypeScript** 原生构建：
- **交互与布局 1:1 遵循 Windows 10 / 11**：多标签页、面包屑 + 原始路径双模地址栏、Win11 命令栏 / Win10 经典 Ribbon 一键切换、可拖拽排序的“快速访问”以及右侧实时预览窗格。
- **美术风格自由配置（9 套主题）**：默认采用契合 macOS 系统的 **Liquid Glass（液态玻璃）**，也可一键切换 **原版 Windows 11 Fluent Mica**、**经典 Windows 10 Aero**、**JetBrains Islands (New UI)** 或 **VS Code Modern**。
- **事务级零数据丢失文件引擎**：底层文件替换、批量复制移动、ZIP 解压与多轮 `Ctrl/⌘+Z` / `Ctrl/⌘+Y` 撤销重做全部具备**临时暂存原子提交**与 **`(dev, inode)` 文件身份防误删校验**。
- **深度系统集成与多语言**：支持接管 VS Code 等第三方应用的“在 Finder 中显示”并自动定位高亮目标文件；支持配置“终端”按钮打开 **macOS 原生 Terminal（默认）** 或本机已安装的 **iTerm2 / Tabby / Warp / Ghostty / WezTerm / Alacritty / kitty**；默认跟随系统语言，内置 **8 种常见界面语言**。

---

## 🖥️ 主界面与动态交互演示

### 主界面总览（默认 `macOS Liquid Glass` 皮肤 + `Win11 命令栏` + 多标签与右侧实时代码预览）

<div align="center">
  <img src="./docs/assets/main-liquid-glass-zh.png" alt="MacExplorer 主界面视图" width="100%" />
</div>

### 核心工作流动态演示 (Animated GIF)

> 涵盖：**此电脑与磁盘容量条** → **多标签与右侧实时预览** → **经典 Win10 Ribbon 功能区** → **右键快捷菜单** → **8 国语言与默认终端 (Terminal / iTerm2 / Tabby) 设置** → **属性与 Rust SHA-256 校验** → **图库紧凑缩略图无级缩放**

<div align="center">
  <img src="./docs/assets/workflow-demo.gif" alt="MacExplorer 核心工作流动态演示" width="100%" />
</div>

---

## 🎨 9 套可配置美术皮肤动态切换 (Animated GIF)

同一套严谨的 Windows 10 / 11 界面骨架，支持 9 套质感截然不同的主题皮肤实时无缝切换：

<div align="center">
  <img src="./docs/assets/skins-demo.gif" alt="MacExplorer 9 套可配置美术皮肤动态演示" width="100%" />
</div>

| 皮肤系列 | 内置变体 | 推荐工具栏 | 视觉特征 |
| :--- | :--- | :--- | :--- |
| **macOS Liquid Glass** | `Daylight` / `Midnight` | Win11 命令栏 | Apple 液态玻璃半透折射与高光边框，最贴合 macOS 桌面质感（默认） |
| **Windows 11 Fluent Mica** | `Light` / `Dark` | Win11 命令栏 | 原汁原味 Win11 24H2 云母层次、圆角卡片与冰蓝焦点指示条 |
| **Windows 10 Classic Aero** | `Classic Light` | Win10 Ribbon 功能区 | 经典直角边框、`#CCE8FF` 高对比浅蓝选区框与完整多分组大图标功能区 |
| **JetBrains Islands** | `Dark` / `Light` | Win11 命令栏 | IntelliJ / RustRover New UI 悬浮岛屿布局 + 等宽开发者排版 |
| **VS Code Modern** | `Dark` / `Light` | Win11 命令栏 | VS Code Modern 极客配色、`#0078D4` 焦点环与标志性底部状态栏 |

---

## 📸 多视图特性实拍画廊

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-this-pc.png" alt="此电脑与磁盘容量条" width="100%" />
      <p align="center"><b>此电脑 (This PC)</b>：系统常用文件夹 + Windows 风格磁盘可用容量条 + 左侧可展开目录树与可拖拽“快速访问”</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-win10-ribbon.png" alt="经典 Windows 10 Ribbon 功能区" width="100%" />
      <p align="center"><b>经典 Windows 10 Aero + Ribbon</b>：完整还原 <code>文件 | 主页 | 共享 | 查看</code> 分组大图标功能区，顶部标题与按钮零位移</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-jetbrains-properties.png" alt="JetBrains 暗色皮肤与 SHA-256 属性窗口" width="100%" />
      <p align="center"><b>JetBrains Islands 暗色 + 属性校验</b>：一键统计目录子文件数、POSIX 权限开关及 Rust 原生计算 <code>MD5 / SHA-1 / SHA-256</code></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-gallery-compact.png" alt="照片图库与紧凑缩略图缩放" width="100%" />
      <p align="center"><b>图库 (Gallery) 无级缩放</b>：支持低至 <code>64px</code> 的高密度紧凑缩略图网格滑块与右侧元数据检查器</p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="./docs/assets/view-settings-lang-terminal.png" alt="多语言与终端应用配置中心" width="82%" />
  <p><b>统一设置中心 (⚙)</b>：默认<b>跟随系统语言</b>（内置简中 / 繁中 / English / 日本語 / 한국어 / Deutsch / Français / Español 8 种语言），并支持切换<b>默认终端应用</b>（macOS 原生 <code>Terminal</code> 或已安装的 <code>iTerm2</code>、<code>Tabby</code>、<code>Warp</code>、<code>Ghostty</code>、<code>WezTerm</code>、<code>Alacritty</code>、<code>kitty</code> 及自定义终端）</p>
</div>

---

## 🏗️ 系统架构与核心流程图

### 1. 分层系统架构 (`React 18 UI` ↔ `Tauri v2 / AppleEvents` ↔ `Rust Core`)

```mermaid
flowchart TB
    subgraph UI["前端交互与多皮肤视图层 (React 18 + TypeScript)"]
        Chrome["多标签栏 + 双模面包屑/路径地址栏"]
        Toolbars["双工具栏切换 (Win11 命令栏 / Win10 Ribbon)"]
        Views["8 种文件视图 + 紧凑图库 (64px~280px) + 右侧实时预览"]
        SkinI18n["9 套 CSS 主题皮肤引擎 + 系统语言自适应 (8 国语言)"]
    end

    subgraph Bridge["原生桌面桥接与 macOS 系统集成层 (Tauri v2 + objc2)"]
        IPC["Tauri Commands 高速 IPC 通道"]
        AE["NSAppleEventManager ('misc'/'mvis') 与 RunEvent::Opened"]
        ViewerProxy["NSFileViewer 状态检测与零重启 Finder 自动转发代理"]
    end

    subgraph Core["macexplorer-core 纯 Rust 文件与安全引擎"]
        TxFS["同卷临时暂存 + 原子替换提交 (RENAME_EXCL / RENAME_NOREPLACE)"]
        Vault["持久化撤销保险库 + (dev, inode) 文件身份防篡改校验"]
        Inspect["流式 MD5/SHA-1/SHA-256 哈希 + ZIP 冲突感知压缩解压 + Hex/代码预览"]
        Term["已安装终端自动发现与目录直达 (Terminal / iTerm2 / Tabby / Warp / Ghostty...)"]
    end

    Chrome --> IPC
    Toolbars --> IPC
    Views --> IPC
    SkinI18n --> Chrome
    AE --> ViewerProxy
    ViewerProxy -->|"MacExplorer 为默认查看器"| Chrome
    ViewerProxy -->|"已恢复 Finder"| Finder["macOS 原厂 Finder (osascript 精准定位)"]
    IPC --> TxFS
    IPC --> Vault
    IPC --> Inspect
    IPC --> Term
```

### 2. 事务级零数据丢失替换与 `(dev, inode)` 身份校验撤销/重做流水线

传统文件管理器在“替换同名文件”时若先删旧文件再拷贝，遇到磁盘写满或跨卷中断会导致**旧目标永久损毁**；撤销历史若只认路径，则会误删用户在外部编辑器新建的同名文件。MacExplorer 在 Rust 核心层彻底解决了这两类安全隐患：

```mermaid
flowchart TD
    Start["用户执行 复制 / 移动 / ZIP 解压"] --> Plan["批内重名预检与目标冲突扫描"]
    Plan -->|"存在同名冲突"| Modal["冲突弹窗: 替换 / 跳过 / 保留两者 (- Copy)"]
    Plan -->|"无冲突"| Stage["在目标卷创建唯一隐藏暂存文件 (.macexplorer_stage_*)"]
    Modal -->|"选择 替换"| Stage
    Modal -->|"选择 保留两者"| Unique["分配不冲突副本路径并排他写入"]
    Stage --> WriteOK{"写入与权限同步成功?"}
    WriteOK -->|"中途失败 (如空间不足)"| Rollback["清理暂存文件 · 原目标文件 100% 完好无损"]
    WriteOK -->|"成功"| Backup["将旧目标移入持久化 Undo Backup Vault 保险库"]
    Backup --> Commit["原子重命名暂存文件至目标路径"]
    Unique --> Snap["采集目标快照 (dev, inode, size, mtime, symlink)"]
    Commit --> Snap

    Snap --> UndoReq["用户按下 Ctrl/⌘ + Z (撤销) 或 Ctrl/⌘ + Y (重做)"]
    UndoReq --> CheckID{"校验磁盘当前对象 (dev, inode) 与内容指纹"}
    CheckID -->|"外部已修改或被其他进程替换"| Confirm["弹出安全保护确认框 · 取消则保留历史记录"]
    CheckID -->|"身份一致且未篡改"| Restore["移走新副本并从 Undo Vault 原子还原旧版本"]
    Confirm -->|"用户确认继续"| Restore
```

### 3. macOS 第三方应用文件定位 (`NSFileViewer`) 与可配置终端启动流程

支持接管 VS Code、Cursor、浏览器等应用的 `"Reveal in Finder"`，并在恢复原厂 Finder 时**无需重启第三方应用即可瞬时生效**；同时支持自定义“终端”按钮打开的终端程序：

```mermaid
flowchart LR
    subgraph External["外部应用定位联动 (如 VS Code '在 Finder 中显示')"]
        VSCode["VS Code / 浏览器触发 Reveal"] --> Event["macOS 发送 'mvis' AppleEvent 或 file:// URL"]
        Event --> CheckViewer{"检查 defaults -g NSFileViewer"}
        CheckViewer -->|"com.macexplorer.explorer"| FocusTab["唤醒 MacExplorer · 打开父目录并高亮滚动到目标文件"]
        CheckViewer -->|"已恢复为 Finder (解决外部缓存)"| ProxyFinder["AppleScript 直连 com.apple.finder 精准定位并选中文件"]
    end

    subgraph TerminalFlow["可配置终端直达 ('终端' 按钮 / 右键菜单)"]
        ClickTerm["点击 '终端' 或 '在终端中打开'"] --> ReadPref{"读取设置中的默认终端"}
        ReadPref -->|"默认 (macOS Terminal)"| OpenAppleTerm["open -a Terminal.app <目标目录>"]
        ReadPref -->|"Tabby"| OpenTabby["Tabby.app/Contents/MacOS/Tabby open <目标目录>"]
        ReadPref -->|"iTerm2 / Warp / Ghostty"| OpenModern["open -a <终端.app> <目标目录>"]
        ReadPref -->|"WezTerm / Alacritty / kitty"| OpenCLI["传递 --cwd / --working-directory / --directory 直达目录"]
    end
```

### 4. GitHub Actions 零排队 Linux 交叉编译 macOS Universal 发布流水线

针对 GitHub Actions 托管 `macos-latest` 节点经常排队等待的问题，仓库内置了 **`ubuntu-24.04` 零排队交叉编译 + 原生签名打包流水线**：

```mermaid
flowchart LR
    Trigger["GitHub Actions 手动触发 Release"] --> Runner["ubuntu-24.04 Runner (0 秒排队)"]
    Runner --> Web["Vite + TypeScript 前端生产构建"]
    Web --> Arm64["Rust 交叉编译 aarch64-apple-darwin (Apple Silicon)"]
    Web --> X64["Rust 交叉编译 x86_64-apple-darwin (Intel)"]
    Arm64 --> Lipo["llvm-lipo 合并 Universal 双架构二进制"]
    X64 --> Lipo
    Lipo --> Sign["rcodesign 深度 Ad-hoc SHA-256 代码签名 (.app Bundle)"]
    Sign --> Pack["genisoimage + libdmg-hfsplus 生成 Apple UDIF .dmg 与 .app.zip"]
    Pack --> Pub["自动创建 Git Tag 并上传 GitHub Release + SHA256SUMS.txt"]
```

---

## ⌨️ 快捷键速查表（`Ctrl` 与 `⌘ Command` 双键通用）

同时兼容 Windows 肌肉记忆 (`Ctrl`) 与 Mac 键盘习惯 (`⌘`)：

| 快捷键 | 功能说明 |
| :--- | :--- |
| `Enter` | **打开**选中的文件夹或文件（告别 macOS Finder 按回车变重命名痛点） |
| `F2` | **行内重命名**（自动仅选中主文件名，安全保留 `.ext` 扩展名） |
| `Alt + D` / `Ctrl/⌘ + L` / `F4` | 聚焦地址栏输入或粘贴完整路径（兼容 `/Users/...`、`~` 与 `C:\...`） |
| `Backspace` / `Alt + Up` | 返回上一级父目录 |
| `Alt + Left` / `Alt + Right` | 在当前标签页浏览历史中后退 / 前进 |
| `Ctrl/⌘ + T` / `Ctrl/⌘ + W` | 新建标签页 / 关闭当前标签页（亦支持**鼠标中键**点击文件夹后台开新标签） |
| `Ctrl/⌘ + C` / `X` / `V` | 复制 / 剪切（带半透明置灰反馈）/ 粘贴（同目录粘贴自动生成 `- Copy` 副本） |
| `Ctrl/⌘ + Shift + N` | 新建文件夹并立即进入行内重命名状态 |
| `Ctrl/⌘ + Shift + C` | 复制选中项目的完整路径到剪贴板 |
| `Ctrl/⌘ + Z` / `Ctrl/⌘ + Y` | **撤销 / 重做**（覆盖新建、复制、移动、重命名、回收站删除、ZIP 压缩与解压） |
| `Delete` / `⌘ + Backspace` | 移入回收站（联动 macOS `~/.Trash`，支持一键还原原路径） |
| `Shift + Delete` | 永久删除选中项目 |
| `Alt + Enter` | 打开**属性对话框**（查看递归文件计数、读写权限与 `MD5 / SHA-1 / SHA-256`） |
| `Alt + P` / `Alt + Shift + P` | 开关右侧**实时预览窗格** / **详细信息窗格** |
| `F5` / `Esc` | 刷新当前目录与预览缓存 / 关闭最顶层弹窗或右键菜单 |

---

## 🚀 下载安装与 GitHub Actions 一键发版

### 方式一：通过 GitHub Actions 一键构建并发布 Release
1. 进入仓库 **Actions** 页面 → 选择左侧 **Release MacExplorer**。
2. 点击 **Run workflow**：
   - **`tag`**：输入发布版本号（如 `v0.2.0`）。
   - **`target_platforms`**：默认 `macos-only`（产出 Apple Silicon + Intel 通用 `MacExplorer_<ver>_universal.dmg` 与 `MacExplorer.app.zip`）；需要同时产出 Linux `.deb` / `.AppImage` 时选择 `macos-and-linux`。
   - **`macos_builder`**：默认 **`ubuntu-24.04-cross`**（Linux 节点 0 秒排队交叉编译）；也可切换 `macos-15-intel` 或 `macos-latest`。
3. 构建完成后即可在仓库 **Releases** 页面下载安装包与 `SHA256SUMS.txt`。

> [!TIP]
> **macOS 首次打开未公证构建包提示**：开源构建包默认使用 Ad-hoc 签名（未绑定付费 Apple Developer 公证证书）。首次将 `MacExplorer.app` 拖入 `/Applications` 后若提示无法验证开发者，在终端执行一次即可：
> ```bash
> xattr -cr /Applications/MacExplorer.app
> ```

### 方式二：本地从源码编译

环境依赖：**Rust (`rustup`)** + **Node.js (>= 20)**。

```bash
# 1. 安装前端依赖并运行 16 项 Rust 核心安全与文件系统单元测试
npm install
cargo test

# 2. 在 macOS 本机一键编译原生 MacExplorer.app 与 DMG
./scripts/build-macos.sh

# 3. (可选) 在 Ubuntu Linux 上交叉编译 macOS Universal (arm64 + x86_64) .dmg 与 .app.zip
./scripts/cross-build-macos-linux.sh

# 4. 安装至 macOS 应用程序目录并启动
cp -R src-tauri/target/release/bundle/macos/MacExplorer.app /Applications/
open /Applications/MacExplorer.app
```

开发热重载调试：
```bash
npm run tauri:dev
```

---

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
