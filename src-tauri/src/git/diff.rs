use std::path::Path;

use serde::Serialize;

use super::command::{validate_revision, GitError, GitResult};

const MAX_DIFF_BYTES: usize = 2_000_000;
#[cfg(windows)]
const NULL_DEVICE: &str = "NUL";
#[cfg(not(windows))]
const NULL_DEVICE: &str = "/dev/null";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffResult {
    pub text: String,
    pub binary: bool,
    pub truncated: bool,
}

pub fn get_commit_diff(repo: &Path, hash: &str, path: Option<&str>) -> GitResult<DiffResult> {
    let hash = validate_revision(hash)?;
    if path.is_some_and(|path| path.is_empty() || path.starts_with('-')) {
        return Err(GitError::Invalid("文件路径无效".into()));
    }

    let mut args = vec![
        "show",
        "--format=",
        "--no-ext-diff",
        "--find-renames",
        "--unified=3",
        hash,
        "--",
    ];
    if let Some(path) = path {
        args.push(path);
    }
    let output = super::command::run(repo, &args)?;
    Ok(make_diff(output.stdout))
}

pub fn get_worktree_diff(repo: &Path, path: &str, staged: bool) -> GitResult<DiffResult> {
    if path.is_empty() || path.starts_with('-') {
        return Err(GitError::Invalid("文件路径无效".into()));
    }
    let mut args = vec!["diff"];
    if staged {
        args.push("--cached");
    }
    args.extend(["--no-ext-diff", "--find-renames", "--unified=3", "--", path]);

    let output = super::command::run(repo, &args)?;
    if output.stdout.is_empty() && !staged {
        let safe_path = repo.join(path);
        if safe_path.is_file() {
            let output = super::command::run_allow_failure(
                repo,
                &[
                    "diff",
                    "--no-index",
                    "--no-ext-diff",
                    "--unified=3",
                    "--",
                    NULL_DEVICE,
                    path,
                ],
            )?;
            return Ok(make_diff(output.stdout));
        }
    }
    Ok(make_diff(output.stdout))
}

fn make_diff(mut text: String) -> DiffResult {
    let binary = text.contains("Binary files ") || text.contains("GIT binary patch");
    let truncated = text.len() > MAX_DIFF_BYTES;
    if truncated {
        text.truncate(
            text.char_indices()
                .take_while(|(index, _)| *index < MAX_DIFF_BYTES)
                .last()
                .map(|(index, _)| index)
                .unwrap_or(0),
        );
        text.push_str("\n\n[差异内容过大，已截断]");
    }
    DiffResult {
        text,
        binary,
        truncated,
    }
}
