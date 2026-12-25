import test, { type TestContext } from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, writeFile, rm, symlink } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { execFileSync } from "node:child_process"
import { createServer } from "node:http"
import { text } from "node:stream/consumers"
import { parseCommand } from "@docs-sdk-dev/cli"
import { execute } from "../packages/cli/src/operations.ts"
import { runAutopilot } from "../packages/cli/src/autopilot.ts"
import { applyRun, runHistory, showRun } from "../packages/cli/src/autopilot-store.ts"
import { formatRun } from "../packages/cli/src/autopilot-format.ts"
import { initializeAutopilot } from "../packages/cli/src/autopilot-config.ts"
import { acknowledgeReference, reviewReferences } from "../packages/cli/src/autopilot-decisions.ts"
import { addedOptionalParameter } from "@docs-sdk-dev/node/internal/authoring"

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "docs-auto-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const write = (file: string, source: string) => writeFile(join(root, file), source)
  const read = (file: string) => readFile(join(root, file), "utf8")
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=fixture@example.com",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: root, encoding: "utf8" },
    )
  await mkdir(join(root, "docs"))
  return { root, write, read, git }
}

test("review positions follow visible prose, calls and API links without counting imports twice", async (t) => {
  const { root, write, read, git } = await fixture(t)
  const page = [
    "---",
    "title: infer",
    "---",
    "",
    "# Guide",
    "",
    "Use `infer`, then `infer`.",
    "",
    "<!-- infer -->",
    "",
    "```ts",
    'import { infer } from "kit"',
    "",
    "infer(nested(a, b), [])",
    "infer(data)",
    "```",
    "",
    "[infer](/api/kit/)",
    "",
    "[Options](/api/infer/) and `infer`.",
    "",
    "[infer](/api/infer/)",
    "",
  ].join("\r\n")
  await write("docs/guide.md", page)
  await write("docs/other.mdx", '<APIReference entity="infer" />\n')
  await write("api.ts", "export function infer(data: unknown) {}")
  git("init", "-q")
  git("add", ".")
  git("commit", "-qm", "base")
  const code = "export function infer(data: unknown, extra: string[] = []) {}"
  await write("api.ts", code)
  const run = await runAutopilot(root, { since: "HEAD" })
  const finding = run.findings.findIndex(
    (f) => f.file === "docs/guide.md" && f.kind === "reference",
  )
  assert.deepEqual(
    run.findings[finding]!.locations?.map((hit) => [
      hit.kind,
      hit.line,
      hit.column,
      hit.blockLine,
      hit.occurrence,
      hit.arguments,
    ]),
    [
      ["prose", 7, 6, 7, 0, undefined],
      ["prose", 7, 20, 7, 1, undefined],
      ["example", 14, 1, 11, 1, 2],
      ["example", 15, 1, 11, 2, 1],
      ["api", 18, 2, 18, 0, undefined],
      ["api", 20, 16, 20, 0, undefined],
      ["prose", 20, 29, 20, 0, undefined],
      ["api", 22, 2, 22, 0, undefined],
    ],
  )
  assert.equal(run.findings[finding]!.locations?.find((hit) => hit.line === 20)?.value, "Options")
  const refs = () => reviewReferences(root, run.review)
  const { references } = await refs()
  assert.equal(references.length, 2)
  assert.equal(references.find((ref) => ref.finding !== finding)?.locations[0]?.kind, "api")
  const reference = references.find((item) => item.finding === finding)!
  assert.deepEqual(reference.parameter, {
    name: "extra",
    declaration: "extra: string[] = []",
    position: 2,
    initial: "[]",
  })
  const input = { review: run.review, finding, fingerprint: reference.fingerprint }
  const command = parseCommand("autopilot", [
    "acknowledge",
    run.review,
    String(finding),
    input.fingerprint,
  ])!
  assert.equal((await execute(root, command, ["read"])).status, "denied")
  assert.equal((await execute(root, command)).status, "ok")
  assert.equal((await acknowledgeReference(root, input)).confirmed, true)
  assert.equal((await refs()).references.filter((ref) => ref.confirmed).length, 1)
  assert.equal(await read("docs/guide.md"), page)
  assert.deepEqual(await showRun(root, run.review), run)
  await write("docs/guide.md", page.replace("# Guide", "# New\r\n\r\nOther text."))
  await write("api.ts", "// new line\n" + code)
  const next = await runAutopilot(root, { since: "HEAD" })
  const fresh = (await reviewReferences(root, next.review)).references.find((ref) => ref.confirmed)!
  assert.equal(fresh.fingerprint, input.fingerprint)
  assert.equal(fresh.locations[0]!.line, 9)
  assert.equal(fresh.line, 2)
  assert.equal((await acknowledgeReference(root, { ...input, undo: true })).confirmed, false)
  assert.ok((await refs()).references.every((ref) => !ref.confirmed))
  await acknowledgeReference(root, input)
  await write("docs/guide.md", page.replace("Use", "Check"))
  assert.ok((await refs()).references.every((ref) => !ref.confirmed))
  await assert.rejects(acknowledgeReference(root, input), /passage changed/)
  await write("api.ts", code.replace("extra", "labels"))
  assert.equal((await refs()).outdated.length, 2)
  await assert.rejects(acknowledgeReference(root, input), /passage changed/)
  await assert.rejects(acknowledgeReference(root, { ...input, finding: 999 }), /passage changed/)
})

