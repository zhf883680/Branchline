use std::fs;
use std::path::Path;
use std::process::Command;

use rebased_rust::git::repository::{clone_repository, list_repository_files, open_repository};
use tempfile::TempDir;

fn git(repo: &Path, args: &[&str]) {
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
}

fn sample_repository() -> TempDir {
    let temp = TempDir::new().expect("temp dir");
    git(temp.path(), &["init", "-b", "main"]);
    git(temp.path(), &["config", "user.name", "测试用户"]);
    git(temp.path(), &["config", "user.email", "test@example.com"]);
    fs::write(temp.path().join("readme.txt"), "第一行\n").expect("write readme");
    git(temp.path(), &["add", "readme.txt"]);
    git(temp.path(), &["commit", "-m", "初始提交"]);
    git(temp.path(), &["branch", "feature"]);
    fs::write(temp.path().join("readme.txt"), "第一行\n第二行\n").expect("update readme");
    fs::write(temp.path().join("新文件.txt"), "未跟踪内容\n").expect("write untracked");
    temp
}

#[test]
fn opens_a_repository_and_reads_branch_and_status() {
    let temp = sample_repository();

    let snapshot = open_repository(temp.path()).expect("repository snapshot");

    assert_eq!(
        snapshot.name,
        temp.path().file_name().unwrap().to_string_lossy()
    );
    assert_eq!(snapshot.current_branch.as_deref(), Some("main"));
    assert!(!snapshot.detached);
    assert_eq!(snapshot.branches.len(), 2);
    assert!(snapshot
        .status
        .iter()
        .any(|item| item.path == "readme.txt" && item.unstaged));
    assert!(snapshot
        .status
        .iter()
        .any(|item| item.path == "新文件.txt" && item.untracked));
}

#[test]
fn clones_a_repository_into_the_selected_directory() {
    let source = sample_repository();
    let destination = TempDir::new().unwrap();

    let source_path = source.path().to_string_lossy();
    let cloned = clone_repository(&source_path, destination.path(), Some("克隆仓库"))
        .expect("clone repository");

    assert_eq!(
        cloned,
        destination.path().join("克隆仓库").canonicalize().unwrap()
    );
    assert_eq!(
        open_repository(&cloned).unwrap().current_branch.as_deref(),
        Some("main")
    );
}

#[test]
fn lists_tracked_and_untracked_repository_files() {
    let temp = sample_repository();

    let files = list_repository_files(temp.path()).expect("repository files");

    assert!(files.contains(&"README.md".to_string()) || files.contains(&"readme.txt".to_string()));
    assert!(files.contains(&"新文件.txt".to_string()));
}
