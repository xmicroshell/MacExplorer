# MacExplorer — Windows 10 / 11 File Explorer for macOS & Linux (Rust + Tauri v2)

**MacExplorer** 是一款基于 **Rust + Tauri v2 + React/TypeScript** 打造的跨平台原生桌面文件浏览器（首发支持 **macOS**，并内置 **Linux** 构建支持）。  
在**界面构成与操作逻辑**上严格复刻 **Windows 10 / Windows 11 资源管理器 (File Explorer)**，同时提供**可配置多皮肤美术系统**（默认搭载契合 macOS 的 **Liquid Glass 液态玻璃**，支持一键切换 **原版 Windows 11 Fluent Mica**、**经典 Windows 10 Aero + Ribbon**、**JetBrains Islands (New UI)** 与 **VS Code Modern**）以及中英双语界面切换。

---

## 核心特性

### 1. 严格遵循 Windows 10 / 11 界面构成与交互直觉
- **多标签页栏 (Multi-Tab Strip)**：支持 `Ctrl/⌘ + T` 新建标签、`Ctrl/⌘ + W` 或鼠标中键关闭标签、中键点击任意文件夹在后台新标签打开、双击标签克隆；目录被外部删除或撤销移走时自动回退至最近有效父目录。
- **双模面包屑 + 路径直达地址栏 (`Alt+D` / `Ctrl/⌘+L` / `F4`)**：
  - **面包屑模式**：点击路径任意层级瞬时跳转；点击每一级右侧 `›` 展开**实时子文件夹悬浮菜单**横向跳转。
  - **原始路径编辑模式**：点击地址栏空白处直接粘贴/输入路径（兼容 `/Users/...`、`~` 以及 Windows 习惯的 `C:\...` 盘符映射）。
- **双工具栏架构一键切换**：
  - **Windows 11 Modern Command Bar**：`+ New ▾ | 剪切 / 复制 / 粘贴 / 重命名 / 复制路径 / 删除 | Sort ▾ / View ▾ | Details / Preview | ⚙ 设置`。
  - **Windows 10 Classic Ribbon 功能区**：完整还原 `File | Home | Share | View` 多分组大图标功能区，支持折叠与固定。
- **左侧可拖拽缩放导航窗格 (Navigation Pane)**：
  - `Home`（快速访问 + 最近使用的文件）、`Gallery`（照片时间流画廊 + 缩略图无级缩放）、`Quick access`（支持任意文件夹右键固定/取消固定）。
  - `This PC (此电脑)`：**完整可展开多级目录树 (`▸` / `▾`)** + 右侧主视图 **Windows 风格磁盘容量进度条**。
  - `Recycle Bin (回收站)`：联动 macOS `~/.Trash`，展示**原位置**与**删除时间**，支持一键还原到原路径与清空回收站。
- **解决 macOS Finder 核心痛点与事务级文件安全**：
  - **`Enter` 打开文件夹/文件，`F2` 行内重命名**（自动仅选中主文件名、保留 `.ext` 扩展名）。
  - **事务级防丢数据引擎 (Rust)**：
    - 复制/移动/ZIP 解压均采用**目标卷临时暂存 + 原子替换 (`RENAME_EXCL` / `RENAME_NOREPLACE`) + 持久化撤销保险库备份**，中途写入失败绝不损坏已有目标文件。
    - 全链路**文件身份校验 (`dev` + `inode` + 符号链接目标)** 与**内容变更保护**：新建、复制、删除、重命名、移动、ZIP 压缩/解压的连续多轮撤销 (`Ctrl/⌘ + Z`) 与重做 (`Ctrl/⌘ + Y`) 均对外部编辑或路径占用进行安全确认拦截。
    - 完整保留符号链接自身类型（含目录软链与断链）。
  - **8 种经典视图模式**：超大图标、大图标（支持图片真实缩略图与实时缓存失效）、中图标、小图标、列表、详细信息（可拖拽列宽）、平铺、内容，支持分组 (`Group by`) 与矩形框选。
