use std::path::Path;
use std::process::{Command, Output};

use thiserror::Error;

#[derive(Debug, Error)]
pub enum GitError {
    #[error("无法执行 git：{0}")]
    Io(String),
    #[error("{0}")]
    Git(String),
    #[error("无效参数：{0}")]
    Invalid(String),
}

pub type GitResult<T> = Result<T, GitError>;

#[derive(Debug)]
pub struct GitOutput {
    pub stdout: String,
    pub stderr: String,
}

fn execute(repo: &Path, args: &[&str]) -> GitResult<Output> {
    Command::new("git")
        .arg("-C")
        .arg(repo)
        .args(args)
        .env("LC_ALL", "C")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_PAGER", "cat")
        .env("GIT_EDITOR", "true")
        .env("GIT_SEQUENCE_EDITOR", "true")
        .output()
        .map_err(|error| GitError::Io(error.to_string()))
}

pub fn run(repo: &Path, args: &[&str]) -> GitResult<GitOutput> {
    let output = execute(repo, args)?;
    if !output.status.success() {
        let message = String::from_utf8_lossy(&output.stderr).trim().to_owned();
        return Err(GitError::Git(if message.is_empty() {
            format!("git {} 执行失败", args.join(" "))
        } else {
            message
        }));
    }

    Ok(GitOutput {
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    })
}

pub fn run_allow_failure(repo: &Path, args: &[&str]) -> GitResult<GitOutput> {
    let output = execute(repo, args)?;
    Ok(GitOutput {
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    })
}

pub fn validate_revision(value: &str) -> GitResult<&str> {
    let value = value.trim();
    if value.is_empty() || value.starts_with('-') {
        return Err(GitError::Invalid(
            "版本、分支或提交不能为空或以 - 开头".into(),
        ));
    }
    Ok(value)
}

pub fn validate_branch_name(value: &str) -> GitResult<&str> {
    let value = validate_revision(value)?;
    if value.starts_with("refs/") || value.contains("..") || value.contains(' ') {
        return Err(GitError::Invalid("分支名称格式不正确".into()));
    }
    Ok(value)
}
