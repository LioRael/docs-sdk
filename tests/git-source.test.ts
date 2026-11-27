import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openGitSource, pinGitSource, restoreGitSource } from "@docs-sdk-dev/cli/git-source"
import { composeView, projectContent } from "@docs-sdk-dev/core/content"
import { buildSemanticIndex, runProviders } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/core/reader"
import { digest } from "../packages/cli/src/project.ts"
import { gitHelpProvider } from "../examples/content/src/git-help.ts"

test("clones restore pinned upstream help and bytes offline after HEAD moves, and cache damage is detectable and repairable", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-git-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const repo = join(root, "repo"), cache = join(root, "cache"), other = join(root, "other")
  await mkdir(join(repo, "manual"), { recursive: true })
  const git = (...args: string[]) => execFileSync("git", ["-C", repo, "-c", "user.name=Docs", "-c", "user.email=docs@example.test",
    "-c", "commit.gpgsign=false", ...args], { stdio: "pipe" })
  git("init", "-q")
  await writeFile(join(repo, "manual/help.md"), "Bring a ticket.")
  await writeFile(join(repo, "manual/logo.bin"), Uint8Array.of(255, 1, 0))
  git("add", ".")
  git("commit", "-qm", "first")
  const { execute } = await import("../packages/cli/src/operations.ts")
  const project = join(root, "project")
  await mkdir(project)
  await writeFile(join(project, "docs.sources.json"), JSON.stringify({ schemaVersion: 1, sources: { museum: { repository: "../repo", ref: "HEAD", directory: "manual" } } }))
  const op = (operation: string) => execute(project, { operation, input: { name: "museum" } }, ["write"])
  assert.equal((await op("sources.restore")).diagnostics[0]?.code, "DOCS_GIT_SOURCE")
  assert.equal((await op("sources.sync")).status, "ok")
  const tracked = join(project, "museum.git-lock.json")
  const originalLock = await readFile(tracked, "utf8")
  const lock = await pinGitSource(repo, "museum", "HEAD", "manual")
  await writeFile(join(repo, "manual/help.md"), "New hours.")
  git("commit", "-qam", "second")
  await rm(join(project, ".docs-sdk/git"), { recursive: true })
  assert.equal((await op("sources.restore")).status, "ok")
  assert.equal(await readFile(tracked, "utf8"), originalLock)
  assert.equal((await openGitSource(join(project, ".docs-sdk/git"), JSON.parse(originalLock)).read("help.md")).text, "Bring a ticket.")
  await writeFile(join(project, ".docs-sdk/museum.git-source.lock"), "")
  assert.equal((await op("sources.sync")).diagnostics[0]?.code, "DOCS_WRITE_CONFLICT")
  await rm(join(project, ".docs-sdk/museum.git-source.lock"))
  assert.equal((await op("sources.sync")).status, "ok")
  assert.notEqual(await readFile(tracked, "utf8"), originalLock)
  await cp(repo, other, { recursive: true })
  await restoreGitSource(other, cache, lock)
  const fresh = await pinGitSource(other, "museum", "HEAD", "manual")
  assert.notEqual(lock.commit, fresh.commit)
  assert.equal(await readFile(join(other, "manual/help.md"), "utf8"), "New hours.")
  const mount = openGitSource(cache, lock)
  assert.deepEqual([...await mount.readBytes("logo.bin")], [255, 1, 0])
  const broken = structuredClone(lock)
  delete broken.files["logo.bin"]
  await assert.rejects(restoreGitSource(other, cache, broken), { code: "DOCS_GIT_SOURCE" })
  await writeFile(join(cache, lock.files["help.md"]!.sha256), "bad")
  await assert.rejects(mount.read("help.md"), { code: "DOCS_GIT_SOURCE" })
  await restoreGitSource(other, cache, lock)
  await rm(other, { recursive: true })
  const text = JSON.stringify(lock)
  const result = await runProviders([gitHelpProvider(cache, "content/museum.lock.json", "help.md")], async () => ({ text, revision: digest(text) }))
  assert.equal(result.receipts[0]?.inputs[0]?.source, "content/museum.lock.json")
  assert.equal(result.entities[0]?.provenance[0]?.git?.commit, lock.commit)
  const { index } = buildSemanticIndex([], { digest, entities: result.entities })
  const view = composeView({ id: "help", document: "fragment:upstream-help", context: {} }, createSemanticReader(index))
  assert.match(projectContent(view.content).markdown, /Bring a ticket/)
  assert.equal(view.dependencies[0]?.provenance[0]?.git?.ownership, "upstream")
  await symlink("help.md", join(repo, "manual/shortcut"))
  git("add", ".")
  git("commit", "-qm", "link")
  await assert.rejects(pinGitSource(repo, "museum", "HEAD", "manual"), { code: "DOCS_GIT_SOURCE" })
})
