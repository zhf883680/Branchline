use std::path::{Component, Path, PathBuf};

use serde::Serialize;

use super::command::{validate_branch_name, validate_revision, GitError, GitResult};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepositorySnapshot {
    pub root: String,
    pub name: String,
    pub current_branch: Option<String>,
    pub detached: bool,
    pub head: Option<String>,
    pub operation: Option<String>,
    pub branches: Vec<BranchInfo>,
    pub tags: Vec<TagInfo>,
    pub remotes: Vec<RemoteInfo>,
    pub stashes: Vec<StashInfo>,
    pub status: Vec<StatusEntry>,
    pub ahead: u32,
    pub behind: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BranchInfo {
    pub name: String,
    pub full_name: String,
    pub hash: String,
    pub current: bool,
    pub remote: bool,
    pub upstream: Option<String>,
    pub ahead: u32,
    pub behind: u32,
    pub subject: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TagInfo {
    pub name: String,
    pub hash: String,
    pub subject: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteInfo {
    pub name: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StashInfo {
    pub reference: String,
    pub hash: String,
    pub date: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StatusEntry {
    pub path: String,
    pub original_path: Option<String>,
    pub index_status: String,
    pub worktree_status: String,
    pub staged: bool,
    pub unstaged: bool,
    pub untracked: bool,
    pub conflict: bool,
}

pub fn open_repository(path: &Path) -> GitResult<RepositorySnapshot> {
    let metadata = std::fs::metadata(path)
        .map_err(|error| GitError::Invalid(format!("无法访问仓库目录：{error}")))?;
    if !metadata.is_dir() {
        return Err(GitError::Invalid("所选目录不是 Git 仓库".into()));
    }

    let root_text = super::command::run(path, &["rev-parse", "--show-toplevel"])?;
    let root = PathBuf::from(root_text.stdout.trim());
    if !root.is_dir() {
        return Err(GitError::Invalid("所选目录不是 Git 仓库".into()));
    }

    let current_branch =
        super::command::run_allow_failure(&root, &["symbolic-ref", "--quiet", "--short", "HEAD"])
            .ok()
            .map(|output| output.stdout.trim().to_owned())
            .filter(|value| !value.is_empty());

    let head = super::command::run_allow_failure(&root, &["rev-parse", "--verify", "HEAD"])
        .ok()
        .map(|output| output.stdout.trim().to_owned())
        .filter(|value| !value.is_empty());

    let status = parse_status(
        &super::command::run(&root, &["status", "--porcelain=v2", "--branch", "-z"])?.stdout,
    );
    let branches = read_branches(&root)?;
    let tags = read_tags(&root)?;
    let remotes = read_remotes(&root)?;
    let stashes = read_stashes(&root)?;
    let (ahead, behind) = read_ahead_behind(&root);
    let name = root
        .file_name()
        .map(|value| value.to_string_lossy().into_owned())
        .unwrap_or_else(|| root.to_string_lossy().into_owned());

    Ok(RepositorySnapshot {
        root: root.to_string_lossy().into_owned(),
        name,
        current_branch: current_branch.clone(),
        detached: current_branch.is_none() && head.is_some(),
        head,
        operation: detect_operation(&root),
        branches,
        tags,
        remotes,
        stashes,
        status,
        ahead,
        behind,
    })
}

fn read_branches(root: &Path) -> GitResult<Vec<BranchInfo>> {
    let format = "%(refname)%1f%(refname:short)%1f%(objectname)%1f%(HEAD)%1f%(upstream:short)%1f%(upstream:track)%1f%(committerdate:iso-strict)%1f%(subject)";
    let output = super::command::run(
        root,
        &[
            "for-each-ref",
            "--sort=-committerdate",
            &format!("--format={format}"),
            "refs/heads",
            "refs/remotes",
        ],
    )?;

    Ok(output
        .stdout
        .lines()
        .filter_map(|line| {
            let fields: Vec<_> = line.split('\x1f').collect();
            if fields.len() < 8 || fields[0].ends_with("/HEAD") {
                return None;
            }
            let (ahead, behind) = parse_track(fields[5]);
            Some(BranchInfo {
                full_name: fields[0].to_owned(),
                name: fields[1].to_owned(),
                hash: fields[2].to_owned(),
                current: fields[3] == "*",
                remote: fields[0].starts_with("refs/remotes/"),
                upstream: (!fields[4].is_empty()).then(|| fields[4].to_owned()),
                ahead,
                behind,
                subject: fields[7..].join("\x1f"),
            })
        })
        .collect())
}

fn read_tags(root: &Path) -> GitResult<Vec<TagInfo>> {
    let format = "%(refname:short)%1f%(objectname)%1f%(subject)";
    let output = super::command::run(
        root,
        &[
            "for-each-ref",
            "--sort=-creatordate",
            &format!("--format={format}"),
            "refs/tags",
        ],
    )?;
    Ok(output
        .stdout
        .lines()
        .filter_map(|line| {
            let mut fields = line.splitn(3, '\x1f');
            Some(TagInfo {
                name: fields.next()?.to_owned(),
                hash: fields.next()?.to_owned(),
                subject: fields.next().unwrap_or_default().to_owned(),
            })
        })
        .collect())
}

fn read_remotes(root: &Path) -> GitResult<Vec<RemoteInfo>> {
    let output = super::command::run(root, &["remote", "-v"])?;
    let mut remotes = Vec::new();
    for line in output.stdout.lines() {
        let fields: Vec<_> = line.split_whitespace().collect();
        if fields.len() >= 3
            && fields[2] == "(fetch)"
            && !remotes
                .iter()
                .any(|remote: &RemoteInfo| remote.name == fields[0])
        {
            remotes.push(RemoteInfo {
                name: fields[0].to_owned(),
                url: fields[1].to_owned(),
            });
        }
    }
    Ok(remotes)
}

fn read_stashes(root: &Path) -> GitResult<Vec<StashInfo>> {
    let output = super::command::run_allow_failure(
        root,
        &["stash", "list", "--format=%gd%x1f%H%x1f%aI%x1f%gs"],
    )?;
    Ok(output
        .stdout
        .lines()
        .filter_map(|line| {
            let fields: Vec<_> = line.splitn(4, '\x1f').collect();
            (fields.len() == 4).then(|| StashInfo {
                reference: fields[0].to_owned(),
                hash: fields[1].to_owned(),
                date: fields[2].to_owned(),
                message: fields[3].to_owned(),
            })
        })
        .collect())
}

fn read_ahead_behind(root: &Path) -> (u32, u32) {
    let output = super::command::run_allow_failure(
        root,
        &["rev-list", "--left-right", "--count", "HEAD...@{upstream}"],
    );
    let Ok(output) = output else {
        return (0, 0);
    };
    let mut parts = output.stdout.split_whitespace();
    (
        parts.next().and_then(|v| v.parse().ok()).unwrap_or(0),
        parts.next().and_then(|v| v.parse().ok()).unwrap_or(0),
    )
}

fn parse_track(value: &str) -> (u32, u32) {
    let value = value.trim_matches(|ch| ch == '[' || ch == ']');
    if value.is_empty() || value == "gone" {
        return (0, 0);
    }
    (
        extract_track_number(value, "ahead"),
        extract_track_number(value, "behind"),
    )
}

fn extract_track_number(value: &str, label: &str) -> u32 {
    value
        .split(',')
        .find_map(|part| {
            let mut words = part.split_whitespace();
            (words.next() == Some(label))
                .then(|| words.next())
                .flatten()
                .and_then(|number| number.parse().ok())
        })
        .unwrap_or(0)
}

pub(crate) fn parse_status(input: &str) -> Vec<StatusEntry> {
    let mut entries = Vec::new();
    let mut records = input
        .split('\0')
        .filter(|record| !record.is_empty())
        .peekable();

    while let Some(record) = records.next() {
        let kind = record.as_bytes().first().copied();
        match kind {
            Some(b'1') => {
                let fields: Vec<_> = record.splitn(9, ' ').collect();
                if fields.len() != 9 {
                    continue;
                }
                entries.push(status_from_xy(fields[1], fields[8], None));
            }
            Some(b'2') => {
                let fields: Vec<_> = record.splitn(10, ' ').collect();
                if fields.len() != 10 {
                    continue;
                }
                let original = records.next().map(ToOwned::to_owned);
                entries.push(status_from_xy(fields[1], fields[9], original));
            }
            Some(b'u') => {
                let fields: Vec<_> = record.splitn(11, ' ').collect();
                if fields.len() != 11 {
                    continue;
                }
                entries.push(StatusEntry {
                    path: fields[10].to_owned(),
                    original_path: None,
                    index_status: fields[1].chars().next().unwrap_or('U').to_string(),
                    worktree_status: fields[1].chars().nth(1).unwrap_or('U').to_string(),
                    staged: false,
                    unstaged: true,
                    untracked: false,
                    conflict: true,
                });
            }
            Some(b'?') => {
                entries.push(StatusEntry {
                    path: record[2..].to_owned(),
                    original_path: None,
                    index_status: "?".into(),
                    worktree_status: "?".into(),
                    staged: false,
                    unstaged: true,
                    untracked: true,
                    conflict: false,
                });
            }
            _ => {}
        }
    }
    entries
}

fn status_from_xy(xy: &str, path: &str, original_path: Option<String>) -> StatusEntry {
    let index = xy.chars().next().unwrap_or('.');
    let worktree = xy.chars().nth(1).unwrap_or('.');
    StatusEntry {
        path: path.to_owned(),
        original_path,
        index_status: index.to_string(),
        worktree_status: worktree.to_string(),
        staged: index != '.' && index != '?' && index != ' ',
        unstaged: worktree != '.' && worktree != ' ',
        untracked: false,
        conflict: false,
    }
}

fn detect_operation(root: &Path) -> Option<String> {
    let git_dir = super::command::run(root, &["rev-parse", "--git-dir"])
        .ok()
        .map(|output| {
            let path = PathBuf::from(output.stdout.trim());
            if path.is_absolute() {
                path
            } else {
                root.join(path)
            }
        })?;

    [
        ("MERGE_HEAD", "merge"),
        ("rebase-merge", "rebase"),
        ("rebase-apply", "rebase"),
        ("CHERRY_PICK_HEAD", "cherry-pick"),
        ("REVERT_HEAD", "revert"),
        ("BISECT_LOG", "bisect"),
    ]
    .into_iter()
    .find_map(|(name, operation)| git_dir.join(name).exists().then(|| operation.to_owned()))
}

pub fn validate_open_path(path: &Path) -> GitResult<PathBuf> {
    let root = super::command::run(path, &["rev-parse", "--show-toplevel"])?;
    let root = PathBuf::from(root.stdout.trim());
    if root.is_dir() {
        Ok(root)
    } else {
        Err(GitError::Invalid("所选目录不是 Git 仓库".into()))
    }
}

pub fn checkout_branch(root: &Path, branch: &str) -> GitResult<()> {
    let branch = validate_branch_name(branch)?;
    super::command::run(root, &["switch", "--", branch])?;
    Ok(())
}

pub fn clone_repository(remote: &str, parent: &Path, name: Option<&str>) -> GitResult<PathBuf> {
    let remote = remote.trim();
    if remote.is_empty() || remote.starts_with('-') {
        return Err(GitError::Invalid("仓库地址不能为空或以 - 开头".into()));
    }
    let metadata = std::fs::metadata(parent)
        .map_err(|error| GitError::Invalid(format!("无法访问目标目录：{error}")))?;
    if !metadata.is_dir() {
        return Err(GitError::Invalid("克隆目标必须是目录".into()));
    }

    let name = name
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .map(ToOwned::to_owned)
        .unwrap_or_else(|| repository_name_from_remote(remote));
    let name_path = Path::new(&name);
    if name_path.is_absolute()
        || name_path
            .components()
            .any(|component| !matches!(component, Component::Normal(_)))
    {
        return Err(GitError::Invalid("仓库目录名无效".into()));
    }

    let output = super::command::command(parent)
        .args(["clone", "--", remote, &name])
        .output()
        .map_err(|error| GitError::Io(error.to_string()))?;
    if !output.status.success() {
        let message = String::from_utf8_lossy(&output.stderr).trim().to_owned();
        return Err(GitError::Git(if message.is_empty() {
            "克隆仓库失败".into()
        } else {
            message
        }));
    }
    Ok(parent.join(name))
}

pub fn list_repository_files(root: &Path) -> GitResult<Vec<String>> {
    let output = super::command::run(
        root,
        &[
            "ls-files",
            "-z",
            "--cached",
            "--others",
            "--exclude-standard",
        ],
    )?;
    let mut files: Vec<_> = output
        .stdout
        .split('\0')
        .filter(|path| !path.is_empty())
        .map(ToOwned::to_owned)
        .collect();
    files.sort();
    files.dedup();
    Ok(files)
}

fn repository_name_from_remote(remote: &str) -> String {
    let trimmed = remote.trim_end_matches(['/', '\\']);
    let last = trimmed
        .rsplit(['/', ':', '\\'])
        .next()
        .unwrap_or("repository")
        .trim_end_matches(".git");
    if last.is_empty() {
        "repository".into()
    } else {
        last.to_owned()
    }
}

pub fn create_branch(root: &Path, name: &str, checkout: bool) -> GitResult<()> {
    let name = validate_revision(name)?;
    if checkout {
        super::command::run(root, &["switch", "-c", name])?;
    } else {
        super::command::run(root, &["branch", name])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::repository_name_from_remote;

    #[test]
    fn derives_repository_names_from_windows_and_network_paths() {
        assert_eq!(
            repository_name_from_remote(r"C:\work\example.git"),
            "example"
        );
        assert_eq!(
            repository_name_from_remote(r"\\server\share\example.git"),
            "example"
        );
        assert_eq!(
            repository_name_from_remote(r"C:\work\example.git\"),
            "example"
        );
    }
}
