use std::path::Path;

use serde::Serialize;

use super::command::{validate_revision, GitError, GitResult};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitSummary {
    pub hash: String,
    pub parents: Vec<String>,
    pub author_name: String,
    pub author_email: String,
    pub authored_at: String,
    pub refs: Vec<String>,
    pub subject: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitDetails {
    pub summary: CommitSummary,
    pub body: String,
    pub files: Vec<CommitFile>,
    pub containing_branches: Vec<ContainingBranch>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitFile {
    pub status: String,
    pub path: String,
    pub original_path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContainingBranch {
    pub name: String,
    pub full_name: String,
    pub current: bool,
    pub remote: bool,
}

pub fn load_log(repo: &Path, limit: usize, skip: usize) -> GitResult<Vec<CommitSummary>> {
    load_log_for(repo, None, limit, skip)
}

pub fn load_log_for(
    repo: &Path,
    reference: Option<&str>,
    limit: usize,
    skip: usize,
) -> GitResult<Vec<CommitSummary>> {
    let limit = limit.clamp(1, 5_000);
    let format = "%H%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%D%x1f%s%x1e";
    let max_count = format!("--max-count={limit}");
    let skip_count = format!("--skip={skip}");
    let format_arg = format!("--format={format}");
    let mut args = vec!["log"];
    if let Some(reference) = reference {
        args.push(validate_revision(reference)?);
    } else {
        args.push("--all");
    }
    args.extend([
        "--date-order",
        "--decorate=short",
        &max_count,
        &skip_count,
        &format_arg,
    ]);
    let output = super::command::run_allow_failure(repo, &args)?;

    if !output.stderr.trim().is_empty() && output.stdout.is_empty() {
        return Err(GitError::Git(output.stderr));
    }

    Ok(output
        .stdout
        .split('\x1e')
        .filter_map(|record| {
            let record = record.trim_start_matches(['\n', '\r']);
            if record.is_empty() {
                return None;
            }
            let fields: Vec<_> = record.split('\x1f').collect();
            if fields.len() < 7 {
                return None;
            }
            Some(CommitSummary {
                hash: fields[0].to_owned(),
                parents: fields[1]
                    .split_whitespace()
                    .map(ToOwned::to_owned)
                    .collect(),
                author_name: fields[2].to_owned(),
                author_email: fields[3].to_owned(),
                authored_at: fields[4].to_owned(),
                refs: parse_refs(fields[5]),
                subject: fields[6..].join("\x1f"),
            })
        })
        .collect())
}

pub fn get_commit_details(repo: &Path, hash: &str) -> GitResult<CommitDetails> {
    let hash = validate_revision(hash)?;
    let format = "%H%x00%P%x00%an%x00%ae%x00%aI%x00%D%x00%s%x00%B";
    let format_arg = format!("--format={format}");
    let output = super::command::run(
        repo,
        &["show", "-s", "--decorate=short", &format_arg, hash, "--"],
    )?;
    let fields: Vec<_> = output.stdout.split('\0').collect();
    if fields.len() < 8 {
        return Err(GitError::Invalid("无法解析提交信息".into()));
    }

    let summary = CommitSummary {
        hash: fields[0].trim().to_owned(),
        parents: fields[1]
            .split_whitespace()
            .map(ToOwned::to_owned)
            .collect(),
        author_name: fields[2].to_owned(),
        author_email: fields[3].to_owned(),
        authored_at: fields[4].to_owned(),
        refs: parse_refs(fields[5]),
        subject: fields[6].to_owned(),
    };
    let body = fields[7].trim_end().to_owned();

    let files_output = super::command::run(
        repo,
        &[
            "show",
            "--format=",
            "--diff-merges=first-parent",
            "--name-status",
            "--find-renames",
            "-z",
            hash,
        ],
    )?;
    let branches_output = super::command::run(
        repo,
        &[
            "for-each-ref",
            &format!("--contains={hash}"),
            "--format=%(refname)%1f%(refname:short)%1f%(HEAD)",
            "refs/heads",
            "refs/remotes",
        ],
    )?;
    let mut containing_branches: Vec<_> = branches_output
        .stdout
        .lines()
        .filter_map(|line| {
            let fields: Vec<_> = line.split('\x1f').collect();
            if fields.len() < 3 || fields[0].ends_with("/HEAD") {
                return None;
            }
            Some(ContainingBranch {
                full_name: fields[0].to_owned(),
                name: fields[1].to_owned(),
                current: fields[2] == "*",
                remote: fields[0].starts_with("refs/remotes/"),
            })
        })
        .collect();
    containing_branches.sort_by(|left, right| {
        right
            .current
            .cmp(&left.current)
            .then(left.remote.cmp(&right.remote))
            .then(left.name.cmp(&right.name))
    });

    Ok(CommitDetails {
        summary,
        body,
        files: parse_name_status(&files_output.stdout),
        containing_branches,
    })
}

pub fn get_file_history(repo: &Path, path: &str, limit: usize) -> GitResult<Vec<CommitSummary>> {
    get_file_history_for(repo, path, None, limit)
}

pub fn get_file_history_for(
    repo: &Path,
    path: &str,
    reference: Option<&str>,
    limit: usize,
) -> GitResult<Vec<CommitSummary>> {
    if path.is_empty() || path.starts_with('-') {
        return Err(GitError::Invalid("文件路径无效".into()));
    }
    let limit = limit.clamp(1, 1_000);
    let max_count = format!("--max-count={limit}");
    let format = "%H%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%D%x1f%s%x1e";
    let format_arg = format!("--format={format}");
    let mut args = vec!["log", "--follow", "--date-order", "--decorate=short"];
    if let Some(reference) = reference {
        args.push(validate_revision(reference)?);
    }
    args.extend([&max_count, &format_arg, "--", path]);
    let output = super::command::run(repo, &args)?;

    Ok(output
        .stdout
        .split('\x1e')
        .filter_map(|record| {
            let record = record.trim_start_matches(['\n', '\r']);
            if record.is_empty() {
                return None;
            }
            let fields: Vec<_> = record.split('\x1f').collect();
            (fields.len() >= 7).then(|| CommitSummary {
                hash: fields[0].to_owned(),
                parents: fields[1]
                    .split_whitespace()
                    .map(ToOwned::to_owned)
                    .collect(),
                author_name: fields[2].to_owned(),
                author_email: fields[3].to_owned(),
                authored_at: fields[4].to_owned(),
                refs: parse_refs(fields[5]),
                subject: fields[6..].join("\x1f"),
            })
        })
        .collect())
}

fn parse_refs(value: &str) -> Vec<String> {
    value
        .split(',')
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .map(|part| {
            part.replace("HEAD -> ", "")
                .replace("tag: ", "")
                .trim()
                .to_owned()
        })
        .collect()
}

fn parse_name_status(input: &str) -> Vec<CommitFile> {
    let mut tokens = input.split('\0').filter(|token| !token.is_empty());
    let mut files = Vec::new();
    while let Some(status) = tokens.next() {
        let status = status.trim();
        if status.is_empty() {
            continue;
        }
        let Some(first_path) = tokens.next() else {
            break;
        };
        if status.starts_with('R') || status.starts_with('C') {
            let Some(new_path) = tokens.next() else {
                break;
            };
            files.push(CommitFile {
                status: status.chars().next().unwrap_or('M').to_string(),
                path: new_path.to_owned(),
                original_path: Some(first_path.to_owned()),
            });
        } else {
            files.push(CommitFile {
                status: status.chars().next().unwrap_or('M').to_string(),
                path: first_path.to_owned(),
                original_path: None,
            });
        }
    }
    files
}
