<div align="center">
  <img src="src-tauri/icons/icon.png" width="92" alt="Branchline 图标" />
  <h1>Branchline</h1>
  <p><strong>基于 Rust 与 Tauri 的轻量级中文 Git 桌面客户端。</strong></p>
  <p>
    <a href="README.md">English</a> ·
    <a href="README.zh-CN.md">简体中文</a>
  </p>
  <p>
    <img alt="macOS 11+" src="https://img.shields.io/badge/macOS-11%2B-222?logo=apple&logoColor=white" />
    <img alt="Windows 10+" src="https://img.shields.io/badge/Windows-10%2B-0078d4?logo=windows&logoColor=white" />
    <img alt="Rust" src="https://img.shields.io/badge/Rust-1.77%2B-b7410e?logo=rust&logoColor=white" />
    <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-24c8db?logo=tauri&logoColor=white" />
    <img alt="React" src="https://img.shields.io/badge/React-18-149eca?logo=react&logoColor=white" />
  </p>
</div>

Branchline 是一款支持 Windows 与 macOS 的 Git 桌面客户端。它保留 Rebased 和 JetBrains Git 工具中熟悉的三栏布局，同时移除 IntelliJ 平台、Java 运行时、项目索引、语言服务等与 Git 无关的 IDE 组件。

后端使用 Rust 实现，所有仓库操作都交给系统 `git` 执行。因此，Branchline 可以直接复用你已有的 Git 配置、凭据助手、SSH 设置、hooks 和仓库兼容性。

![Branchline 总览](docs/screenshots/overview.png)

## 为什么选择 Branchline

- **专注 Git** — 提交历史、分支、差异和常用 Git 操作，不携带完整 IDE。
- **原生 Git 行为** — 使用你已有的 Git 安装和配置，不重新实现一套不完整的 Git。
- **资源占用更小** — 不启动 JVM、全局文件索引或语言服务器。
- **安全命令边界** — 前端只调用类型化 Rust 命令，不能执行任意 shell 命令。
- **中文优先界面** — Git 术语和工作流使用清晰中文，产品名称统一为 Branchline。
- **零项目配置** — 不在仓库中生成 `.idea` 或其他项目专属元数据。

## 功能

### 仓库与历史

- 打开、克隆和切换本地仓库，并记录最近打开的项目。
- 可视化线性、并行和合并提交。
- 按提交说明或哈希搜索，按作者和时间范围筛选。
- 查看提交作者、父提交、变更文件、完整提交说明和引用。
- 查看某个提交存在于哪些本地和远端分支。
- 双击分支只切换历史查看范围，不修改当前分支或工作区。

### 分支与引用

- 本地和远端分支按 `/` 组成可折叠文件夹树。
- 创建、重命名、检出和删除本地分支。
- 经确认后删除远端分支。
- 从分支右键菜单创建 Git Worktree。
- 创建和删除标签。
- 创建、恢复和删除 stash。

### 更改与差异

- 查看已暂存、未暂存、未跟踪和冲突文件。
- 暂存、取消暂存、丢弃修改并解决冲突。
- 双击变更文件，在可关闭的独立 Tab 中左右对比。
- 在搜索条件中选择仓库文件，直接查看该文件的提交历史。
- 显示精确提交时间和提交图关系。

### Git 操作

- 提交、修补提交和提交并推送。
- 抓取、拉取和推送，首次推送自动设置 upstream。
- 合并、变基、拣选、回退和重置。
- 合并、变基、拣选和回退冲突时继续或中止操作。
- 复用已有 SSH 密钥、凭据助手、hooks 和 Git 配置。

## 文件历史

直接在搜索栏中选择文件，即可把提交列表切换为该文件的历史。选择过的文件和搜索条件会按仓库缓存，重新启动 Branchline 后自动恢复。

![Branchline 文件历史](docs/screenshots/file-history.png)

## 左右对比

变更文件会在独立 Tab 中打开，左右展示旧版本和新版本。切换提交历史或查看其他文件时，已有差异 Tab 可以继续保持打开。

![Branchline 左右对比](docs/screenshots/side-by-side-diff.png)

## 技术架构

| 层 | 实现 |
|---|---|
| 桌面壳 | Tauri 2 / Windows WebView2 / macOS WKWebView |
| 后端 | Rust |
| 前端 | React + TypeScript + Vite |
| Git 引擎 | 系统 `git` CLI |
| 状态缓存 | 按仓库保存本地视图状态 |

Rust 后端提供类型化仓库快照和 Git 操作，解析 porcelain v2、NUL 分隔输出等稳定机器格式，不依赖面向人类阅读的终端文本。

## 环境要求

macOS：

- macOS 11 或更高版本
- 可用的系统 `git`
- Rust 1.77.2 或更高版本
- Node.js 20 或更高版本
- Xcode Command Line Tools

Windows：

- Windows 10 或更高版本
- Git for Windows
- Rust 1.77.2 或更高版本
- Node.js 20 或更高版本
- Microsoft C++ Build Tools（安装“使用 C++ 的桌面开发”工作负载）
- WebView2 Runtime（Windows 10/11 通常已安装）

Branchline 优先使用 `PATH` 中的 `git.exe`，并会自动查找 Git for Windows 的默认安装目录。如果 Git 位于其他位置，可把 `REBASED_RUST_GIT` 设置为 `git.exe` 的完整路径。

## 下载

从 [GitHub Releases](https://github.com/zhf883680/Branchline/releases/latest) 下载最新版本。

- **Windows x64** — 只有一个可携式 `Branchline.exe`，不需要额外 DLL。
- **macOS Apple Silicon** — 通过 DMG 安装。

## 开发

```bash
npm install
npm test
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

使用演示数据在浏览器中预览界面：

```bash
npm run dev
```

浏览器预览不会修改任何真实 Git 仓库。

## 构建

```bash
npm run tauri build
```

macOS 构建产物：

- `src-tauri/target/release/bundle/macos/Branchline.app`
- `src-tauri/target/release/bundle/dmg/Branchline_0.1.1_aarch64.dmg`

Windows 构建产物：

- `src-tauri/target/release/bundle/nsis/Branchline_0.1.1_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/Branchline_0.1.1_x64_en-US.msi`

## 从终端打开仓库

```bash
REBASED_RUST_REPO=/path/to/repository \
  "src-tauri/target/release/bundle/macos/Branchline.app/Contents/MacOS/rebased-rust"
```

Branchline 也会尝试打开启动参数中的第一个目录。

PowerShell：

```powershell
$env:REBASED_RUST_REPO = "C:\path\to\repository"
& "src-tauri\target\release\rebased-rust.exe"
```

## 项目结构

```text
src/                  React 与 TypeScript 用户界面
src/lib/              提交图、差异解析、格式化和视图缓存
src-tauri/src/git/    Rust Git 服务与类型化命令边界
src-tauri/tests/      使用真实临时 Git 仓库的集成测试
src-tauri/            Tauri 配置与 Windows/macOS 打包
docs/screenshots/     README 截图
```

## 当前范围

Branchline 支持 Windows 与 macOS。交互式历史编辑、子模块专用面板、Git LFS 管理和逐 hunk 暂存暂时没有独立界面；使用这些能力的仓库仍可通过现有的提交、分支和工作区操作正常使用。

## 致谢

工作流和界面布局参考了 [Rebased](https://github.com/DetachHead/rebased)。Branchline 是独立的 Rust/Tauri 实现。
