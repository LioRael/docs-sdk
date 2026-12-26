import assert from "node:assert/strict"
import { mkdtemp, mkdir, rm, writeFile, readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { docsSdkGuides } from "@docs-sdk-dev/cli/project-guide"
import {
  adaptProject,
  guidePackages,
  projectGuideURL,
  type ProjectGuide,
  type ProjectReading,
} from "@docs-sdk-dev/core/adaptive"
import { inferProjectContext } from "@docs-sdk-dev/core/project-context"

const guides: ProjectGuide[] = [
  {
    id: "current",
    title: "New guide",
    href: "/new/",
    when: ["all", { framework: "react" }, ["not", { integration: "next" }]],
    requires: { orchard: "^2.3.0" },
    install: { "@orchard/kit": "2.3.6" },
  },
  {
    id: "previous",
    title: "Older release",
    href: "/old/",
    when: { framework: "react" },
    requires: { orchard: "^1.0.0" },
  },
]
test("guide selection uses Context, ranks installed releases and never guesses from intersecting ranges", () => {
  const profile = inferProjectContext(
    {
      packageManager: "pnpm@10",
      dependencies: { react: "19", orchard: "^1.0.0 || ^2.0.0", secret: "file:./private" },
      scripts: { custom: "ignore" },
    },
    guidePackages(guides),
  )
  assert.equal(adaptProject(profile, guides).status, "review")
  assert.equal(adaptProject(profile, guides).command, undefined)
  const current = adaptProject({ ...profile, installed: { orchard: "2.3.6" } }, guides)
  assert.equal(current.guide?.id, "current")
  assert.equal(current.command, "pnpm add @orchard/kit@2.3.6")
  assert.equal(current.checks[0]?.source, "installed")
  assert.equal(
    adaptProject({ ...profile, installed: { orchard: "1.3.4" } }, guides).guide?.id,
    "previous",
  )
  assert.equal(
    adaptProject({ ...profile, installed: { orchard: "3.0.0" } }, guides).status,
    "conflict",
  )
  assert.equal(adaptProject(profile, guides, { framework: "solid" }).status, "unmatched")
  assert.equal(
    adaptProject({ ...profile, dependencies: { orchard: "^2.3.3" } }, guides, {
      packageManager: "yarn",
    }).command,
    "yarn add @orchard/kit@2.3.6",
  )
  assert.doesNotMatch(JSON.stringify(profile), /private|secret|ignore/)
})

test("unsafe selectors cannot produce install arguments, diagnostic leaks or unsafe guide URLs", () => {
  const profile = inferProjectContext(
    {
      packageManager: "bun",
      dependencies: {
        react: "19.3.1",
        orchard: "2.3.0",
        "@orchard/kit": "git+https://token@example.com/private",
      },
    },
    guidePackages(guides),
  )
  const result = adaptProject(profile, guides)
  assert.equal(result.command, undefined)
  assert.equal(result.status, "review")
  assert.doesNotMatch(JSON.stringify([profile, result]), /private|token|example\.com/)
  assert.equal(
    projectGuideURL("/guide/?edition=4#install", {
      packageManager: "pnpm",
      framework: "solid",
      directory: "/private",
    }),
    "/guide/?edition=4&pm=pnpm&ctx.framework=solid#install",
  )
  for (const href of [
    "//evil.test",
    "/\\evil.test/",
    "https://token@host.example",
    "data:text/plain,a",
    "javascript:alert(1)",
    "/..//somewhere",
  ])
    assert.throws(() => projectGuideURL(href, {}))
  assert.throws(() => projectGuideURL("/guide/", { framework: "bad value" }))
  const invalid: Record<string, string>[] = [
    { "--script": "1.0.0" },
    { "a;b": "1.0.0" },
    { kit: "$(echo hi)" },
    { kit: "^1.0.0" },
  ]
  for (const install of invalid) assert.throws(() => guidePackages([{ ...guides[0]!, install }]))
})

test("the SDK guide uses host manifests and distinguishes App, Pages and unknown routers", async () => {
  const sdk = docsSdkGuides()
  const manifest = async (name: string) =>
    JSON.parse(await readFile("packages/" + name + "/package.json", "utf8")) as {
      version: string
      peerDependencies: Record<string, string>
    }
  const next = await manifest("next")
  const profile = inferProjectContext(
    {
      packageManager: "npm",
      dependencies: { next: "16.5.2", react: "19.3.1", "react-dom": "19.3.1" },
    },
    guidePackages(sdk),
  )
  assert.equal(adaptProject(profile, sdk).guide?.id, "router")
  const reading = adaptProject(profile, sdk, { router: "app" })
  assert.equal(reading.guide?.id, "next")
  assert.equal(
    reading.checks.find((c) => c.package === "next")?.required,
    next.peerDependencies.next,
  )
  assert.ok(reading.command?.includes("@docs-sdk-dev/next@" + next.version))
  const pages = adaptProject(profile, sdk, { router: "pages" })
  assert.equal(pages.guide?.href, "/sdk/reader/")
  assert.doesNotMatch(pages.command!, /\/next/)
  assert.equal(
    adaptProject(profile, docsSdkGuides("zh-CN"), { router: "app" }).guide?.href,
    "/zh-CN/framework/hosts/next-existing/",
  )
  const older = adaptProject({ ...profile, installed: { "@docs-sdk-dev/core": "0.1.0" } }, sdk, {
    router: "app",
  })
  assert.equal(older.status, "conflict")
  assert.equal(older.command, undefined)
  const astro = adaptProject(
    inferProjectContext({ dependencies: { astro: "7.5.0", vite: "7.0.0" } }),
    sdk,
  )
  assert.equal(astro.guide?.id, "astro")
  assert.equal(astro.status, "conflict")
})

test("the read-only connect operation checks actual workspace packages without running project code", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-adapt-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const app = join(root, "shop")
  await mkdir(join(app, "src/app"), { recursive: true })
  await mkdir(join(root, "node_modules/next"), { recursive: true })
  await writeFile(
    join(root, "node_modules/next/package.json"),
    JSON.stringify({ name: "next", version: "16.5.1" }),
  )
  await writeFile(join(root, "pnpm-lock.yaml"), "")
  await writeFile(
    join(app, "package.json"),
    JSON.stringify({
      name: "internal-private",
      scripts: { postinstall: "exit 73" },
      dependencies: { next: "^16", react: "19.3.1", "react-dom": "19.3.1" },
    }),
  )
  const request = parseCommand("connect", ["--adapt", "--from", "shop", "--guide", "local"])
  assert.ok(request)
  const before = await readdir(app)
  const response = await execute(root, request, ["read"], false)
  assert.equal(response.status, "ok", JSON.stringify(response.diagnostics))
  const result = response.result as { url: string; reading: ProjectReading; diff: string }
  assert.equal(result.reading.guide?.id, "next")
  assert.equal(result.reading.status, "match")
  assert.equal(result.reading.checks.find((c) => c.package === "next")?.source, "installed")
  assert.match(result.diff, /pnpm add .*@docs-sdk-dev\/next@/)
  assert.match(result.url, /next-existing\/\?pm=pnpm/)
  assert.doesNotMatch(result.url, /16\.5|shop|internal/)
  assert.deepEqual(await readdir(app), before)
})
