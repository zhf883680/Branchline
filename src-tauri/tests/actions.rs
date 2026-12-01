use std::fs;
use std::path::Path;
use std::process::Command;

use rebased_rust::git::actions::{execute_action, GitAction};
use rebased_rust::git::repository::open_repository;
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

fn repository() -> TempDir {
    let temp = TempDir::new().expect("temp dir");
    git(temp.path(), &["init", "-b", "main"]);
    git(temp.path(), &["config", "user.name", "测试用户"]);
    git(temp.path(), &["config", "user.email", "test@example.com"]);
    fs::write(temp.path().join("readme.txt"), "初始内容\n").unwrap();
    git(temp.path(), &["add", "."]);
    git(temp.path(), &["commit", "-m", "初始提交"]);
    temp
}

#[test]
fn stages_and_commits_working_tree_changes() {
    let temp = repository();
    fs::write(temp.path().join("readme.txt"), "修改内容\n").unwrap();

    execute_action(
        temp.path(),
        GitAction::Stage {
            paths: vec!["readme.txt".into()],
        },
    )
    .expect("stage");
    execute_action(
        temp.path(),
        GitAction::Commit {
            message: "第二次提交".into(),
            amend: false,
        },
    )
    .expect("commit");

    assert_eq!(
        git(temp.path(), &["log", "-1", "--format=%s"]),
        "第二次提交"
    );
    assert!(open_repository(temp.path()).unwrap().status.is_empty());
}

#[test]
fn creates_and_switches_branches_and_tags() {
    let temp = repository();

    execute_action(
        temp.path(),
        GitAction::CreateBranch {
            name: "功能/中文分支".into(),
            checkout: true,
        },
    )
    .expect("create branch");
    execute_action(
        temp.path(),
        GitAction::CreateTag {
            name: "v1.0.0".into(),
            message: Some("首个版本".into()),
        },
    )
    .expect("create tag");

    let snapshot = open_repository(temp.path()).unwrap();
    assert_eq!(snapshot.current_branch.as_deref(), Some("功能/中文分支"));
    assert!(snapshot.tags.iter().any(|tag| tag.name == "v1.0.0"));
}

#[test]
fn saves_and_restores_stash() {
    let temp = repository();
    fs::write(temp.path().join("readme.txt"), "暂存修改\n").unwrap();

    execute_action(
        temp.path(),
        GitAction::StashSave {
            message: Some("测试 stash".into()),
        },
    )
    .expect("stash save");
    let stashed = open_repository(temp.path()).unwrap();
    assert!(stashed.status.is_empty());
    assert_eq!(stashed.stashes.len(), 1);
    assert!(stashed.stashes[0].message.contains("测试 stash"));
    execute_action(temp.path(), GitAction::StashPop { index: None }).expect("stash pop");

    assert!(open_repository(temp.path())
        .unwrap()
        .status
        .iter()
        .any(|item| item.path == "readme.txt"));
}

#[test]
fn checks_out_a_remote_branch_as_a_local_tracking_branch() {
    let source = repository();
    git(source.path(), &["switch", "-c", "feature"]);
    fs::write(source.path().join("feature.txt"), "功能\n").unwrap();
    git(source.path(), &["add", "."]);
    git(source.path(), &["commit", "-m", "功能提交"]);

    let root = TempDir::new().unwrap();
    let bare = root.path().join("remote.git");
    let work = root.path().join("work");
    let bare_text = bare.to_string_lossy().to_string();
    let work_text = work.to_string_lossy().to_string();
    let source_text = source.path().to_string_lossy().to_string();
    git(root.path(), &["clone", "--bare", &source_text, &bare_text]);
    git(&bare, &["symbolic-ref", "HEAD", "refs/heads/main"]);
    git(root.path(), &["clone", &bare_text, &work_text]);

    execute_action(
        &work,
        GitAction::Checkout {
            reference: "origin/feature".into(),
        },
    )
    .expect("checkout remote branch");

    let snapshot = open_repository(&work).unwrap();
    assert_eq!(snapshot.current_branch.as_deref(), Some("feature"));
    assert!(snapshot
        .branches
        .iter()
        .any(|branch| branch.current && !branch.remote));
}

#[test]
fn deletes_a_branch_from_the_selected_remote() {
    let source = repository();
    git(source.path(), &["switch", "-c", "feature"]);
    let root = TempDir::new().unwrap();
    let bare = root.path().join("remote.git");
    let work = root.path().join("work");
    let bare_text = bare.to_string_lossy().to_string();
    let work_text = work.to_string_lossy().to_string();
    let source_text = source.path().to_string_lossy().to_string();
    git(root.path(), &["clone", "--bare", &source_text, &bare_text]);
    git(&bare, &["symbolic-ref", "HEAD", "refs/heads/main"]);
    git(root.path(), &["clone", &bare_text, &work_text]);

    execute_action(
        &work,
        GitAction::DeleteRemoteBranch {
            remote: "origin".into(),
            branch: "feature".into(),
        },
    )
    .expect("delete remote branch");

    assert_eq!(git(&bare, &["branch", "--list", "feature"]), "");
}

#[test]
fn creates_a_worktree_for_another_local_branch() {
    let source = repository();
    git(source.path(), &["branch", "feature"]);
    let worktrees = TempDir::new().unwrap();
    let worktree = worktrees.path().join("feature-worktree");

    execute_action(
        source.path(),
        GitAction::CreateWorktree {
            path: worktree.to_string_lossy().into_owned(),
            branch: "feature".into(),
            new_branch: None,
        },
    )
    .expect("create worktree");

    let snapshot = open_repository(&worktree).unwrap();
    assert_eq!(snapshot.current_branch.as_deref(), Some("feature"));
}

#[test]
fn creates_a_worktree_with_a_new_branch_from_the_current_branch() {
    let source = repository();
    let worktrees = TempDir::new().unwrap();
    let worktree = worktrees.path().join("new-branch-worktree");

    execute_action(
        source.path(),
        GitAction::CreateWorktree {
            path: worktree.to_string_lossy().into_owned(),
            branch: "main".into(),
            new_branch: Some("worktree/main-work".into()),
        },
    )
    .expect("create worktree");

    let snapshot = open_repository(&worktree).unwrap();
    assert_eq!(
        snapshot.current_branch.as_deref(),
        Some("worktree/main-work")
    );
}

#[test]
fn deserializes_the_camel_case_frontend_action_contract() {
    let action: GitAction = serde_json::from_str(
        r#"{"type":"push","remote":"origin","branch":"main","setUpstream":true,"forceWithLease":false}"#,
    )
    .expect("frontend action");

    match action {
        GitAction::Push {
            remote,
            branch,
            set_upstream,
            force_with_lease,
        } => {
            assert_eq!(remote.as_deref(), Some("origin"));
            assert_eq!(branch.as_deref(), Some("main"));
            assert!(set_upstream);
            assert!(!force_with_lease);
        }
        _ => panic!("unexpected action"),
    }
}

#[test]
fn deserializes_the_worktree_frontend_action() {
    let action: GitAction = serde_json::from_str(
        r#"{"type":"createWorktree","path":"/tmp/worktree","branch":"main","newBranch":"worktree/main"}"#,
    )
    .expect("worktree action");

    match action {
        GitAction::CreateWorktree {
            path,
            branch,
            new_branch,
        } => {
            assert_eq!(path, "/tmp/worktree");
            assert_eq!(branch, "main");
            assert_eq!(new_branch.as_deref(), Some("worktree/main"));
        }
        _ => panic!("unexpected action"),
    }
}