test("optional parameter hints exclude required additions, overloads and other signature changes", () => {
  const change = {
    kind: "declaration",
    name: "get",
    repository: ".",
    file: "read.ts",
    line: 1,
    before: "export function get(key: string): number;",
  } as const
  const after = "export function get(key: string, extra?: boolean): number;"
  assert.equal(addedOptionalParameter({ ...change, after })?.name, "extra")
  for (const value of [
    after.replace("?", ""),
    after.replace("number", "string"),
    after + "\n" + after,
    undefined,
  ])
    assert.equal(addedOptionalParameter({ ...change, after: value }), undefined)
})

const before =
  "# Install\r\n\r\n```sh\r\nnpm install @kit/ui@1.0.0\r\n```\r\n\r\nUse `variant`.\r\n"
test("Autopilot compares tracked declarations and endpoints, verifies multi-page fixes and preserves unrelated bytes", async (t) => {
  const { root, write, read, git } = await fixture(t)
  await write("docs/start.md", before)
  await write("docs/zh.mdx", before.replace("Use", "使用"))
  await write("docs/CHANGELOG.md", before)
  await write("package.json", JSON.stringify({ name: "@kit/ui", version: "1.0.0" }))
  await write(
    "api.ts",
    "export interface ButtonProps { variant?: string }\nexport function color() {return 'red'}",
  )
  await write(
    "openapi.json",
    JSON.stringify({ paths: { "/items": { get: { operationId: "list" } } } }),
  )
  git("init", "--quiet")
  git("add", ".")
  git("commit", "-qm", "initial")
  await write("package.json", JSON.stringify({ name: "@kit/ui", version: "1.2.0" }))
  await write(
    "api.ts",
    "export interface ButtonProps { appearance?: string }\nexport function color() {return 'blue'}",
  )
  await write(
    "openapi.json",
    JSON.stringify({ paths: { "/events": { post: { operationId: "record" } } } }),
  )
  assert.equal((await initializeAutopilot(root)).status, "created")
  assert.equal((await initializeAutopilot(root)).status, "already_current")
  const request = parseCommand("autopilot", ["run", "--since", "HEAD"])
  assert.ok(request)
  assert.equal((await execute(root, request, ["read"])).status, "denied")
  const response = await execute(root, request)
  assert.equal(response.status, "ok", JSON.stringify(response.diagnostics))
  const run = response.result as Awaited<ReturnType<typeof runAutopilot>>
  assert.equal(run.status, "ready")
  assert.equal(run.files.length, 2)
  assert.ok(!run.changes.some((c) => c.name === "color"))
  assert.ok(run.changes.some((c) => c.name === "ButtonProps.variant" && !c.after))
  assert.ok(run.findings.some((f) => f.target === "POST /events"))
  assert.ok(run.findings.some((f) => f.target === "ButtonProps.appearance"))
  const saved = JSON.stringify(run.findings)
  for (const markdown of [false, true]) {
    const summary = formatRun(run, markdown)
    assert.match(summary, /0 errors, [1-9]\d* warnings?, [1-9]\d* notes?/)
    assert.match(
      summary,
      /- warning · .*ButtonProps\.variant[\s\S]*- info · .*ButtonProps\.appearance/,
    )
    assert.doesNotMatch(summary, /<(?:details|summary)\b/)
    assert.equal(/^### \d+ informational notes?$/m.test(summary), markdown)
    assert.ok(
      summary.endsWith(
        (markdown ? "`" : "") + "docs autopilot apply " + run.review + (markdown ? "`" : "") + "\n",
      ),
    )
  }
  assert.equal(JSON.stringify(run.findings), saved)
  assert.equal(await read("docs/start.md"), before)
  assert.equal((await runHistory(root)).runs[0]?.review, run.review)
  const apply = () => applyRun(root, run.review)
  await write("api.ts", "// late edit")
  await assert.rejects(apply, /changed|differ/)
  assert.equal(await read("docs/start.md"), before)
  await write(
    "api.ts",
    "export interface ButtonProps { appearance?: string }\nexport function color() {return 'blue'}",
  )
  assert.equal((await apply()).status, "applied")
  assert.equal((await apply()).status, "already_current")
  assert.equal((await showRun(root, run.review)).state, "applied")
  assert.equal(await read("docs/start.md"), before.replace("1.0.0", "1.2.0"))
  assert.equal(await read("docs/CHANGELOG.md"), before)
  assert.equal((await applyRun(root, run.review, true)).status, "reverted")
  assert.equal((await applyRun(root, run.review, true)).status, "already_current")
  assert.equal(await read("docs/start.md"), before)
  assert.equal(await read("docs/zh.mdx"), before.replace("Use", "使用"))
})

test("Autopilot rejects out-of-scope, ambiguous, invalid and unreviewed changes", async (t) => {
  const { root, write, read } = await fixture(t)
  await write("docs/start.md", "# Guide\n\nOld old old.")
  await write(
    "docs.autopilot.json",
    JSON.stringify({
      schemaVersion: 1,
      mode: "markdown",
      include: ["docs"],
      ignore: ["docs/private"],
    }),
  )
  const plan = (file: string, find: string, replace: string) =>
    runAutopilot(root, {
      proposal: { summary: "Update", edits: [{ file, find, replace, reason: "Change" }] },
    })
  for (const file of [
    "../x.md",
    "docs/../z.md",
    "other.md",
    "docs/private/a.md",
    "docs/file.ts",
    "docs/AGENTS.md",
    "docs/.dot/x.md",
    "docs/new.mdx",
  ])
    await assert.rejects(plan(file, "", "# New"))
  await assert.rejects(plan("docs/start.md", "old", "New"), /exactly once/)
  const broken = await plan("docs/start.md", "Old", "[missing](abc.md)")
  assert.equal(broken.status, "fail")
  await assert.rejects(applyRun(root, broken.review), /checked run/)
  const valid = await plan("docs/new.md", "", "# New\n\n[Next](start.md)")
  await write("another.txt", "later")
  await assert.rejects(applyRun(root, valid.review), /differ/)
  const path = ".docs-sdk/autopilot/" + valid.review + ".json"
  await write(path, (await read(path)).replace("# New", "# Altered"))
  await assert.rejects(showRun(root, valid.review), /changed/)
  await symlink(join(root, "docs/start.md"), join(root, "docs/link.md"))
  await assert.rejects(plan("docs/link.md", "Old", "New"), /Unsupported project file type/)
})

test("a trusted local adapter receives only selected pages and gets a bounded second attempt when a candidate breaks links", async (t) => {
  const { root, write, read } = await fixture(t)
  await write("docs/start.md", "# Start\n\nOld")
  await write("docs/internal.md", "not-for-agent")
  const command = [
    process.execPath,
    "-e",
    `
    const fs=require("node:fs")
    const body=fs.readFileSync(0,"utf8")
    if(body.includes("not-for-agent")) process.exit(2)
    const retry=JSON.parse(body).evidence.retry
    console.log(JSON.stringify({summary:"Changed",edits:[{file:"docs/start.md",find:"Old",replace:retry?"New":"[gone](gone.md)",reason:"requested"}]}))
  `,
  ]
  await write(
    "docs.autopilot.json",
    JSON.stringify({
      schemaVersion: 1,
      mode: "markdown",
      include: ["docs"],
      ignore: ["docs/internal.md"],
      agent: { command },
      checks: [
        [
          process.execPath,
          "-e",
          "if(!require('node:fs').readFileSync('docs/start.md','utf8').includes('New'))process.exit(1)",
        ],
      ],
    }),
  )
  const skipped = await runAutopilot(root, {})
  assert.equal(skipped.checks.at(-1)?.status, "skipped")
  assert.equal(skipped.agent, undefined)
  const run = await runAutopilot(root, { agent: true, request: "Update", allowExecute: true })
  assert.equal(run.agent?.attempts, 2)
  assert.equal(run.status, "ready")
  assert.ok(run.checks.every((check) => check.status === "pass"))
  assert.equal(await read("docs/start.md"), "# Start\n\nOld")
  await applyRun(root, run.review)
  assert.equal(await read("docs/start.md"), "# Start\n\nNew")
})

test("explicit HTTP agent runs accept checked JSON and keep the key out of saved evidence", async (t) => {
  const { root, write } = await fixture(t)
  const server = createServer(async (req, res) => {
    const data = await text(req)
    assert.equal(req.headers.authorization, "Bearer fixture-only")
    assert.doesNotMatch(data, /fixture-only/)
    assert.match(data, /Install kit/)
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "Review docs",
                questions: ["Is this released?"],
                edits: [],
              }),
            },
          },
        ],
        usage: { total_tokens: 22 },
      }),
    )
  })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  const address = server.address()
  assert.ok(address && typeof address !== "string")
  const previous = { ...process.env }
  t.after(() => {
    server.close()
    for (const key of ["DOCS_AUTOPILOT_ENDPOINT", "DOCS_AUTOPILOT_API_KEY"])
      if (previous[key] !== undefined) process.env[key] = previous[key]
      else delete process.env[key]
  })
  process.env.DOCS_AUTOPILOT_ENDPOINT = "http://127.0.0.1:" + address.port + "/completions"
  process.env.DOCS_AUTOPILOT_API_KEY = "fixture-only"
  await write("docs/start.md", "# Install kit")
  await write(
    "docs.autopilot.json",
    JSON.stringify({
      schemaVersion: 1,
      mode: "markdown",
      include: ["docs"],
      agent: { model: "fixture" },
    }),
  )
  const run = await runAutopilot(root, { agent: true })
  assert.equal(run.status, "review")
  assert.equal(run.agent?.tokens, 22)
  assert.doesNotMatch(JSON.stringify(await showRun(root, run.review)), /fixture-only/)
})

