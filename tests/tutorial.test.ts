import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { test } from "node:test"
import { strFromU8, unzipSync } from "fflate"
import {
  checkTutorial,
  defineTutorial,
  isTutorialDraft,
  tutorialGuide,
  tutorialSolution,
} from "@docs-sdk-dev/core/tutorial"
import { createTutorialSession } from "@docs-sdk-dev/web/tutorial"
import type { docsStarterManifest } from "@docs-sdk-dev/cli/project-guide"
import cli from "../packages/cli/package.json" with { type: "json" }
import site from "../packages/site/package.json" with { type: "json" }
import starter from "../packages/create/template/package.json" with { type: "json" }
import { siteTutorial } from "../apps/web/content/examples/_shared/tutorial.js"
import { projectArchive } from "../apps/web/content/pages/_parts/starter.js"
import { verifyGuide } from "../packages/cli/src/verify-guide.js"

const exercise = siteTutorial("en")
const [preview, build, links] = exercise.steps
const archive = (files: Record<string, string>) => projectArchive("site-handbook", files, "")

test("a tutorial limits routes, files and step checks before any export", async () => {
  assert.equal(defineTutorial(exercise), exercise)
  for (const path of [
    "../escape.md",
    "/content/pages/index.md",
    "content/pages/about.md",
    "content/pages/guide/preview/index.md",
    "content/pages/a.ts",
    "content/pages/../secret.md",
  ]) {
    const files = { ...exercise.files, [path]: "# Page" }
    assert.throws(() => defineTutorial({ ...exercise, files }), /Markdown page/)
    assert.equal(isTutorialDraft(exercise, files), false)
    await assert.rejects(checkTutorial(exercise, files), /exact file set/)
    assert.throws(() => tutorialGuide(exercise, files), /exact file set/)
  }
  for (const path of ["package.json", "README.md", "../escape.md", "content/pages/../outside.md"]) {
    await assert.rejects(archive({ [path]: "discard" }), /Unexpected project file/)
  }
  assert.throws(
    () => defineTutorial({ ...exercise, steps: [preview!, preview!] }),
    /Invalid tutorial step/,
  )
  assert.throws(
    () => defineTutorial({ ...exercise, steps: [{ ...preview!, checks: [] }] }),
    /Invalid tutorial step/,
  )
  assert.throws(
    () => defineTutorial({ ...exercise, steps: [{ ...preview!, file: "secret.md" }] }),
    /Invalid tutorial step/,
  )
  const solution = tutorialSolution(exercise)
  assert.equal(isTutorialDraft(exercise, { ...solution, [build!.file]: 1 }), false)
  assert.equal(isTutorialDraft(exercise, []), false)
  assert.equal(isTutorialDraft(exercise, { [preview!.file]: preview!.solution }), false)
  const unsafe = { ...solution, [preview!.file]: "---\nslug: hidden\n---\n# Different" }
  const result = await checkTutorial(exercise, unsafe)
  assert.equal(result.steps[0]!.passed, false)
  assert.match(result.issues[0]!.message, /Frontmatter/)
  assert.throws(() => tutorialGuide(exercise, unsafe), /Frontmatter/)
})

