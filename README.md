<div align="center">
  <img src="src-tauri/icons/icon.png" width="92" alt="Branchline logo" />
  <h1>Branchline</h1>
  <p><strong>A lightweight, Chinese-first Git desktop client built with Rust and Tauri.</strong></p>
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

Branchline is a focused Git client for Windows and macOS. It keeps the three-pane workflow familiar to users of Rebased and JetBrains Git tools, while removing the IntelliJ platform, Java runtime, project indexing, language services, and other IDE overhead.

The backend is written in Rust and delegates repository operations to the system `git` executable. This preserves existing Git configuration, credential helpers, SSH setup, hooks, and repository compatibility.

![Branchline overview](docs/screenshots/overview.png)

## Why Branchline

- **Focused on Git** — commit history, branches, diffs, and common Git operations without an embedded IDE.
- **Native Git behavior** — uses the Git installation and configuration you already trust.
- **Small footprint** — no JVM, global file index, or language server processes.
- **Safe command boundary** — the UI invokes typed Rust commands; it cannot execute arbitrary shell commands.
- **Chinese-first interface** — Git terminology and workflows are presented in clear Chinese, with the Branchline product name kept in English.
- **Zero project configuration** — no `.idea` directory or project-specific metadata is generated.

## Features

### Repository and history

- Open, clone, and switch between repositories with recent-project history.
- Visualize linear, parallel, and merged commits in a compact commit graph.
- Search commits by message or hash and filter by author and date range.
- View commit metadata, authors, parents, changed files, and full commit messages.
- See every local and remote branch that contains the selected commit.
- Double-click a branch to change only the visible history scope without touching the worktree.

### Branches and references

- Render local and remote branches as collapsible folder trees using `/` hierarchy.
- Create, rename, check out, and delete local branches.
- Delete remote branches with explicit confirmation.
- Create Git worktrees from a branch's context menu.
- Create and delete tags.
- Create, restore, and drop stashes.

### Changes and diffs

- Review staged, unstaged, untracked, and conflicted files.
- Stage, unstage, discard, and resolve conflicts.
- Double-click a changed file to open a closable side-by-side diff tab.
- Select a repository file from the search filters to view its commit history.
- Inspect exact commit timestamps and commit graph relationships.

### Git operations

- Commit, amend commits, and commit with push.
- Fetch, pull, and push, including initial upstream setup.
- Merge, rebase, cherry-pick, revert, and reset.
- Continue or abort merge, rebase, cherry-pick, and revert operations.
- Reuse existing SSH keys, credential helpers, hooks, and Git configuration.

## File history

Choose a file directly from the search bar to replace the commit list with that file's history. The selected file and active filters are restored per repository after restarting Branchline.

![Branchline file history](docs/screenshots/file-history.png)

## Side-by-side diff

Open changed files in dedicated tabs and compare the old and new versions side by side. Tabs can remain open while switching between commit history and other files.

![Branchline side-by-side diff](docs/screenshots/side-by-side-diff.png)

## Architecture

| Layer | Implementation |
|---|---|
| Desktop shell | Tauri 2 / Windows WebView2 / macOS WKWebView |
| Backend | Rust |
| Frontend | React + TypeScript + Vite |
| Git engine | System `git` CLI |
| State | Per-repository local view cache |

The Rust backend returns typed repository snapshots and accepts typed Git actions. Git output is parsed from stable machine-readable formats such as porcelain v2 and NUL-delimited output.

## Requirements

macOS:

- macOS 11 or later
- A working system `git` installation
- Rust 1.77.2 or later
- Node.js 20 or later
- Xcode Command Line Tools

Windows:

- Windows 10 or later
- Git for Windows
- Rust 1.77.2 or later
- Node.js 20 or later
- Microsoft C++ Build Tools with the "Desktop development with C++" workload
- WebView2 Runtime (normally included with Windows 10 and 11)

Branchline uses `git.exe` from `PATH` and falls back to the default Git for Windows installation directory. Set `REBASED_RUST_GIT` to the full path of `git.exe` if Git is installed elsewhere.

## Download

Download the latest build from [GitHub Releases](https://github.com/zhf883680/Branchline/releases/latest).

- **Windows x64** — one portable `Branchline.exe`; no additional DLLs are required.
- **macOS Apple Silicon** — install from the DMG.

## Development

```bash
npm install
npm test
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

To preview the interface in a browser with demo data:

```bash
npm run dev
```

The browser preview never modifies a real Git repository.

## Build

```bash
npm run tauri build
```

macOS artifacts:

- `src-tauri/target/release/bundle/macos/Branchline.app`
- `src-tauri/target/release/bundle/dmg/Branchline_0.1.2_aarch64.dmg`

Windows artifacts:

- `src-tauri/target/release/bundle/nsis/Branchline_0.1.2_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/Branchline_0.1.2_x64_en-US.msi`

## Open a repository from the terminal

```bash
REBASED_RUST_REPO=/path/to/repository \
  "src-tauri/target/release/bundle/macos/Branchline.app/Contents/MacOS/rebased-rust"
```

Branchline also tries to open the first directory passed in the launch arguments.

PowerShell:

```powershell
$env:REBASED_RUST_REPO = "C:\path\to\repository"
& "src-tauri\target\release\rebased-rust.exe"
```

## Project structure

```text
src/                  React and TypeScript user interface
src/lib/              Graph layout, diff parsing, formatting, and view cache
src-tauri/src/git/    Rust Git service and command boundary
src-tauri/tests/      Integration tests using real temporary Git repositories
src-tauri/            Tauri configuration and Windows/macOS packaging
docs/screenshots/     README screenshots
```

## Current scope

Branchline targets Windows and macOS. Interactive history editing, a dedicated submodule panel, Git LFS management, and hunk-level staging do not yet have dedicated interfaces. Repositories using those features can still be opened and used through the supported commit, branch, and worktree operations.

## Acknowledgements

The workflow and layout are inspired by [Rebased](https://github.com/DetachHead/rebased), the open-source standalone Git client based on the IntelliJ platform. Branchline is an independent Rust/Tauri implementation.
