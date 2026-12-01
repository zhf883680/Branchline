use std::fs;
use std::path::Path;
use std::process::Command;

use rebased_rust::git::diff::{get_commit_diff, get_worktree_diff};
use rebased_rust::git::log::{
    get_commit_details, get_file_history, get_file_history_for, load_log, load_log_for,
};
use tempfile::TempDir;

fn git(repo: &Path, args: &[&str]) -> String {
    let output = Command::new("git")
        .arg("-C")
        .arg(repo)
        .args(args)
        .output()
        .expect("git should run");
    assert!(
        output.status.success(),
        "git {:?} failed: {}",
        args,
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8_lossy(&output.stdout).trim().to_owned()
}

fn setup() -> (TempDir, String) {
    let temp = TempDir::new().expect("temp dir");
    git(temp.path(), &["init", "-b", "main"]);
    git(temp.path(), &["config", "user.name", "测试用户"]);
    git(temp.path(), &["config", "user.email", "test@example.com"]);
    fs::write(temp.path().join("shared.txt"), "共同内容\n").unwrap();
    git(temp.path(), &["add", "."]);
    git(temp.path(), &["commit", "-m", "初始提交"]);

    git(temp.path(), &["switch", "-c", "feature"]);
    fs::write(temp.path().join("feature.txt"), "功能内容\n").unwrap();
    git(temp.path(), &["add", "."]);
    git(temp.path(), &["commit", "-m", "增加功能"]);

    git(temp.path(), &["switch", "main"]);
    fs::write(temp.path().join("shared.txt"), "共同内容\n主分支修改\n").unwrap();
    git(temp.path(), &["add", "."]);
    git(temp.path(), &["commit", "-m", "主分支修改"]);
    git(
        temp.path(),
        &["merge", "--no-ff", "feature", "-m", "合并功能分支"],
    );
    let head = git(temp.path(), &["rev-parse", "HEAD"]);
    (temp, head)
}

#[test]
fn loads_topological_log_with_parents_and_refs() {
    let (temp, _) = setup();

    let commits = load_log(temp.path(), 50, 0).expect("load log");

    assert_eq!(commits.len(), 4);
    assert_eq!(commits[0].subject, "合并功能分支");
    assert_eq!(commits[0].parents.len(), 2);
    assert!(commits.iter().any(|commit| commit.subject == "增加功能"));
    assert!(commits[0]
        .refs
        .iter()
        .any(|reference| reference.contains("main")));
}

#[test]
fn limits_history_to_the_selected_branch_without_changing_the_worktree() {
    let (temp, _) = setup();
    let current_before = git(temp.path(), &["branch", "--show-current"]);

    let commits = load_log_for(temp.path(), Some("feature"), 50, 0).expect("load branch history");

    assert_eq!(commits.len(), 2);
    assert!(commits.iter().any(|commit| commit.subject == "增加功能"));
    assert!(!commits.iter().any(|commit| commit.subject == "主分支修改"));
    assert_eq!(
        git(temp.path(), &["branch", "--show-current"]),
        current_before
    );
}

#[test]
fn reads_commit_details_and_changed_files() {
    let (temp, head) = setup();

    let details = get_commit_details(temp.path(), &head).expect("commit details");

    assert_eq!(details.summary.subject, "合并功能分支");
    assert_eq!(details.files.len(), 1);
    assert_eq!(details.files[0].path, "feature.txt");
}

#[test]
fn finds_the_branches_that_contain_a_commit() {
    let (temp, _) = setup();
    let feature_hash = git(temp.path(), &["rev-parse", "feature"]);

    let details = get_commit_details(temp.path(), &feature_hash).expect("commit details");

    assert!(details
        .containing_branches
        .iter()
        .any(|branch| branch.name == "main" && branch.current));
    assert!(details
        .containing_branches
        .iter()
        .any(|branch| branch.name == "feature" && !branch.current));
}

#[test]
fn lists_the_commits_that_changed_a_selected_file() {
    let (temp, _) = setup();

    let history = get_file_history(temp.path(), "shared.txt", 20).expect("file history");

    assert_eq!(history.len(), 2);
    assert_eq!(history[0].subject, "主分支修改");
    assert_eq!(history[1].subject, "初始提交");
}

#[test]
fn limits_file_history_to_the_selected_branch() {
    let (temp, _) = setup();

    let history =
        get_file_history_for(temp.path(), "shared.txt", Some("feature"), 20).expect("file history");

    assert_eq!(history.len(), 1);
    assert_eq!(history[0].subject, "初始提交");
}

#[test]
fn shows_commit_and_worktree_diffs() {
    let (temp, _) = setup();
    fs::write(temp.path().join("shared.txt"), "工作区修改\n").unwrap();

    let commit = git(temp.path(), &["rev-parse", "HEAD~1"]);
    let commit_diff =
        get_commit_diff(temp.path(), &commit, Some("shared.txt")).expect("commit diff");
    let worktree_diff = get_worktree_diff(temp.path(), "shared.txt", false).expect("worktree diff");

    assert!(commit_diff.text.contains("主分支修改"));
    assert!(worktree_diff.text.contains("工作区修改"));
}

#[test]
fn shows_an_untracked_file_as_a_worktree_diff() {
    let (temp, _) = setup();
    fs::write(temp.path().join("untracked.txt"), "未跟踪内容\n").unwrap();

    let diff = get_worktree_diff(temp.path(), "untracked.txt", false).expect("untracked diff");

    assert!(!diff.binary);
    assert!(diff.text.contains("+未跟踪内容"));
}
