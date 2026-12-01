pub mod git;

use std::path::Path;

use git::actions::{execute_action, GitAction};
use git::diff::{get_commit_diff, get_worktree_diff, DiffResult};
use git::log::{
    get_commit_details, get_file_history_for, load_log_for, CommitDetails, CommitSummary,
};
use git::repository::{
    clone_repository, list_repository_files, open_repository, RepositorySnapshot,
};

#[tauri::command]
async fn open_repo(path: String) -> Result<RepositorySnapshot, String> {
    open_repository(Path::new(&path)).map_err(|error| error.to_string())
}

#[tauri::command]
async fn clone_repo(
    remote: String,
    parent: String,
    name: Option<String>,
) -> Result<RepositorySnapshot, String> {
    let path = clone_repository(&remote, Path::new(&parent), name.as_deref())
        .map_err(|error| error.to_string())?;
    open_repository(&path).map_err(|error| error.to_string())
}

#[tauri::command]
async fn load_commit_log(
    repo_path: String,
    reference: Option<String>,
    limit: Option<usize>,
    skip: Option<usize>,
) -> Result<Vec<CommitSummary>, String> {
    load_log_for(
        Path::new(&repo_path),
        reference.as_deref(),
        limit.unwrap_or(1_000),
        skip.unwrap_or(0),
    )
    .map_err(|error| error.to_string())
}

#[tauri::command]
async fn load_commit_details(repo_path: String, hash: String) -> Result<CommitDetails, String> {
    get_commit_details(Path::new(&repo_path), &hash).map_err(|error| error.to_string())
}

#[tauri::command]
async fn load_commit_diff(
    repo_path: String,
    hash: String,
    path: Option<String>,
) -> Result<DiffResult, String> {
    get_commit_diff(Path::new(&repo_path), &hash, path.as_deref())
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn load_worktree_diff(
    repo_path: String,
    path: String,
    staged: bool,
) -> Result<DiffResult, String> {
    get_worktree_diff(Path::new(&repo_path), &path, staged).map_err(|error| error.to_string())
}

#[tauri::command]
async fn load_file_history(
    repo_path: String,
    path: String,
    reference: Option<String>,
    limit: Option<usize>,
) -> Result<Vec<CommitSummary>, String> {
    get_file_history_for(
        Path::new(&repo_path),
        &path,
        reference.as_deref(),
        limit.unwrap_or(200),
    )
    .map_err(|error| error.to_string())
}

#[tauri::command]
async fn list_repo_files(repo_path: String) -> Result<Vec<String>, String> {
    list_repository_files(Path::new(&repo_path)).map_err(|error| error.to_string())
}

#[tauri::command]
async fn run_git_action(repo_path: String, action: GitAction) -> Result<String, String> {
    execute_action(Path::new(&repo_path), action).map_err(|error| error.to_string())
}

#[tauri::command]
fn startup_repository() -> Option<String> {
    if let Ok(path) = std::env::var("REBASED_RUST_REPO") {
        if Path::new(&path).is_dir() {
            return Some(path);
        }
    }
    std::env::args()
        .skip(1)
        .find(|argument| !argument.starts_with('-') && Path::new(argument).is_dir())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            open_repo,
            clone_repo,
            load_commit_log,
            load_commit_details,
            load_commit_diff,
            load_worktree_diff,
            load_file_history,
            list_repo_files,
            run_git_action,
            startup_repository
        ])
        .run(tauri::generate_context!())
        .expect("运行 Branchline 失败");
}