test("the compiler checks local anchors across files and rechecks earlier steps", async () => {
  const start = await checkTutorial(exercise)
  assert.equal(start.pages.length, 3)
  assert.deepEqual(
    start.steps.map((s) => s.passed),
    [false, false, false],
  )
  const files = tutorialSolution(exercise)
  files[preview!.file] = preview!.solution.replace("## Local preview", "## Start here")
  const broken = await checkTutorial(exercise, files)
  assert.deepEqual(
    broken.steps.map((s) => s.passed),
    [false, true, false],
  )
  assert.deepEqual(broken.issues, [
    { file: links!.file, message: "Missing fragment /guide/preview/#local-preview" },
  ])
  files[preview!.file] = files[preview!.file]!.replace(
    "## Start here",
    "## Start here [#local-preview]",
  )
  const restored = await checkTutorial(exercise, files)
  assert.equal(restored.passed, true)
  assert.match(restored.pages[0]!.html, /id="local-preview"/)
  assert.match(restored.pages[0]!.markdown, /## Start here/)
  assert.equal((await checkTutorial(exercise)).passed, false)
})

test("a download keeps the editable source, the release starter and an independently verified snapshot", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/tutorial-download-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const locale of ["en", "zh-CN"] as const) {
    const tutorial = siteTutorial(locale)
    const solution = tutorialSolution(tutorial)
    // A reader can include examples of guide syntax. These must remain inside the page.
    solution[preview!.file] += "\n`````sh docs-run\nnever-run-this\n`````\n"
    assert.equal((await checkTutorial(tutorial, solution)).passed, true)
    const source = "tutorial.md"
    const zip = unzipSync(
      await archive({ ...solution, [source]: tutorialGuide(tutorial, solution) }),
    )
    for (const [path, body] of Object.entries(solution)) assert.equal(strFromU8(zip[path]!), body)
    const pkg = JSON.parse(strFromU8(zip["package.json"]!)) as ReturnType<
      typeof docsStarterManifest
    >
    assert.deepEqual(
      pkg.dependencies,
      JSON.parse(JSON.stringify(starter.dependencies).replaceAll("{{version}}", cli.version)),
    )
    assert.equal(pkg.devDependencies.vite, site.dependencies.vite)
    assert.equal(pkg.engines.node, cli.engines.node)
    await writeFile(resolve(root, source), zip[source]!)
    const run = await verifyGuide({ source, allowExecute: true }, { root })
    assert.equal(run.status, "pass", JSON.stringify(run))
    assert.deepEqual(
      run.steps.map((s) => s.kind),
      [
        "write",
        "write",
        "write",
        "validate",
        "build",
        ...tutorial.steps.flatMap((step) => step.checks.map(() => "expect")),
      ],
    )
  }
  const files = {
    ...tutorialSolution(exercise),
    [build!.file]: build!.solution.replace("dist/site", "somewhere"),
  }
  const failed = await checkTutorial(exercise, files)
  assert.deepEqual(
    failed.steps[1]?.missing.map((c) => c.contains),
    ["dist/site"],
  )
  await writeFile(resolve(root, "tutorial.md"), tutorialGuide(exercise, files))
  const run = await verifyGuide({ source: "tutorial.md", allowExecute: true }, { root })
  assert.equal(run.status, "fail")
  assert.match(
    JSON.stringify(run.steps.find((step) => step.status === "failed")),
    /dist\/site.*content\/guide\/build\/index.md/,
  )
})

function memory() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  }
}
test("autosave is opt-in, versioned and restores only known pages, never cached results", async () => {
  const store = memory()
  const options = { key: "my-site", storage: () => store }
  const session = createTutorialSession(exercise, options)
  await session.start()
  session.useSolution()
  session.selectStep("build")
  assert.equal(store.data.size, 0)
  session.save(true)
  session.edit("# My build")
  session.selectFile(links!.file)
  session.dispose()
  const [key, value] = [...store.data][0]!
  assert.deepEqual(Object.keys(JSON.parse(value)).sort(), ["file", "files", "step"])
  store.setItem(key, JSON.stringify({ ...JSON.parse(value), result: { passed: true } }))
  const next = createTutorialSession(exercise, options)
  const result = await next.start()
  assert.deepEqual(
    result?.steps.map((s) => s.passed),
    [true, false, false],
  )
  assert.equal(next.snapshot().file, links!.file)
  assert.equal(next.snapshot().step, "build")
  assert.equal(next.snapshot().files[build!.file], "# My build")
  const other = createTutorialSession({ ...exercise, revision: "2" }, options)
  await other.start()
  assert.deepEqual(other.snapshot().files, exercise.files)
  assert.equal(other.snapshot().saved, false)
  other.dispose()
  await next.reset()
  assert.equal(store.data.size, 0)
  assert.deepEqual(next.snapshot().files, exercise.files)
  next.dispose()
  store.setItem(key, JSON.stringify({ ...JSON.parse(value), file: "../secret.md" }))
  const invalid = createTutorialSession(exercise, options)
  await invalid.start()
  assert.deepEqual(invalid.snapshot().files, exercise.files)
  assert.equal(store.data.size, 0)
  invalid.dispose()
})

test("stale checks and failed storage never replace a newer draft", async () => {
  const session = createTutorialSession(exercise, {
    storage: () => {
      throw Error("denied")
    },
  })
  const reports: boolean[] = []
  const stop = session.subscribe(() => reports.push(session.snapshot().busy))
  const first = session.start()
  session.useSolution()
  const second = session.run()
  session.edit("# Other")
  assert.equal(await first, undefined)
  assert.equal(await second, undefined)
  assert.equal(session.snapshot().busy, true)
  assert.equal((await session.run())?.steps[0]!.passed, false)
  assert.equal(session.snapshot().files[preview!.file], "# Other")
  session.save(true)
  assert.equal(session.snapshot().storageError, true)
  assert.equal(session.snapshot().saved, false)
  assert.throws(() => session.selectFile("missing.md"), RangeError)
  assert.throws(() => session.selectStep("missing"), RangeError)
  session.resetFile()
  assert.deepEqual(session.snapshot().files, exercise.files)
  stop()
  const count = reports.length
  const pending = session.run()
  session.dispose()
  assert.equal(await pending, undefined)
  assert.equal(reports.length, count)
})