- **右侧双模式检查器 + 属性对话框 (`Alt+Enter`)**：
  - **Details Pane (详细信息窗格)** 与 **Live Preview Pane (实时预览窗格)**：实时预览图片、UTF-8 文本/代码/Markdown/JSON、`.zip` 归档目录结构、音视频及二进制 Hex 视图。
  - **Properties (属性弹窗)**：递归统计目录大小、占用空间、子项计数、读写权限开关及 Rust 高速计算的 **MD5 / SHA-1 / SHA-256** 校验值。

### 2. 可配置多皮肤美术引擎 (9 套主题)
点击右上角 `⚙` 统一设置按钮即可切换语言、布局与美术皮肤：
1. **macOS Liquid Glass (Daylight / Midnight)**
2. **Windows 11 Fluent Mica (Light / Dark)**
3. **Windows 10 Classic Aero**
4. **JetBrains Islands (Dark / Light)**
5. **VS Code Modern (Dark / Light)**

---

## GitHub Actions 手动发布 Release（默认 Linux 零排队交叉编译 macOS 通用包）

仓库配置了完整的自动化工作流：
- **CI 持续集成** ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml))：每次 Push / PR 在 `ubuntu-latest` 上快速执行全部 Rust 核心单元测试与前端 TypeScript/Vite 构建检查（不抢占 macOS 节点额度）。
- **手动发布 Release** ([`.github/workflows/release.yml`](./.github/workflows/release.yml))：
  1. 打开 GitHub 仓库页面 → **Actions** → 选择左侧 **Release MacExplorer**。
  2. 点击右侧 **Run workflow** 按钮并确认参数：
     - **`tag`**：发布的版本号标签（如 `v0.1.0`）。
     - **`target_platforms`**：默认 **`macos-only`**（产出 Apple Silicon `arm64` + Intel `x86_64` 双架构 Universal `.dmg` 与 `.app.zip`）；后续同步发 Linux 版时可下拉切换 **`macos-and-linux`**（额外产出 `.deb` 与 `.AppImage`）。
     - **`macos_builder`**：默认 **`ubuntu-24.04-cross`**——直接使用 GitHub 充足的 Linux 节点（**0 秒排队**）通过 `clang + rust-lld + MacOSX.sdk + llvm-lipo + rcodesign + libdmg-hfsplus` 交叉编译、签名并打包 macOS Universal `.dmg` 与 `.app.zip`；同时也保留了 `macos-15-intel` / `macos-latest` / `self-hosted` 原生构建选项。
     - **`prerelease` / `draft`**：可选设为预发布或草稿 Release。
  3. 工作流完成后会自动创建对应 Git Tag 与 GitHub Release，并上传安装包及 `SHA256SUMS.txt` 校验文件。

> **macOS 首次打开未公证构建包提示**：若从 GitHub Release 下载未配置 Apple Developer 付费证书公证的 `.dmg` / `.app`，拖入 `/Applications` 后如遇系统拦截，可在终端执行一次：  
> `xattr -cr /Applications/MacExplorer.app`

---

## 本地编译与开发

环境要求：**Rust (`rustup`)** + **Node.js (>= 20)** + macOS Xcode Command Line Tools（Linux 原生构建需安装 `libwebkit2gtk-4.1-dev`、`libayatana-appindicator3-dev`、`librsvg2-dev`、`patchelf`）。

```bash
# 运行 Rust 核心单元测试
cargo test

# macOS 本机一键编译原生 MacExplorer.app 与 DMG 安装包
./scripts/build-macos.sh

# 或在 Ubuntu Linux 上交叉编译 macOS Universal (arm64 + x86_64) .dmg 与 .app.zip
./scripts/cross-build-macos-linux.sh

# 安装到 macOS 应用程序目录并启动
cp -R src-tauri/target/release/bundle/macos/MacExplorer.app /Applications/
open /Applications/MacExplorer.app
```

开发调试模式：
```bash
npm install
npm run tauri:dev
```
