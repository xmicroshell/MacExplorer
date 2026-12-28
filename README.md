<div align="center">

<img src="./docs/assets/logo.png" alt="MacExplorer Logo" width="104" height="104" />

# MacExplorer

**基于 Windows 10 / 11 资源管理器交互结构的 macOS 文件浏览器，支持多套可配置视觉主题**

[![CI](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml)
[![Release](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml)
[![Platform](https://img.shields.io/badge/Platform-macOS%20Universal%20%7C%20Linux-007aff?logo=apple)](https://github.com/xmicroshell/MacExplorer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

**简体中文** · **[English (README_en.md)](./README_en.md)**

</div>

---

## 界面预览

### 主界面（`macOS Liquid Glass` 主题 + `Win11 命令栏` + 多标签与右侧预览窗格）

<div align="center">
  <img src="./docs/assets/main-liquid-glass-zh.png" alt="MacExplorer 主界面视图" width="100%" />
</div>

### 日常操作演示 (GIF)

> 依次包含：此电脑与磁盘容量条 → 多标签浏览与右侧文本预览 → Win10 功能区切换 → 右键菜单 → 语言与默认终端设置 → 文件属性与哈希校验 → 图库缩略图缩放

<div align="center">
  <img src="./docs/assets/workflow-demo.gif" alt="MacExplorer 操作流程演示" width="100%" />
</div>

### 9 套可切换主题演示 (GIF)

<div align="center">
  <img src="./docs/assets/skins-demo.gif" alt="MacExplorer 主题切换演示" width="100%" />
</div>

### 更多视图与设置截图

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-this-pc.png" alt="此电脑与磁盘容量条" width="100%" />
      <p align="center"><b>此电脑 (This PC)</b>：系统常用目录、磁盘容量进度条、左侧目录树，以及支持拖动调整顺序的“快速访问”</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-win10-ribbon.png" alt="Windows 10 Ribbon 功能区" width="100%" />
      <p align="center"><b>Windows 10 功能区模式</b>：提供 <code>文件 | 主页 | 共享 | 查看</code> 分组工具栏，可与 Win11 紧凑命令栏随时切换</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-jetbrains-properties.png" alt="JetBrains 暗色主题与文件属性校验" width="100%" />
      <p align="center"><b>属性与校验 (Alt+Enter)</b>：查看目录统计、修改读写属性，并计算文件 <code>MD5 / SHA-1 / SHA-256</code></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-gallery-compact.png" alt="图库缩略图缩放" width="100%" />
      <p align="center"><b>图库 (Gallery)</b>：按时间展示图片与屏幕截图，缩略图尺寸支持下探至 <code>64px</code></p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="./docs/assets/view-settings-lang-terminal.png" alt="多语言与默认终端配置" width="82%" />
  <p><b>设置面板</b>：默认跟随系统语言（支持 8 种常见界面语言），可配置“终端”按钮调用的终端应用（默认 macOS <code>Terminal</code>，自动识别已安装的 <code>iTerm2</code>、<code>Tabby</code>、<code>Warp</code>、<code>Ghostty</code>、<code>WezTerm</code>、<code>Alacritty</code>、<code>kitty</code> 等），以及文件夹/文件分开或混合排序</p>
</div>

---

## 设计观：交互布局与视觉样式分离

跨 Windows 与 macOS 办公时，原生 Finder 在部分高频交互上与 Windows 资源管理器习惯不同，例如按 `Enter` 会触发重命名、顶部缺少可直接粘贴路径的地址栏、同目录难以直接复制粘贴生成副本等。

MacExplorer 的做法是将**操作布局**与**视觉样式**分开处理：

```mermaid
flowchart LR
    subgraph Layout["1. Windows 10 / 11 交互结构"]
        A1["多标签页 + 面包屑/路径双模地址栏"]
        A2["Enter 打开 · F2 重命名 · Space 快速查看"]
        A3["Win11 命令栏 / Win10 Ribbon 功能区"]
    end

    Layout --> Core["保持一致的文件操作方式 · 提供可切换的外观主题"]

    subgraph Theme["2. 视觉主题与系统集成"]
        B1["9 套主题: Liquid Glass / Win11 / Win10 / JetBrains / VS Code"]
        B2["系统联动: 跨应用文件拖拽 · VS Code 定位文件 · 自定义默认终端"]
        B3["操作保护: 覆盖与解压支持多步撤销重做 · 外部修改检测提示"]
    end

    Core --> Theme
```

1. **界面构成遵循 Windows 10 / 11**：导航窗格、双模地址栏、命令栏/功能区、详细列表与右键菜单均按 Windows 资源管理器组织，`Ctrl` 与 `⌘ Command` 快捷键均可使用。
2. **外观支持按个人偏好配置**：默认采用贴近 macOS 桌面风格的 `Liquid Glass`，也可切换为 `Windows 11`、`Windows 10`、`JetBrains` 或 `VS Code` 深浅色主题。
3. **注重文件操作的可恢复性**：复制/移动同名替换、ZIP 压缩与解压、删除至废纸篓均支持撤销 (`⌘Z`) 与重做 (`⌘Y`)；若文件在此期间被外部程序修改或替换，执行反向操作前会先提示确认。

---

## 与 macOS Finder 的主要差异

| 使用场景 | macOS Finder 默认行为 | MacExplorer 处理方式 |
| :--- | :--- | :--- |
| **键盘打开与重命名** | 按 `Enter` 进入重命名 | `Enter` 打开目录或文件，`F2` 行内重命名（默认保留扩展名） |
| **空格快速查看** | 按 `Space` 唤起系统 Quick Look | 同样支持按 `Space` 唤起 macOS 原生 `Quick Look` 悬浮窗（不在 Dock 启动“预览”应用，支持方向键连续切换） |
| **路径输入与跳转** | 路径栏只读，手动跳转需打开弹窗 | 顶部地址栏支持面包屑点击、`›` 子目录展开，以及 `Alt+D` / `⌘L` 直接编辑或粘贴路径 |
| **剪切与同目录副本** | 缺少直观的 `Ctrl+X` 剪切体验 | `Ctrl` 与 `⌘` 通用，支持 `Ctrl/⌘ + X` 剪切与同目录 `Ctrl/⌘ + V` 生成 `- Copy` 副本 |
| **跨应用拖拽与框选** | 原生支持与第三方应用互拖文件 | 接入 AppKit 原生拖拽会话，可直接将文件拖入 OSS Browser、浏览器、通讯工具或桌面，亦支持外部拖入；保留框选提示框与列表左右/底部空白右键区 |
| **排序方式与工具栏** | 文件夹与文件混排规则固定 | 支持切换 **文件夹置顶分开排序** 或 **文件夹与文件共同混合排序**；工具栏支持 Win11 命令栏与 Win10 功能区 |
| **覆盖替换与撤销** | 覆盖同名文件后难以通过撤销恢复旧文件 | 复制/移动替换及 ZIP 解压覆盖均保留操作历史备份，支持通过撤销与重做还原旧版本 |
| **打开终端与编辑器联动** | 需通过二级服务菜单打开终端 | 工具栏与右键可直接打开默认或第三方终端；可选接管 VS Code 等应用的“在 Finder 中显示”定位请求 |
| **检查更新** | 需手动前往网页查看新版本 | 顶部菜单栏 `MacExplorer` 与 `Help` 内置 `检查更新…`，自动匹配架构下载安装；网络受限时提供代理提示与直链指引 |

---

## 内置视觉主题

| 主题系列 | 可选配色 | 视觉特点 |
| :--- | :--- | :--- |
| **macOS Liquid Glass** | `Daylight` / `Midnight` | 默认主题，半透毛玻璃质感与细边框高光，适合融入 macOS 桌面 |
| **Windows 11 Fluent Mica** | `Light` / `Dark` | 还原 Win11 云母层次、圆角标签与现代图标配色 |
| **Windows 10 Classic Aero** | `Classic Light` | 直角边框、浅蓝选区高亮，配合经典 Ribbon 功能区 |
| **JetBrains Islands** | `Dark` / `Light` | 分离式面板与等宽辅助信息排版，贴近 JetBrains 系列 IDE |
| **VS Code Modern** | `Dark` / `Light` | 对齐 VS Code 深浅色工作区与底部状态栏配色 |

---

## 常用快捷键（`Ctrl` 与 `⌘ Command` 通用）

```mermaid
flowchart TD
    Nav["导航与查找: 多标签页 · 可排序快速访问 · 面包屑地址栏 · 递归搜索"] --> Browse["浏览与预览: 8 种文件视图 · Space 原生快速查看 · 右侧预览/详情窗格"]
    Browse --> Act["文件操作: 剪切复制粘贴 · 跨应用拖拽 · 同名冲突处理 · ZIP 压缩解压 · 撤销重做"]
    Act --> Sys["系统协作: 一键打开 Terminal / iTerm2 / Tabby · 可选接管外部应用文件定位 · 菜单检查更新"]
```

| 快捷键 | 功能说明 |
| :--- | :--- |
| `Space` | **快速查看**（唤起系统原生 Quick Look 预览悬浮窗，支持 `↑ / ↓` 切换文件） |
| `Enter` / `F2` | 打开选中项目 / 行内重命名（仅选中主文件名，保留 `.ext`） |
| `Alt + D` / `Ctrl/⌘ + L` / `F4` | 聚焦地址栏输入或粘贴路径（兼容 `/Users/...`、`~` 与 `C:\...`） |
| `Backspace` / `Alt + Up` | 返回上一级目录 |
| `Alt + Left` / `Alt + Right` | 在当前标签页历史中后退 / 前进 |
| `Ctrl/⌘ + T` / `Ctrl/⌘ + W` | 新建标签页 / 关闭当前标签页（关闭最后一个标签页时可选弹窗提醒） |
| `Ctrl/⌘ + C` / `X` / `V` | 复制 / 剪切 / 粘贴 |
| `Ctrl/⌘ + Shift + N` | 新建文件夹并进入重命名 |
| `Ctrl/⌘ + Shift + C` | 复制选中项目的完整路径 |
| `Ctrl/⌘ + Z` / `Ctrl/⌘ + Y` | 撤销 / 重做（覆盖新建、复制、移动、重命名、替换恢复、废纸篓删除与 ZIP 操作） |
| `Delete` / `Shift + Delete` | 移入回收站（macOS 废纸篓，可还原）/ 永久删除 |
| `Alt + Enter` | 打开属性窗口（目录统计、读写权限与哈希计算） |
| `Alt + P` / `Alt + Shift + P` | 开关右侧预览窗格 / 详细信息窗格 |
| `F5` / `Esc` | 刷新当前目录 / 关闭当前弹窗或菜单 |

---

## 下载与安装

### 1. 下载安装包
- 前往 [**Releases**](https://github.com/xmicroshell/MacExplorer/releases) 下载 `MacExplorer_<版本号>_macos_universal.dmg`（支持 Apple Silicon 与 Intel Mac）。
- 已安装版本也可通过顶部菜单栏 **`MacExplorer → 检查更新…`**（或 **`Help → 检查更新…`**）在线检查并更新。
- 仓库维护者可在 **Actions → Release MacExplorer → Run workflow** 中输入版本号手动触发构建发版。

> [!TIP]
> **macOS 首次运行说明**：开源构建产物未使用付费 Apple Developer 证书公证。首次拖入 `/Applications` 后若系统提示无法验证开发者，可在终端执行一次：
> ```bash
> xattr -cr /Applications/MacExplorer.app
> ```

### 2. 本地源码编译

需安装 **Rust (`rustup`)** 与 **Node.js (>= 20)**：

```bash
npm install
./scripts/build-macos.sh

cp -R src-tauri/target/release/bundle/macos/MacExplorer.app /Applications/
open /Applications/MacExplorer.app
```

---

## 开源协议

基于 [MIT License](./LICENSE) 开源。
