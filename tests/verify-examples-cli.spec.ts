import { test as base } from "@playwright/test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { createEvidenceReader } from "@docs-sdk-dev/reader/evidence"
import { spawnSync } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

const frameworks = ["solid", "react", "vue", "svelte"] as const
const sourceFile = (framework: string) =>
  "site/" + framework + (["react", "solid"].includes(framework) ? ".tsx" : "." + framework)
const cli = resolve("packages/cli/dist/cli.js")

// CI provisions Chromium for the browser suite; the CLI launches its own verification browser.
const test = base.extend<{ projectRoot: string }>({
  async projectRoot({}, use) {
    await mkdir(resolve(".docs-sdk"), { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/verify-examples-"))
    try {
      await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
      await writeFile(resolve(root, "package.json"), '{"type":"module"}')
      await use(root)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  },
})
test.describe.configure({ timeout: 240_000 })

function run(root: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [cli, ...args, "--root", root, "--json"], {
    encoding: "utf8",
    timeout: 150_000,
  })
  assert.ifError(result.error)
  return result
}

interface ExampleResult {
  id: string
  context: Record<string, string>
  source: string
  export: string
  framework: string
  checks: { kind: string; status: string; detail?: string }[]
  environmentDigest?: string
}

interface ExampleReport {
  status: string
  snapshotRevision: string
  examples: ExampleResult[]
}

test("verify-examples requires execution permission before importing the project", async ({
  projectRoot: root,
}) => {
  const marker = resolve(root, "imported.txt")
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    import { writeFileSync } from "node:fs"
    writeFileSync(${JSON.stringify(marker)}, "imported")
    export default {}
  `,
  )
  const denied = run(root, "verify-examples")
  assert.notEqual(denied.status, 0)
  assert.match(denied.stderr + denied.stdout, /--allow-execute/)
  await assert.rejects(readFile(marker), { code: "ENOENT" })
})

test("verify-examples identifies and builds each named framework variant and mounts its current publication", async ({
  projectRoot: root,
}) => {
  await cp(resolve("tests/fixtures/registered-examples/site"), resolve(root, "site"), {
    recursive: true,
  })
  const variants = frameworks.map((framework) => ({
    when: { framework },
    framework,
    file: sourceFile(framework),
  }))
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    import { defineExample, source } from "@docs-sdk-dev/core"
    import { defineContext } from "@docs-sdk-dev/core/context"
    export default {
      context: defineContext({keys:[{id:"framework",default:"react",values:${JSON.stringify(frameworks)}}]}),
      examples: [defineExample({id:"counter/basic", markdown:"A portable counter.", verify:{build:true,render:true},
        variants: ${JSON.stringify(variants)}.map(v => ({when:v.when, execution:{framework:v.framework},
          source:source.module(v.file, {export:"Counter"})}))})]
    }
  `,
  )
  await writeFile(
    resolve(root, "content/pages/guide/counters.mdx"),
    "# Counters\n\n" +
      frameworks
        .map(
          (framework) =>
            '<Example ref="counter/basic" context={{"framework":"' +
            framework +
            '"}} locked={["framework"]} />',
        )
        .join("\n\n") +
      "\n",
  )
  const build = run(root, "build")
  assert.equal(build.status, 0, build.stderr + build.stdout)
  const verify = () => run(root, "verify-examples", "--example", "counter/basic", "--allow-execute")
  const result = verify()
  assert.equal(result.status, 0, result.stderr + result.stdout)
  const report = JSON.parse(result.stdout) as ExampleReport
  assert.equal(report.status, "pass")
  assert.ok(report.snapshotRevision)
  const examples: ExampleResult[] = report.examples
  assert.equal(examples.length, frameworks.length)
  for (const framework of frameworks) {
    const example = examples.find((item) => item.context.framework === framework)
    assert.ok(example, "missing " + framework + " variant")
    assert.equal(example.id, "counter/basic")
    assert.equal(example.framework, framework)
    assert.equal(example.source, sourceFile(framework))
    assert.equal(example.export, "Counter")
    assert.deepEqual(
      Object.fromEntries(example.checks.map((check) => [check.kind, check.status])),
      { build: "passed", render: "passed" },
    )
  }

  // The default export still renders a valid fallback. Only the declared named export throws.
  await writeFile(
    resolve(root, "site/react.tsx"),
    'export default function Decoy() { return "fallback" }\nexport function Counter() { throw new Error("counter-render-diagnostic") }\n',
  )
  const stale = verify()
  assert.notEqual(stale.status, 0)
  assert.match(stale.stdout + stale.stderr, /stale|rebuild|current publication|docs build/i)
  const rebuilt = run(root, "build")
  assert.equal(rebuilt.status, 0, rebuilt.stderr + rebuilt.stdout)
  const broken = verify()
  assert.notEqual(broken.status, 0)
  const failed = JSON.parse(broken.stdout) as ExampleReport
  assert.equal(failed.status, "fail")
  assert.notEqual(failed.snapshotRevision, report.snapshotRevision)
  const react = (failed.examples as ExampleResult[]).find(
    (item) => item.context.framework === "react",
  )
  assert.equal(react?.source, "site/react.tsx")
  assert.equal(react?.export, "Counter")
  assert.equal(react?.checks.find((check) => check.kind === "build")?.status, "passed")
  assert.equal(react?.checks.find((check) => check.kind === "render")?.status, "failed")
  for (const sibling of (failed.examples as ExampleResult[]).filter(
    (item) => item.framework !== "react",
  )) {
    const rendered = sibling.checks.find((check) => check.kind === "render")
    assert.equal(rendered?.status, "passed", sibling.framework + ": " + rendered?.detail)
  }
})

test("verify-examples reports a type error on the selected source and omits undeclared checks", async ({
  projectRoot: root,
}) => {
  await mkdir(resolve(root, "site"))
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    import { defineExample } from "@docs-sdk-dev/core"
    import { exampleVerificationSource } from "@docs-sdk-dev/cli/example-verification"
    const examples = ["broken", "healthy"].map(id => defineExample({id, markdown:id, source:"site/"+id+".ts",
      execution:{framework:"react"}, verify:{types:true,build:false,render:false}}))
    export default {examples, sources:[exampleVerificationSource({report:"example-report.json",examples})]}
  `,
  )
  await writeFile(
    resolve(root, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        skipLibCheck: true,
        module: "ESNext",
        moduleResolution: "Bundler",
        target: "ES2022",
      },
      include: ["site/*.ts"],
    }),
  )
  await writeFile(
    resolve(root, "site/broken.ts"),
    'const count: number = "wrong"\nexport default function Broken() { return count }\n',
  )
  await writeFile(
    resolve(root, "site/healthy.ts"),
    'export default function Healthy() { return "ok" }\n',
  )
  await writeFile(
    resolve(root, "content/pages/guide/types.mdx"),
    '# Types\n\n<Example ref="broken" />\n\n<Example ref="healthy" />\n',
  )
  const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex")
  async function publishedEvidence() {
    const build = run(root, "build")
    assert.equal(build.status, 0, build.stderr + build.stdout)
    const pinned = await openPinnedReader(JSON.parse(build.stdout).inventoryRevision, {
      sha256,
      readBytes: (path) => readFile(resolve(root, "dist/site", path)),
    })
    const id = "example:broken"
    const observed = await createEvidenceReader(pinned)(id)
    assert.equal(observed.status, "exact")
    const fact = await createSemanticLoader(pinned.manifest.semantic!, pinned.readText).resolve(
      id,
      {},
    )
    assert.equal(fact.status, "exact")
    return { checks: observed.checks, status: (fact.value.data as { status: string }).status }
  }
  const result = run(root, "verify-examples", "--allow-execute", "--example", "broken")
  assert.notEqual(result.status, 0)
  const report = JSON.parse(result.stdout) as ExampleReport
  assert.equal(report.status, "fail")
  const examples: ExampleResult[] = report.examples
  assert.deepEqual(
    examples.map((example) => example.id),
    ["broken"],
  )
  assert.equal(examples[0].source, "site/broken.ts")
  assert.deepEqual(
    examples[0].checks.map(({ kind, status }) => ({ kind, status })),
    [{ kind: "types", status: "failed" }],
  )
  assert.match(examples[0].checks[0].detail ?? "", /2322|not assignable/i)
  const reportFile = resolve(root, "example-report.json")
  await writeFile(reportFile, result.stdout)
  const failed = await publishedEvidence()
  assert.equal(failed.status, "failed")
  assert.deepEqual(
    failed.checks.map((check) => [check.check, check.outcome]),
    [["types", "failed"]],
  )
  assert.equal(failed.checks[0].report.revision, sha256(result.stdout))
  assert.equal(failed.checks[0].validator.id, "docs-sdk/verify-examples")
  await writeFile(
    resolve(root, "site/broken.ts"),
    "const count: number = 3\nexport default function Broken() { return count }\n",
  )
  assert.deepEqual(await publishedEvidence(), { status: "stale", checks: [] })
  const repaired = run(root, "verify-examples", "--allow-execute", "--example", "broken")
  assert.equal(repaired.status, 0, repaired.stderr + repaired.stdout)
  const current = JSON.parse(repaired.stdout) as ExampleReport
  assert.equal(current.status, "pass")
  assert.notEqual(current.snapshotRevision, report.snapshotRevision)
  assert.equal(current.examples[0].checks[0].status, "passed")
  await writeFile(reportFile, repaired.stdout)
  const verified = await publishedEvidence()
  assert.equal(verified.status, "passed")
  assert.equal(verified.checks[0].outcome, "passed")
  assert.equal(verified.checks[0].report.revision, sha256(repaired.stdout))
  assert.equal(verified.checks[0].environmentDigest, current.examples[0].environmentDigest)
})

test("verification distinguishes locked-only and later scoped placements sharing one module", async ({
  projectRoot: root,
}) => {
  await mkdir(resolve(root, "site"))
  await cp(
    resolve("tests/fixtures/registered-examples/site/react.tsx"),
    resolve(root, "site/react.tsx"),
  )
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    import { defineExample, source } from "@docs-sdk-dev/core"
    import { defineContext } from "@docs-sdk-dev/core/context"
    export default {
      context: defineContext({keys:[{id:"audience",default:"reader",values:["reader","author"]}]}),
      examples: ["locked", "scoped"].map(id => defineExample({
        id, projection:{markdown:"Shared demo"}, verify:{render:true},
        variants:["reader","author"].map(audience => ({when:{audience}, execution:{framework:"react"},
          source:source.module("site/react.tsx",{export:"Counter"})}))
      }))
    }
  `,
  )
  await writeFile(
    resolve(root, "content/pages/guide/locked.mdx"),
    '# Locked\n\n<Example ref="locked" context={{"audience":"reader"}} locked={["audience"]} />\n',
  )
  await writeFile(
    resolve(root, "content/pages/guide/a.mdx"),
    '# Scoped\n\n<Example ref="scoped" context={{"audience":"reader"}} />\n',
  )
  await writeFile(
    resolve(root, "content/pages/guide/b.mdx"),
    '# Authors\n\n<Example ref="scoped" context={{"audience":"author"}} />\n',
  )
  const built = run(root, "build")
  assert.equal(built.status, 0, built.stderr + built.stdout)
  const result = run(root, "verify-examples", "--allow-execute")
  assert.notEqual(result.status, 0)
  const report = JSON.parse(result.stdout) as ExampleReport
  assert.equal(report.status, "fail")
  const examples: ExampleResult[] = report.examples
  assert.equal(examples.length, 4)

  const locked = examples.filter((row) => row.id === "locked")
  assert.equal(locked.length, 2)
  assert.equal(locked.find((row) => row.context.audience === "reader")?.checks[0].status, "passed")
  const absent = locked.find((row) => row.context.audience === "author")
  assert.equal(absent?.source, "site/react.tsx")
  assert.equal(absent?.export, "Counter")
  assert.equal(absent?.checks[0].status, "skipped")

  const scoped = examples.filter((row) => row.id === "scoped")
  assert.equal(scoped.length, 2)
  for (const example of scoped) {
    assert.equal(example.checks[0].status, "passed")
    const route = example.context.audience === "reader" ? "/guide/a/" : "/guide/b/"
    assert.ok(example.checks[0].detail?.includes(route), example.checks[0].detail)
  }
})

