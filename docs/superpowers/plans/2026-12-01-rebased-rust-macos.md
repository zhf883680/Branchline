# Rebased Rust macOS Implementation Plan

> **For agentic workers:** Execute this plan in order. Each behavior starts with a failing test, then a minimal implementation.

**Goal:** Build a macOS-only, Chinese-language Git desktop client in Rust with a Rebased-style three-pane workspace.

**Architecture:** A Tauri 2 shell hosts a React/TypeScript UI in macOS WKWebView. The Rust backend invokes the system `git` executable for Git-compatible behavior, parses stable machine-readable output, and exposes typed commands to the UI. Mutating operations are explicit commands rather than arbitrary shell execution.

**Tech Stack:** Rust, Tauri 2, React, TypeScript, Vite, Vitest, system Git, WKWebView.

---

### Task 1: Repository snapshot and Git command runner

**Files:**
- Create: `src-tauri/src/git/mod.rs`
- Create: `src-tauri/src/git/command.rs`
- Create: `src-tauri/src/git/repository.rs`
- Create: `src-tauri/tests/repository.rs`

- [x] Write tests that create a real temporary repository and assert root, branch, status, branches, and commit discovery.
- [x] Run tests and confirm the API is missing.
- [x] Implement a safe Git command runner without shell interpolation.
- [x] Implement repository snapshot parsing.
- [x] Run tests until green.

### Task 2: Commit graph and commit details

**Files:**
- Create: `src-tauri/src/git/log.rs`
- Create: `src-tauri/src/git/diff.rs`
- Create: `src-tauri/tests/log.rs`

- [x] Write tests for metadata parsing, parent relationships, changed files, and unified diffs.
- [x] Confirm failure.
- [x] Implement Git log and diff parsing.
- [x] Confirm green.

### Task 3: Git mutation service

**Files:**
- Create: `src-tauri/src/git/actions.rs`
- Create: `src-tauri/tests/actions.rs`

- [x] Write tests for staging, committing, branch creation/checkout, tags, and stash.
- [x] Confirm failure.
- [x] Implement typed Git actions with argument validation and useful errors.
- [x] Confirm green.

### Task 4: Tauri command boundary

**Files:**
- Create: `src-tauri/src/lib.rs`
- Create: `src-tauri/src/main.rs`
- Create: `src-tauri/Cargo.toml`
- Create: `src-tauri/tauri.conf.json`
- Create: `src-tauri/capabilities/default.json`

- [x] Expose open, refresh, log, commit details, diff, file history, and Git actions.
- [x] Keep arbitrary command execution out of the frontend boundary.

### Task 5: Rebased-style Chinese UI

**Files:**
- Create: `src/App.tsx`
- Create: `src/styles.css`
- Create: `src/api.ts`
- Create: `src/types.ts`
- Create: `src/components/*`
- Create: `src/lib/graph.ts`
- Create: `src/lib/format.ts`
- Create: `src/lib/graph.test.ts`
- Create: `src/lib/format.test.ts`

- [x] Write failing graph-layout and formatter tests.
- [x] Implement tested utilities.
- [x] Build the three-pane workspace with changes, branches, log, commit metadata, files, and diffs.
- [x] Add Chinese labels, dialogs, error toasts, context menus, and keyboard shortcuts.

### Task 6: Verify and package

**Files:**
- Create: `README.md`
- Create: `assets/app-icon.svg`

- [x] Run `cargo test`, `npm test`, TypeScript checks, and frontend production build.
- [x] Run `cargo check` and a Tauri macOS bundle build.
- [x] Launch the application once against a test repository and inspect the visible UI.
