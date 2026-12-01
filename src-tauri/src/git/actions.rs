use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::command::{validate_branch_name, validate_revision, GitError, GitResult};
use super::repository::open_repository;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum GitAction {
    Stage {
        paths: Vec<String>,
    },
    Unstage {
        paths: Vec<String>,
    },
    Discard {
        paths: Vec<String>,
    },
    Commit {
        message: String,
        amend: bool,
    },
    Checkout {
        reference: String,
    },
    CreateBranch {
        name: String,
        checkout: bool,
    },
    DeleteBranch {
        name: String,
        force: bool,
    },
    DeleteRemoteBranch {
        remote: String,
        branch: String,
    },
    CreateWorktree {
        path: String,
        branch: String,
        new_branch: Option<String>,
    },
    RenameBranch {
        old_name: String,
        new_name: String,
    },
    Fetch {
        remote: Option<String>,
    },
    Pull {
        remote: Option<String>,
        rebase: bool,
    },
    Push {
        remote: Option<String>,
        branch: Option<String>,
        set_upstream: bool,
        force_with_lease: bool,
    },
    Merge {
        reference: String,
    },
    Rebase {
        reference: String,
    },
    CherryPick {
        revision: String,
    },
    Revert {
        revision: String,
    },
    Reset {
        revision: String,
        mode: ResetMode,
    },
    CreateTag {
        name: String,
        message: Option<String>,
    },
    DeleteTag {
        name: String,
    },
    StashSave {
        message: Option<String>,
    },
    StashPop {
        index: Option<u32>,
    },
    StashDrop {
        index: u32,
    },
    ResolveConflict {
        path: String,
        resolution: ConflictResolution,
    },
    AbortOperation,
    ContinueOperation,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ResetMode {
    Soft,
    Mixed,
    Hard,
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ConflictResolution {
    Ours,
    Theirs,
}

pub fn execute_action(repo: &Path, action: GitAction) -> GitResult<String> {
    match action {
        GitAction::Stage { paths } => stage(repo, &paths),
        GitAction::Unstage { paths } => unstage(repo, &paths),
        GitAction::Discard { paths } => discard(repo, &paths),
        GitAction::Commit { message, amend } => commit(repo, &message, amend),
        GitAction::Checkout { reference } => checkout(repo, &reference),
        GitAction::CreateBranch { name, checkout } => create_branch(repo, &name, checkout),
        GitAction::DeleteBranch { name, force } => delete_branch(repo, &name, force),
        GitAction::DeleteRemoteBranch { remote, branch } => {
            delete_remote_branch(repo, &remote, &branch)
        }
        GitAction::CreateWorktree {
            path,
            branch,
            new_branch,
        } => create_worktree(repo, &path, &branch, new_branch.as_deref()),
        GitAction::RenameBranch { old_name, new_name } => rename_branch(repo, &old_name, &new_name),
        GitAction::Fetch { remote } => fetch(repo, remote.as_deref()),
        GitAction::Pull { remote, rebase } => pull(repo, remote.as_deref(), rebase),
        GitAction::Push {
            remote,
            branch,
            set_upstream,
            force_with_lease,
        } => push(
            repo,
            remote.as_deref(),
            branch.as_deref(),
            set_upstream,
            force_with_lease,
        ),
        GitAction::Merge { reference } => simple_revision(repo, "merge", &reference, &[]),
        GitAction::Rebase { reference } => simple_revision(repo, "rebase", &reference, &[]),
        GitAction::CherryPick { revision } => simple_revision(repo, "cherry-pick", &revision, &[]),
        GitAction::Revert { revision } => simple_revision(repo, "revert", &revision, &[]),
        GitAction::Reset { revision, mode } => reset(repo, &revision, mode),
        GitAction::CreateTag { name, message } => create_tag(repo, &name, message.as_deref()),
        GitAction::DeleteTag { name } => delete_tag(repo, &name),
        GitAction::StashSave { message } => stash_save(repo, message.as_deref()),
        GitAction::StashPop { index } => stash_pop(repo, index),
        GitAction::StashDrop { index } => stash_drop(repo, index),
        GitAction::ResolveConflict { path, resolution } => {
            resolve_conflict(repo, &path, resolution)
        }
        GitAction::AbortOperation => abort_operation(repo),
        GitAction::ContinueOperation => continue_operation(repo),
    }
}

fn stage(repo: &Path, paths: &[String]) -> GitResult<String> {
    let paths = validated_paths(paths)?;
    let mut args = vec!["add", "--"];
    args.extend(paths.iter().map(String::as_str));
    super::command::run(repo, &args)?;
    Ok(format!("已暂存 {} 个文件", paths.len()))
}

fn unstage(repo: &Path, paths: &[String]) -> GitResult<String> {
    let paths = validated_paths(paths)?;
    let mut args = vec!["restore", "--staged", "--"];
    args.extend(paths.iter().map(String::as_str));
    if super::command::run(repo, &args).is_err() {
        let mut args = vec!["rm", "--cached", "-r", "--ignore-unmatch", "--"];
        args.extend(paths.iter().map(String::as_str));
        super::command::run(repo, &args)?;
    }
    Ok(format!("已取消暂存 {} 个文件", paths.len()))
}

fn discard(repo: &Path, paths: &[String]) -> GitResult<String> {
    let paths = validated_paths(paths)?;
    let snapshot = open_repository(repo)?;
    for path in &paths {
        let entry = snapshot.status.iter().find(|entry| &entry.path == path);
        let safe_path = safe_worktree_path(repo, path)?;
        if entry.is_some_and(|entry| entry.untracked) || snapshot.head.is_none() {
            remove_worktree_path(&safe_path)?;
            continue;
        }

        let args = [
            "restore",
            "--source=HEAD",
            "--staged",
            "--worktree",
            "--",
            path,
        ];
        super::command::run(repo, &args)?;
    }
    Ok(format!("已丢弃 {} 个文件的修改", paths.len()))
}

fn commit(repo: &Path, message: &str, amend: bool) -> GitResult<String> {
    let message = message.trim();
    if message.is_empty() {
        return Err(GitError::Invalid("提交说明不能为空".into()));
    }
    let mut args = vec!["commit", "-m", message];
    if amend {
        args.push("--amend");
    }
    super::command::run(repo, &args)?;
    Ok(if amend {
        "提交已修补".into()
    } else {
        "提交成功".into()
    })
}

fn checkout(repo: &Path, reference: &str) -> GitResult<String> {
    let reference = validate_revision(reference)?;
    let snapshot = open_repository(repo)?;
    let remote_branch = snapshot
        .branches
        .iter()
        .find(|branch| branch.remote && branch.full_name == format!("refs/remotes/{reference}"));
    if let Some(remote_branch) = remote_branch {
        let local_name = reference
            .split_once('/')
            .map(|(_, name)| name)
            .unwrap_or(reference);
        if snapshot
            .branches
            .iter()
            .any(|branch| !branch.remote && branch.name == local_name)
        {
            super::command::run(repo, &["switch", "--", local_name])?;
        } else {
            super::command::run(
                repo,
                &["switch", "--track", "-c", local_name, &remote_branch.name],
            )?;
        }
    } else {
        super::command::run(repo, &["switch", "--", reference])?;
    }
    Ok(format!("已切换到 {reference}"))
}

fn create_branch(repo: &Path, name: &str, checkout: bool) -> GitResult<String> {
    let name = validate_new_ref(repo, name, true)?;
    if checkout {
        super::command::run(repo, &["switch", "-c", name])?;
    } else {
        super::command::run(repo, &["branch", name])?;
    }
    Ok(format!("已创建分支 {name}"))
}

fn delete_branch(repo: &Path, name: &str, force: bool) -> GitResult<String> {
    let name = validate_branch_name(name)?;
    let flag = if force { "-D" } else { "-d" };
    super::command::run(repo, &["branch", flag, name])?;
    Ok(format!("已删除分支 {name}"))
}

fn delete_remote_branch(repo: &Path, remote: &str, branch: &str) -> GitResult<String> {
    let remote = validate_revision(remote)?;
    let branch = validate_branch_name(branch)?;
    super::command::run(repo, &["push", "--delete", remote, branch])?;
    Ok(format!("已删除远端分支 {remote}/{branch}"))
}

fn create_worktree(
    repo: &Path,
    target: &str,
    branch: &str,
    new_branch: Option<&str>,
) -> GitResult<String> {
    let target = PathBuf::from(target.trim());
    if !target.is_absolute() {
        return Err(GitError::Invalid("Worktree 目标目录必须是绝对路径".into()));
    }
    if target.exists() {
        if !target.is_dir() {
            return Err(GitError::Invalid("Worktree 目标必须是目录".into()));
        }
        let empty = fs::read_dir(&target)
            .map_err(|error| GitError::Io(error.to_string()))?
            .next()
            .is_none();
        if !empty {
            return Err(GitError::Invalid(
                "Worktree 目标目录必须不存在或为空".into(),
            ));
        }
    }

    let branch = validate_revision(branch)?;
    let target_text = target.to_string_lossy();
    let snapshot = open_repository(repo)?;
    let remote_branch = snapshot.branches.iter().find(|item| {
        item.remote && item.name == branch && item.full_name.starts_with("refs/remotes/")
    });

    let mut args = vec!["worktree", "add"];
    if let Some(new_branch) = new_branch.filter(|name| !name.trim().is_empty()) {
        let new_branch = validate_new_ref(repo, new_branch.trim(), true)?;
        args.extend(["-b", new_branch]);
    } else if remote_branch.is_some() {
        let local_name = branch
            .split_once('/')
            .map(|(_, name)| name)
            .unwrap_or(branch);
        let local_name = validate_new_ref(repo, local_name, true)?;
        args.extend(["--track", "-b", local_name]);
    }
    args.extend([&target_text, branch]);
    super::command::run(repo, &args)?;
    Ok(format!("Worktree 已创建：{}", target.display()))
}

fn rename_branch(repo: &Path, old_name: &str, new_name: &str) -> GitResult<String> {
    let old_name = validate_branch_name(old_name)?;
    let new_name = validate_new_ref(repo, new_name, true)?;
    super::command::run(repo, &["branch", "-m", old_name, new_name])?;
    Ok(format!("分支已重命名为 {new_name}"))
}

fn fetch(repo: &Path, remote: Option<&str>) -> GitResult<String> {
    let mut args = vec!["fetch", "--prune"];
    if let Some(remote) = remote {
        args.push(validate_revision(remote)?);
    }
    super::command::run(repo, &args)?;
    Ok("已抓取远端更新".into())
}

fn pull(repo: &Path, remote: Option<&str>, rebase: bool) -> GitResult<String> {
    let mut args = vec!["pull"];
    if rebase {
        args.push("--rebase");
    }
    if let Some(remote) = remote {
        args.push(validate_revision(remote)?);
    }
    super::command::run(repo, &args)?;
    Ok("拉取完成".into())
}

fn push(
    repo: &Path,
    remote: Option<&str>,
    branch: Option<&str>,
    set_upstream: bool,
    force_with_lease: bool,
) -> GitResult<String> {
    let mut args = vec!["push"];
    if force_with_lease {
        args.push("--force-with-lease");
    }
    if set_upstream {
        args.push("--set-upstream");
    }
    if let Some(remote) = remote {
        args.push(validate_revision(remote)?);
    }
    if let Some(branch) = branch {
        args.push(validate_branch_name(branch)?);
    }
    super::command::run(repo, &args)?;
    Ok("推送完成".into())
}

fn simple_revision(
    repo: &Path,
    command: &str,
    revision: &str,
    extra_args: &[&str],
) -> GitResult<String> {
    let revision = validate_revision(revision)?;
    let mut args = vec![command];
    args.extend_from_slice(extra_args);
    args.push(revision);
    super::command::run(repo, &args)?;
    Ok(match command {
        "merge" => format!("已合并 {revision}"),
        "rebase" => format!("已变基到 {revision}"),
        "cherry-pick" => "已拣选提交".into(),
        "revert" => "已回退提交".into(),
        _ => "操作完成".into(),
    })
}

fn reset(repo: &Path, revision: &str, mode: ResetMode) -> GitResult<String> {
    let revision = validate_revision(revision)?;
    let flag = match mode {
        ResetMode::Soft => "--soft",
        ResetMode::Mixed => "--mixed",
        ResetMode::Hard => "--hard",
    };
    super::command::run(repo, &["reset", flag, revision])?;
    Ok(format!("已重置到 {revision}"))
}

fn create_tag(repo: &Path, name: &str, message: Option<&str>) -> GitResult<String> {
    let name = validate_new_ref(repo, name, false)?;
    if let Some(message) = message.filter(|message| !message.trim().is_empty()) {
        super::command::run(repo, &["tag", "-a", name, "-m", message.trim()])?;
    } else {
        super::command::run(repo, &["tag", name])?;
    }
    Ok(format!("已创建标签 {name}"))
}

fn delete_tag(repo: &Path, name: &str) -> GitResult<String> {
    let name = validate_revision(name)?;
    super::command::run(repo, &["tag", "-d", name])?;
    Ok(format!("已删除标签 {name}"))
}

fn stash_save(repo: &Path, message: Option<&str>) -> GitResult<String> {
    let mut args = vec!["stash", "push", "--include-untracked"];
    if let Some(message) = message.filter(|message| !message.trim().is_empty()) {
        args.extend(["-m", message.trim()]);
    }
    super::command::run(repo, &args)?;
    Ok("已储藏当前修改".into())
}

fn stash_pop(repo: &Path, index: Option<u32>) -> GitResult<String> {
    let reference = format!("stash@{{{}}}", index.unwrap_or(0));
    super::command::run(repo, &["stash", "pop", &reference])?;
    Ok("已恢复储藏".into())
}

fn stash_drop(repo: &Path, index: u32) -> GitResult<String> {
    let reference = format!("stash@{{{index}}}");
    super::command::run(repo, &["stash", "drop", &reference])?;
    Ok("已删除储藏".into())
}

fn resolve_conflict(repo: &Path, path: &str, resolution: ConflictResolution) -> GitResult<String> {
    let safe_path = safe_worktree_path(repo, path)?;
    let flag = match resolution {
        ConflictResolution::Ours => "--ours",
        ConflictResolution::Theirs => "--theirs",
    };
    super::command::run(
        repo,
        &["checkout", flag, "--", &safe_path.to_string_lossy()],
    )?;
    let path = validated_path(path)?;
    super::command::run(repo, &["add", "--", path])?;
    Ok("冲突已解决并暂存".into())
}

fn abort_operation(repo: &Path) -> GitResult<String> {
    let operation = open_repository(repo)?.operation;
    let command = match operation.as_deref() {
        Some("merge") => "merge",
        Some("rebase") => "rebase",
        Some("cherry-pick") => "cherry-pick",
        Some("revert") => "revert",
        Some("bisect") => {
            super::command::run(repo, &["bisect", "reset"])?;
            return Ok("已退出 bisect".into());
        }
        _ => return Err(GitError::Invalid("当前没有可中止的 Git 操作".into())),
    };
    super::command::run(repo, &[command, "--abort"])?;
    Ok("操作已中止".into())
}

fn continue_operation(repo: &Path) -> GitResult<String> {
    let operation = open_repository(repo)?.operation;
    let command = match operation.as_deref() {
        Some("merge") => "merge",
        Some("rebase") => "rebase",
        Some("cherry-pick") => "cherry-pick",
        Some("revert") => "revert",
        _ => return Err(GitError::Invalid("当前没有可继续的 Git 操作".into())),
    };
    super::command::run(repo, &[command, "--continue"])?;
    Ok("操作已继续".into())
}

fn validated_paths(paths: &[String]) -> GitResult<Vec<String>> {
    if paths.is_empty() {
        return Err(GitError::Invalid("请选择文件".into()));
    }
    paths
        .iter()
        .map(|path| validated_path(path).map(ToOwned::to_owned))
        .collect()
}

fn validated_path(path: &str) -> GitResult<&str> {
    let path = path.trim();
    let parsed = Path::new(path);
    if path.is_empty()
        || parsed.is_absolute()
        || parsed
            .components()
            .any(|component| matches!(component, Component::ParentDir | Component::RootDir))
    {
        return Err(GitError::Invalid("文件路径必须位于仓库内".into()));
    }
    Ok(path)
}

fn safe_worktree_path(repo: &Path, path: &str) -> GitResult<PathBuf> {
    Ok(repo.join(validated_path(path)?))
}

fn remove_worktree_path(path: &Path) -> GitResult<()> {
    let result = if path.is_dir() {
        std::fs::remove_dir_all(path)
    } else {
        std::fs::remove_file(path)
    };
    result.map_err(|error| GitError::Io(format!("无法删除 {}：{error}", path.display())))
}

fn validate_new_ref<'a>(repo: &Path, value: &'a str, branch: bool) -> GitResult<&'a str> {
    let value = if branch {
        validate_branch_name(value)?
    } else {
        validate_revision(value)?
    };
    let ref_arg = if branch {
        value.to_owned()
    } else {
        format!("refs/tags/{value}")
    };
    let mut args = vec!["check-ref-format"];
    if branch {
        args.push("--branch");
    }
    args.push(&ref_arg);
    super::command::run(repo, &args)?;
    Ok(value)
}