test("native SDK candidates are compiled before review, including link repairs", async (t) => {
  const { root, write, read } = await fixture(t)
  await mkdir(join(root, "content/guide"), { recursive: true })
  await write(
    "docs.config.ts",
    'export default {redirects:[{from:"/guide/was/",to:"/guide/now/"}]}',
  )
  await write("content/guide/start.md", "# Start\n\n[Go](/guide/was/)")
  await write("content/guide/now.md", "# Now")
  const run = await runAutopilot(root, {})
  assert.equal(run.status, "ready", JSON.stringify(run.findings))
  await applyRun(root, run.review)
  assert.equal(await read("content/guide/start.md"), "# Start\n\n[Go](/guide/now/)")
  const invalid = await runAutopilot(root, {
    proposal: {
      summary: "Invalid",
      edits: [
        {
          file: "content/guide/start.md",
          find: "/guide/now/",
          replace: "/guide/gone/",
          reason: "Test",
        },
      ],
    },
  })
  assert.equal(invalid.status, "fail")
  assert.ok(invalid.findings.some((item) => item.severity === "error"))
})

test("code outside the docs root requires enrollment and stays pinned to the review", async (t) => {
  const { root, write, git, read } = await fixture(t)
  await mkdir(join(root, "site/content/docs"), { recursive: true })
  await write("site/source.config.ts", "export default {}")
  await write("site/content/docs/start.mdx", before)
  await write("package.json", JSON.stringify({ name: "@kit/ui", version: "1.0.0" }))
  await write(
    "lib.ts",
    "export const privateValue = 'fixture-credential'; export class Client {private trace():void{} run(step:string){}}",
  )
  git("init", "--quiet")
  git("add", ".")
  git("commit", "-qm", "initial")
  await write("package.json", JSON.stringify({ name: "@kit/ui", version: "1.1.0" }))
  const site = join(root, "site")
  const config = (await initializeAutopilot(site)).config
  assert.equal(config.mode, "markdown")
  const request = { code: [".."], since: "HEAD" }
  await assert.rejects(runAutopilot(site, request), /repositories/)
  await write("site/docs.autopilot.json", JSON.stringify({ ...config, repositories: [".."] }))
  const inventory = await runAutopilot(site, { code: [".."] })
  assert.ok(inventory.changes.some((change) => change.name === "Client.run"))
  assert.doesNotMatch(JSON.stringify(inventory), /fixture-credential|Client\.trace/)
  const run = await runAutopilot(site, request)
  assert.equal(run.status, "ready")
  await write("package.json", JSON.stringify({ name: "@kit/ui", version: "1.2.0" }))
  await assert.rejects(applyRun(site, run.review), /Code changed/)
  assert.equal(await read("site/content/docs/start.mdx"), before)
})

