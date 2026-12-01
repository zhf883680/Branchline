use std::env;
use std::ffi::OsString;
use std::path::Path;
use std::process::{Command, Output};
use std::sync::OnceLock;

use thiserror::Error;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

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

pub(crate) fn command(repo: &Path) -> Command {
    let mut command = Command::new(git_executable());
    command
        .arg("-C")
        .arg(repo)
        .env("LC_ALL", "C")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_PAGER", "cat")
        .env("GIT_EDITOR", "true")
        .env("GIT_SEQUENCE_EDITOR", "true");

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(CREATE_NO_WINDOW);
    }

    command
}

fn execute(repo: &Path, args: &[&str]) -> GitResult<Output> {
    command(repo)
        .args(args)
        .output()
        .map_err(|error| GitError::Io(error.to_string()))
}

fn git_executable() -> OsString {
    static GIT_EXECUTABLE: OnceLock<OsString> = OnceLock::new();

    GIT_EXECUTABLE
        .get_or_init(|| {
            if let Some(configured) = env::var_os("REBASED_RUST_GIT") {
                if !configured.is_empty() {
                    return configured;
                }
            }

            #[cfg(windows)]
            if let Some(git) = find_windows_git() {
                return git;
            }

            OsString::from("git")
        })
        .clone()
}

#[cfg(windows)]
fn find_windows_git() -> Option<OsString> {
    if let Some(path) = env::var_os("PATH") {
        for directory in env::split_paths(&path) {
            let candidate = directory.join("git.exe");
            if candidate.is_file() {
                return Some(candidate.into_os_string());
            }
        }
    }

    ["ProgramW6432", "ProgramFiles", "ProgramFiles(x86)"]
        .into_iter()
        .filter_map(env::var_os)
        .map(|directory| {
            Path::new(&directory)
                .join("Git")
                .join("cmd")
                .join("git.exe")
        })
        .find(|candidate| candidate.is_file())
        .map(Into::into)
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
