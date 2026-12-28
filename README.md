<div align="center">

<img src="./docs/assets/logo.png" alt="MacExplorer Logo" width="112" height="112" />

# MacExplorer

**在 macOS 上找回 Windows 10 / 11 资源管理器的顺手直觉，同时保留原生级视觉美感**  
*Windows 10 / 11 Explorer Muscle Memory × Configurable Desktop Aesthetics*

[![CI](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/ci.yml)
[![Release](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml/badge.svg)](https://github.com/xmicroshell/MacExplorer/actions/workflows/release.yml)
[![Platform](https://img.shields.io/badge/Platform-macOS%20Universal%20%7C%20Linux-007aff?logo=apple)](https://github.com/xmicroshell/MacExplorer/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

**简体中文** · **[English (README_en.md)](./README_en.md)**

</div>

---

## 💡 设计观：骨架守直觉，皮囊随审美

许多从 Windows 转向 macOS（或双系统办公）的用户都会遇到同一个矛盾：**喜欢 macOS 细腻通透的桌面质感，却始终难以适应 Finder 别扭的文件操作逻辑**——按回车不是打开而是改名、没有随时可粘贴编辑的顶部路径栏、同目录无法直接 `Ctrl+C / Ctrl+V` 生成副本、缺少直观的磁盘容量条。

**MacExplorer 的核心设计观是将“交互骨架”与“视觉审美”彻底解耦：**

```mermaid
flowchart LR
    subgraph UX["1. 严谨的 Windows 交互骨架 (零学习成本)"]
        A1["多标签 + 面包屑/路径双模地址栏"]
        A2["Enter 打开 · F2 重命名 · Ctrl/⌘ 双键通用"]
        A3["Win11 现代命令栏 / Win10 经典功能区"]
    end

    UX --> Core["MacExplorer 设计观: 不改变肌肉记忆 · 不妥协系统美感"]

    subgraph Style["2. 可配置美学与 macOS 原生融合"]
        B1["9 套皮肤: Liquid Glass / Win11 / Win10 / JetBrains / VS Code"]
        B2["系统生态联动: VS Code 定位文件 · 一键唤起常用终端"]
        B3["零丢数据安全感: 替换可后悔 · 多轮撤销与重做"]
    end

    Core --> Style
```

1. **交互构成严格遵循 Windows 10 / 11**：每一个按钮分区、地址栏交互、右键菜单层级与键盘快捷键都忠实对齐 Windows 资源管理器，让多年养成的肌肉记忆在 Mac 上零阻力延续。
2. **视觉风格尊重个人与系统审美**：默认搭载贴合 macOS 的 **Liquid Glass（液态玻璃）** 主题，既能自然融入 Mac 桌面，也可随时切换为 **原版 Windows 11 / 10 风格**，或与开发环境浑然一体的 **JetBrains / VS Code** 皮肤。
3. **文件操作以“可后悔、不丢数据”为底线**：无论是同名文件覆盖替换、ZIP 解压到已有文件夹，还是跨目录批量移动，每一步都支持完整撤销与重做，并在文件被外部修改时主动提醒保护。

---

## 🖥️ 主界面与动态交互演示

### 主界面视图（默认 `macOS Liquid Glass` 皮肤 + `Win11 命令栏` + 多标签与右侧实时预览）

<div align="center">
  <img src="./docs/assets/main-liquid-glass-zh.png" alt="MacExplorer 主界面视图" width="100%" />
</div>

### 核心日常操作流演示 (Animated GIF)

> 依次展示：**此电脑与磁盘容量条** → **多标签列表与右侧实时预览** → **经典 Win10 功能区切换** → **右键快捷菜单** → **多语言与默认终端设置** → **文件属性与哈希校验** → **图库紧凑缩略图无级缩放**

<div align="center">
  <img src="./docs/assets/workflow-demo.gif" alt="MacExplorer 核心工作流动态演示" width="100%" />
</div>

---

## 🚀 核心优势：相比原生 Finder 解决了什么？

| 高频使用场景 | macOS 原生 Finder 痛点 | MacExplorer 体验优势 |
| :--- | :--- | :--- |
| **键盘打开与重命名** | 按 `Enter` 变成重命名，极易误改文件名 | **`Enter` 直接打开**文件夹/文件，**`F2` 行内重命名**（自动保留扩展名） |
| **路径跳转与复制** | 默认隐藏路径栏，无法在顶部直接粘贴路径跳转 | **面包屑 + 原始路径双模地址栏**（`Alt+D` / `⌘L` 直接输入或粘贴路径，点击 `›` 展开子目录） |
| **快捷键肌肉记忆** | 仅支持 `⌘` 组合键，缺少直观“剪切文件” | **`Ctrl` 与 `⌘` 双键通用**，支持标准 `Ctrl/⌘ + X` 剪切（图标半透置灰）与同目录粘贴生成副本 |
| **工具栏偏好** | 功能分散在顶部系统菜单栏 | **Win11 现代命令栏** 与 **Win10 经典 Ribbon 功能区** 一键切换，窗口元素位置固定不跳动 |
| **覆盖替换与撤销** | 覆盖同名文件后无法通过撤销找回旧版 | **全流程可后悔**：复制/移动替换、ZIP 压缩与解压均支持多轮撤销 (`⌘Z`) 与重做 (`⌘Y`)，旧文件安全还原 |
| **打开命令行终端** | 需进二级服务菜单，且难以切换第三方终端 | 工具栏与右键一键**在当前目录打开终端**；默认 macOS `Terminal`，可在设置中切换 **iTerm2 / Tabby / Warp / Ghostty / WezTerm / Alacritty / kitty** |
| **编辑器联动定位** | 仅能唤起原生 Finder | 可设为系统默认查看器，**VS Code 等点击“在 Finder 中显示”直接唤起 MacExplorer 并高亮目标文件**；恢复 Finder 即刻生效无需重启应用 |
| **跨应用原生拖拽与框选** | Web 壳工具常无法向外部 App 拖出文件 | 原生级 **跨应用文件拖拽交互**（可直接拖入 OSS Browser、微信、桌面、浏览器、访达或从外部拖入）+ 清晰蓝色框选边框与常驻空白右键区 |
| **排序与在线更新** | 文件夹与文件排序模式固定，手动找新版繁琐 | 支持 **文件夹置顶分开排序 / 共同混合排序** 一键切换；顶部菜单内置 **`检查更新…`**（自动匹配架构下载更新，国内网络异常时提供清晰代理与直链指引） |
| **界面外观与语言** | 固定单一系统外观 | **9 套可配置主题皮肤** + **默认跟随系统语言**（内置简中、繁中、英、日、韩、德、法、西 8 种语言） |

---

## 🎨 9 套可配置美术皮肤动态展示 (Animated GIF)

同一套顺手的 Windows 10 / 11 操作界面，支持 9 套风格迥异的主题皮肤实时切换：

<div align="center">
  <img src="./docs/assets/skins-demo.gif" alt="MacExplorer 9 套可配置美术皮肤动态演示" width="100%" />
</div>

| 皮肤系列 | 内置主题 | 适合人群与视觉特色 |
| :--- | :--- | :--- |
| **macOS Liquid Glass** | `Daylight` / `Midnight` | **默认推荐**：半透液态玻璃折射与高光边缘，最契合 macOS 原生桌面氛围 |
| **Windows 11 Fluent Mica** | `Light` / `Dark` | 钟爱原版 Win11 24H2 云母层次、柔和圆角标签与清爽现代配色的用户 |
| **Windows 10 Classic Aero** | `Classic Light` | 偏爱经典直角高密度排布、`#CCE8FF` 选区框与完整 **Ribbon 功能区**的效率用户 |
| **JetBrains Islands** | `Dark` / `Light` | 常驻 IntelliJ / PyCharm / RustRover，喜欢悬浮岛屿面板与清晰代码排版的开发者 |
| **VS Code Modern** | `Dark` / `Light` | 常驻 VS Code，偏爱极简深浅色工作区与标志性状态栏视觉统一的开发者 |

---

## ✨ 重点特性与多视图一览

```mermaid
flowchart TD
    Nav["快速定位: 多标签 · 可拖拽快速访问 · 面包屑地址栏 · 递归搜索"] --> Browse["多样浏览: 8 种文件视图 · 紧凑照片图库 · 右侧实时代码/图片/归档预览"]
    Browse --> Act["安心操作: 剪切复制粘贴 · 同名冲突可控处理 · ZIP 压缩解压 · 多轮安全撤销重做"]
    Act --> Connect["无缝协同: 一键在 Terminal / iTerm2 / Tabby 打开当前目录 · 接管 VS Code 文件定位"]
```

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-this-pc.png" alt="此电脑与磁盘容量条" width="100%" />
      <p align="center"><b>此电脑 (This PC)</b>：常用系统文件夹 + Windows 风格磁盘可用容量条 + 左侧可展开目录树与支持上下拖拽排序的“快速访问”</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-win10-ribbon.png" alt="经典 Windows 10 Ribbon 功能区" width="100%" />
      <p align="center"><b>经典 Windows 10 Ribbon 模式</b>：完整还原 <code>文件 | 主页 | 共享 | 查看</code> 分组大图标功能区，高频操作一目了然</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-jetbrains-properties.png" alt="JetBrains 暗色皮肤与文件属性校验" width="100%" />
      <p align="center"><b>属性与哈希校验 (Alt+Enter)</b>：统计目录大小与文件数、切换读写权限，并一键计算 <code>MD5 / SHA-1 / SHA-256</code></p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/assets/view-gallery-compact.png" alt="照片图库与紧凑缩略图缩放" width="100%" />
      <p align="center"><b>照片图库 (Gallery)</b>：聚合图片与截图时间流，支持低至 <code>64px</code> 的高密度紧凑缩略图无级缩放</p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="./docs/assets/view-settings-lang-terminal.png" alt="多语言与默认终端配置" width="82%" />
  <p><b>统一设置中心 (⚙)</b>：默认<b>跟随系统语言</b>（支持 8 种常见语言手动切换），并可自由选择<b>“终端”按钮打开的终端应用</b>（默认 macOS 原生 <code>Terminal</code>，自动识别已安装的 <code>iTerm2</code>、<code>Tabby</code>、<code>Warp</code>、<code>Ghostty</code>、<code>WezTerm</code>、<code>Alacritty</code>、<code>kitty</code> 或自定义终端）</p>
</div>

---

## ⌨️ 常用快捷键速查（`Ctrl` 与 `⌘ Command` 通用）

| 快捷键 | 功能说明 |
| :--- | :--- |
| `Enter` / `F2` | **打开**选中项目 / **行内重命名**（自动仅选中主文件名，保留 `.ext`） |
| `Alt + D` / `Ctrl/⌘ + L` / `F4` | 聚焦地址栏直接输入或粘贴路径（支持 `/Users/...`、`~` 与 `C:\...`） |
| `Backspace` / `Alt + Up` | 返回上一级目录 |
| `Alt + Left` / `Alt + Right` | 在当前标签页历史中后退 / 前进 |
| `Ctrl/⌘ + T` / `Ctrl/⌘ + W` | 新建标签页 / 关闭当前标签页（**鼠标中键**点击文件夹可在后台新标签打开） |
| `Ctrl/⌘ + C` / `X` / `V` | 复制 / 剪切 / 粘贴（同目录粘贴自动生成 `- Copy` 副本） |
| `Ctrl/⌘ + Shift + N` | 新建文件夹并立即开始重命名 |
| `Ctrl/⌘ + Shift + C` | 复制选中文件或文件夹的完整路径 |
| `Ctrl/⌘ + Z` / `Ctrl/⌘ + Y` | **撤销 / 重做**（支持新建、复制、移动、重命名、替换恢复、回收站删除与 ZIP 压缩解压） |
| `Delete` / `Shift + Delete` | 移入回收站（macOS 废纸篓，支持一键还原）/ 永久删除 |
| `Alt + Enter` | 打开**属性**窗口（文件统计、权限与哈希校验） |
| `Alt + P` / `Alt + Shift + P` | 开关右侧**实时预览窗格** / **详细信息窗格** |
| `F5` / `Esc` | 刷新当前目录 / 关闭弹窗或右键菜单 |

---

## 📦 下载与安装

### 1. 下载安装包（或通过 GitHub Actions 一键发版）
- 直接前往 [**Releases**](https://github.com/xmicroshell/MacExplorer/releases) 下载对应版本的 `MacExplorer_<版本号>_macos_universal.dmg`（同时支持 Apple Silicon 与 Intel Mac）。
- 如需自行发版：在仓库 **Actions → Release MacExplorer → Run workflow** 输入版本号即可一键生成 Release 安装包。

> [!TIP]
> **macOS 首次打开提示**：开源安装包未绑定付费 Apple Developer 公证证书。首次拖入 `/Applications` 后若系统提示无法验证开发者，在终端执行一次即可正常打开：
> ```bash
> xattr -cr /Applications/MacExplorer.app
> ```

### 2. 本地源码构建

需安装 **Rust (`rustup`)** 与 **Node.js (>= 20)**：

```bash
npm install
./scripts/build-macos.sh

cp -R src-tauri/target/release/bundle/macos/MacExplorer.app /Applications/
open /Applications/MacExplorer.app
```

---

## 📄 开源协议

基于 [MIT License](./LICENSE) 开源。