test("agent context prioritizes complete requested pages and rejects edits to omitted sources", async (t) => {
  const { root, write } = await fixture(t)
  await write("docs/first.md", "A".repeat(2200))
  await write("docs/second.md", "# Colors\n\n" + "B".repeat(2200))
  const configure = (file: string) =>
    write(
      "docs.autopilot.json",
      JSON.stringify({
        schemaVersion: 1,
        mode: "markdown",
        include: ["docs"],
        agent: {
          maxBytes: 5000,
          command: [
            process.execPath,
            "-e",
            'const data=JSON.parse(require("node:fs").readFileSync(0,"utf8"));if(!data.evidence.pages["docs/second.md"]?.endsWith("B".repeat(2200))) process.exit(2); console.log(JSON.stringify({summary:"Colors",edits:[{file:process.argv[1],find:"Colors",replace:"Palette",reason:"update"}]}))',
            file,
          ],
        },
      }),
    )
  const request = { agent: true, request: "Improve Colors" }
  await configure("docs/first.md")
  await assert.rejects(runAutopilot(root, request), /did not receive/)
  await configure("docs/second.md")
  const run = await runAutopilot(root, request)
  assert.equal(run.status, "ready")
  assert.deepEqual(run.agent?.sources, ["docs/second.md"])
  assert.equal(run.agent?.omittedPages, 1)
  assert.ok(run.agent!.bytes <= 5000)
})

