# 枝序 Git

一个只面向 macOS 的中文 Git 桌面客户端。界面参考 [Rebased](https://github.com/DetachHead/rebased) 的三栏工作区，但不包含 IntelliJ 平台、Java 运行时、项目索引、语言服务和与 Git 无关的 IDE 功能。

当前版本专注于把常用 Git 工作流做完整、做快，并使用系统自带的 `git` 保证仓库兼容性。

## 已实现

- 打开、克隆和切换本地仓库，记住最近打开的仓库
- 中文提交图，支持并行分支和合并关系
- 双击分支或标签只切换历史查看范围，不修改当前分支和工作区
- 本地与远端分支按 `/` 显示为可折叠文件夹层级
- 分支右键支持检出、删除本地/远端分支和复制分支名
- 按提交说明、哈希、作者和时间范围筛选
- 提交列表显示具体日期时间，不再换行显示相对时间
- 查看提交详情、父提交、引用、作者、时间、完整提交说明和包含该提交的所有分支
- 双击变更文件打开可关闭的新标签页，左右对比旧版本与新版本
- 在搜索条件栏选择仓库文件，直接切换为该文件的提交历史
- 提交图在并行分支很多时自动压缩泳道宽度，避免正文被挤到远处
- 工作区已暂存、未暂存、未跟踪和冲突文件
- 暂存、取消暂存、丢弃修改和解决冲突
- 提交、修补提交、提交并推送
- 检出本地/远端分支、创建、重命名和删除分支
- 创建与删除标签
- 抓取、拉取和推送，首次推送自动设置 upstream
- 合并、变基、拣选、回退和软/混合/硬重置
- 创建、恢复和删除 stash
- 查看文件历史
- 合并、变基、拣选或回退冲突时中止/继续操作
- 命令行或环境变量直接指定初始仓库
- 按仓库缓存搜索词、作者、时间范围、历史分支、历史文件、选中提交和选中文件

## 技术栈

| 层 | 实现 |
|---|---|
| 桌面壳 | Tauri 2 / macOS WKWebView |
| 后端 | Rust |
| 前端 | React + TypeScript + Vite |
| Git | 系统 `git` CLI，参数直接传递，不经过 shell |
| 配置 | 零配置，不使用 `.idea` 或项目级缓存目录 |

后端只暴露类型化 Git 命令，不提供任意 shell 执行接口。所有本地和远端操作都复用用户已有 Git 配置、凭据助手、SSH 配置和 hooks。

## 开发

要求：

- macOS 11 或更高版本
- Rust 1.77.2 或更高版本
- Node.js 20 或更高版本
- Xcode Command Line Tools
- 系统 `git`

```bash
npm install
npm test
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

不启动 Tauri、仅查看界面时可以运行浏览器预览：

```bash
npm run dev
```

浏览器预览使用内置演示数据，不会修改任何 Git 仓库。

## 构建

```bash
npm run tauri build
```

产物：

- `src-tauri/target/release/bundle/macos/枝序 Git.app`
- `src-tauri/target/release/bundle/dmg/枝序 Git_0.1.0_aarch64.dmg`

## 直接打开指定仓库

```bash
REBASED_RUST_REPO=/path/to/repository \
  "src-tauri/target/release/bundle/macos/枝序 Git.app/Contents/MacOS/rebased-rust"
```

应用也会尝试读取启动参数中的第一个目录。

## 当前边界

这个版本覆盖日常单人/团队 Git 工作流，但还不是 Rebased 全部能力的逐项移植。交互式历史编辑、子模块专用面板、Git LFS 管理、worktree 管理和逐 hunk 暂存目前没有独立界面；对应的仓库仍可由系统 Git 正常打开，基础提交历史与工作区操作不受影响。

## 目录

```text
src/                  React 中文界面
src/lib/demo.ts       浏览器开发预览数据
src-tauri/src/git/    Rust Git 服务
src-tauri/tests/      真实临时 Git 仓库集成测试
src-tauri/            Tauri 配置与 macOS 打包
```
