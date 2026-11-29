import { execFileSync } from "node:child_process"

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"

import { join } from "node:path"

import { tmpdir } from "node:os"

function git(repo, args) {
  return execFileSync("git", ["-C", repo, ...args], {
    encoding: "utf8",

    stdio: ["ignore", "pipe", "ignore"],
  }).trim()
}

function formatVersion(pullRequest, commits) {
  if (!Number.isInteger(pullRequest) || pullRequest < 1) {
    throw new Error("PR number must be positive.")
  }

  if (!Number.isInteger(commits) || commits < 1) {
    throw new Error("Commit count must be positive.")
  }

  return `1.${pullRequest}.${commits}`
}

function versionFromEvent(path) {
  if (!path) return null

  try {
    const event = JSON.parse(readFileSync(path, "utf8"))

    if (!event.pull_request) return null

    return formatVersion(
      Number(event.pull_request.number),

      Number(event.pull_request.commits),
    )
  } catch {
    return null
  }
}

function versionFromMergeCommit(repo) {
  try {
    const subject = git(repo, ["log", "-1", "--pretty=%s"])

    const match = /Merge pull request #(\d+)/.exec(subject)

    if (!match) return null

    const commits = Number(git(repo, ["rev-list", "--count", "HEAD^1..HEAD^2"]))

    return formatVersion(Number(match[1]), commits)
  } catch {
    return null
  }
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected '${expected}', got '${actual}'.`)
  }
}

function selfTest() {
  assertEqual(formatVersion(31, 3), "1.31.3", "format")

  const eventDir = mkdtempSync(join(tmpdir(), "frontend-version-event-"))

  const eventPath = join(eventDir, "event.json")

  writeFileSync(
    eventPath,

    JSON.stringify({ pull_request: { number: 31, commits: 3 } }),
  )

  try {
    assertEqual(versionFromEvent(eventPath), "1.31.3", "event")
  } finally {
    rmSync(eventDir, { recursive: true, force: true })
  }

  const repo = mkdtempSync(join(tmpdir(), "frontend-version-repo-"))

  try {
    git(repo, ["init", "-q"])

    git(repo, ["config", "user.email", "version-test@example.invalid"])

    git(repo, ["config", "user.name", "version-test"])

    const base = git(repo, ["symbolic-ref", "--short", "HEAD"])

    writeFileSync(join(repo, "changes.txt"), "base\n")

    git(repo, ["add", "changes.txt"])

    git(repo, ["commit", "-qm", "base"])

    git(repo, ["checkout", "-qb", "feature"])

    writeFileSync(join(repo, "changes.txt"), "one\n")

    git(repo, ["commit", "-qam", "first"])

    writeFileSync(join(repo, "changes.txt"), "two\n")

    git(repo, ["commit", "-qam", "second"])

    git(repo, ["checkout", "-q", base])

    git(repo, [
      "merge",

      "-q",

      "--no-ff",

      "feature",

      "-m",

      "Merge pull request #30 from test/feature",
    ])

    assertEqual(versionFromMergeCommit(repo), "1.30.2", "merge")
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

if (process.argv.includes("--self-test")) {
  selfTest()

  console.log("self-test passed")
} else {
  const version =
    process.env.BUILD_VERSION?.trim() ||
    versionFromEvent(process.env.GITHUB_EVENT_PATH) ||
    versionFromMergeCommit(process.cwd())

  if (!version) {
    throw new Error(
      "Cannot derive version: set BUILD_VERSION, or run on a pull request or a merge commit.",
    )
  }

  console.log(`version=${version}`)
}