test("one Markdown scenario verifies Solid and React and identifies a single framework regression", async ({
  projectRoot: root,
}) => {
  for (const path of ["docs.config.ts", "site", "behavior.md", "content"]) {
    await cp(resolve("examples/executable-guides", path), resolve(root, path), { recursive: true })
  }
  const build = () => {
    const result = run(root, "build")
    assert.equal(result.status, 0, result.stderr + result.stdout)
  }
  const verify = () => run(root, "verify-guide", "behavior.md", "--allow-execute")
  build()
  const healthy = verify()
  assert.equal(healthy.status, 0, healthy.stderr + healthy.stdout)
  type GuideReport = { status: string; steps: [{ variants: ExampleResult[] }] }
  const report = JSON.parse(healthy.stdout) as GuideReport
  assert.equal(report.status, "pass")
  const variants: ExampleResult[] = report.steps[0].variants
  assert.deepEqual(variants.map((item) => item.framework).sort(), ["react", "solid"])
  for (const variant of variants)
    assert.match(variant.checks[0]!.detail!, /Passed 6 interaction steps/)
  const react = resolve(root, "site/audience.react.tsx")
  await writeFile(
    react,
    (await readFile(react, "utf8")).replace('activation="manual"', 'activation="automatic"'),
  )
  const stale = verify()
  assert.notEqual(stale.status, 0)
  assert.match(stale.stdout, /current publication|rebuild|docs build/i)
  build()
  const regression = verify()
  assert.notEqual(regression.status, 0)
  const results = (JSON.parse(regression.stdout) as GuideReport).steps[0].variants
  assert.match(results.find((item) => item.framework === "react")!.checks[0]!.detail!, /Action 4/)
  assert.equal(results.find((item) => item.framework === "solid")!.checks[0]!.status, "passed")
})