test("interrupted reviews recover only when other project inputs match", async (t) => {
  const { root, write, read } = await fixture(t)
  await write("docs/a.md", "# A")
  const run = await runAutopilot(root, {
    proposal: {
      summary: "Edit",
      edits: [
        { file: "docs/a.md", find: "A", replace: "New", reason: "Edit" },
        { file: "docs/b.md", find: "", replace: "# B", reason: "Create" },
      ],
    },
  })
  await mkdir(join(root, ".docs-sdk/refactors"), { recursive: true })
  await write(
    ".docs-sdk/refactors/" + run.review + ".json",
    JSON.stringify({
      operation: "autopilot.apply",
      state: "pending",
      review: run.review,
      snapshot: run.snapshot,
      files: run.files.map(({ file, before, after }) => ({ file, before, after })),
    }),
  )
  await write("docs/a.md", "# New")
  await write("docs/c.md", "# C")
  await assert.rejects(applyRun(root, run.review), /Other inputs changed/)
  await rm(join(root, "docs/c.md"))
  assert.equal((await applyRun(root, run.review)).status, "applied")
  assert.equal(await read("docs/b.md"), "# B")
  assert.equal((await applyRun(root, run.review, true)).status, "reverted")
  assert.equal(await read("docs/a.md"), "# A")
  await assert.rejects(read("docs/b.md"), /ENOENT/)
})
