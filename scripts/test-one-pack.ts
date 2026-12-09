import { installPacked, packedRelease } from "./packed-install.js"
import assert from "node:assert/strict"
import { execFileSync, spawn, type ChildProcess } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createProject } from "create-docs-sdk"

// The One CLI is a single binary that bundles React and its toolchain, so it is not an npm dependency.
try {
  execFileSync("one", ["--version"], { stdio: "ignore" })
} catch {
  throw new Error(
    "The One CLI is required. Install it with `curl -fsSL https://onestack.dev/install.sh | sh`.",
  )
}

const scratch = await mkdtemp(join(tmpdir(), "docs-one-install-"))
const canonical = "https://docs.example.test"
const port = 4800 + Math.floor(Math.random() * 400)
const origin = `http://127.0.0.1:${port}`
const sdk = ["cli", "core", "reader", "web", "node", "react", "one"]

function run(command: string, args: string[], cwd: string) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  })
}

async function serve(project: string) {
  const server = spawn("one", ["serve"], {
    cwd: project,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "inherit"],
  })
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error("one serve exited.")
    const ready = await fetch(origin + "/").then(
      () => true,
      () => false,
    )
    if (ready) return server
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  server.kill()
  throw new Error("one serve did not start.")
}

async function writeFixture(project: string) {
  await writeFile(
    join(project, "fixture-access.mjs"),
    `import { defineAccess } from "@docs-sdk-dev/core/access"
export const access = defineAccess({
  context: request => ({ allowed: request.headers.get("x-fixture-member") === "member" }),
  policies: { member: ({ allowed }) => allowed },
})
`,
  )
  await writeFile(
    join(project, "docs.config.ts"),
    `import { defineConfig } from "@docs-sdk-dev/node/config"
import { access } from "./fixture-access.mjs"
export default defineConfig({
  access,
  site: { url: ${JSON.stringify(canonical)}, persistenceId: "docs.test.one" },
  redirects: [{ from: "/old-guide/", to: "/guide/introduction/" }],
  urls: { editions: "values", omitDefaults: true },
  dimensions: { language: { role: "locale", values: ["en", "fr"], default: "en" } },
})
`,
  )
  const guide = join(project, "content/guide")
  await mkdir(join(guide, "@language=fr"), { recursive: true })
  await writeFile(join(guide, "localized.md"), "# Localized guide\n\nEnglish text.\n")
  await writeFile(
    join(guide, "@language=fr/localized.md"),
    "---\nderivedFrom: {document: guide/localized, context: {language: en}}\n---\n\n# Guide français\n\nTexte français.\n",
  )
  await writeFile(
    join(guide, "capability.mdx"),
    `---
dimensionDefinitions:
  inputMethod:
    kind: preference
    values: [first, second]
    default: first
---

# Shared capability fixture

## Install the reader

<Tabs context="inputMethod">
<Tab title="First" value="first">Readable before interaction.</Tab>
<Tab title="Second" value="second">The second panel remains addressable.</Tab>
</Tabs>
`,
  )
  await writeFile(
    join(guide, "author.tsx"),
    `import type { NativePageProps } from "@docs-sdk-dev/react/server"
import { content } from "@docs-sdk-dev/core/content"
export const meta = { title: "Native authoring", description: "A packed One page." }
export const body = content.group([content.heading("Portable body"), content.paragraph("Published without a JSX reader.")])
export default function Page({ children, document }: NativePageProps) {
  return <section data-packed-native={document.identity.id}>{children}</section>
}
`,
  )
  await writeFile(
    join(guide, "access-fixture.md"),
    "---\naccess: member\n---\n\n# Scoped inspection\n\nThe authorization fixture contains a private inspection marker.\n",
  )
  // A request-time route reads each page from the publication view the request may see.
  await writeFile(
    join(project, "lib/member-docs.ts"),
    `import { watchFile } from "one"
import { createDocs, openAccessPublication, publicPublication } from "@docs-sdk-dev/one/server"
import { access } from "../fixture-access.mjs"

const file = ".docs-sdk/web-publication.json"
export const memberDocs = createDocs({
  publicPublication: publicPublication(file),
  accessPublication: openAccessPublication(".docs-sdk/private-publication.json", access),
  watch: () => watchFile(file),
})
`,
  )
  await writeFile(
    join(project, "fixture-access.d.mts"),
    'export declare const access: import("@docs-sdk-dev/core/access").AccessDefinition\n',
  )
  await mkdir(join(project, "routes/members"), { recursive: true })
  await writeFile(
    join(project, "routes/members/[...slug]+ssr.tsx"),
    `import { useLoader, type LoaderProps } from "one"
import { memberDocs } from "../../lib/member-docs"
import { DocsRoute } from "../../lib/docs-page"

export async function loader({ params, request }: LoaderProps<{ slug: string[] }>) {
  return request ? memberDocs.loadPageForRequest(params.slug, request) : null
}

export default function Page() {
  return <DocsRoute data={useLoader(loader)} />
}
`,
  )
  await writeFile(
    join(project, "build.mjs"),
    `import { buildOne } from "@docs-sdk-dev/one/build"
import { routes } from "./one-routes.mjs"

const result = await buildOne(process.argv.slice(2), undefined, {
  routes,
  privateOutput: ".docs-sdk/private-publication.json",
})
console.log(\`Prepared \${result.documents} documentation pages.\`)
`,
  )
}

let server: ChildProcess | undefined
try {
  const packed = packedRelease(scratch)
  const archives = new Map(packed.map(({ name, file }) => [name, file]))
  const tarball = (name: string) =>
    packed.find((record) => record.name === name || record.name === "@docs-sdk-dev/" + name)!.file
  const project = join(scratch, "starter-one")
  await createProject(project, { framework: "one" })
  assert.ok(existsSync(join(project, ".npmrc")))
  await writeFixture(project)
  installPacked(project, archives, [...sdk.map(tarball), tarball("create-docs-sdk")])

  // One supplies React, Solid stays out, and Next and Vite are never installed.
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import assert from "node:assert/strict"
for (const name of ["react", "react-dom", "solid-js", "next", "vite", "@docs-sdk-dev/site", "@docs-sdk-dev/solid", "@docs-sdk-dev/next"])
  assert.throws(() => import.meta.resolve(name), { code: "ERR_MODULE_NOT_FOUND" }, name)
const reader = JSON.parse(await (await import("node:fs/promises")).readFile("node_modules/@docs-sdk-dev/reader/package.json", "utf8"))
assert.deepEqual(reader.dependencies ?? {}, {})`,
    ],
    project,
  )

  console.log(run("npm", ["run", "build"], project))
  const html = (path: string) => readFile(join(project, "dist/assets", path), "utf8")
  assert.match(await html("guide/capability.html"), /Readable before interaction/)
  assert.match(await html("guide/author.html"), /data-packed-native="author"/)
  assert.match(await html("fr/guide/localized.html"), /Guide français/)
  assert.match(await html("index.html"), /<title>Introduction · Documentation<\/title>/)
  assert.ok(!existsSync(join(project, "dist/assets/guide/access-fixture.html")))
  const publicPublication = await readFile(join(project, ".docs-sdk/web-publication.json"), "utf8")
  assert.doesNotMatch(publicPublication, /private inspection marker/)
  for (const asset of await import("node:fs/promises").then(({ readdir }) =>
    readdir(join(project, "dist"), { recursive: true }),
  ))
    if (/\.(js|html|json)$/.test(asset))
      assert.doesNotMatch(
        await readFile(join(project, "dist", asset), "utf8"),
        /private inspection marker/,
        asset,
      )
  console.log(run("npm", ["run", "check"], project).split("\n").slice(-2).join("\n"))

  server = await serve(project)
  const get = (path: string, init?: RequestInit) =>
    fetch(origin + path, { redirect: "manual", ...init })
  assert.equal((await get("/guide/capability/")).status, 200)
  assert.equal((await get("/guide/no-such-document/")).status, 404)
  const redirect = await get("/old-guide/")
  assert.ok([301, 308].includes(redirect.status))
  assert.equal(new URL(redirect.headers.get("location")!).pathname, "/guide/introduction/")
  const markdown = await get("/guide/capability/", { headers: { accept: "text/markdown" } })
  assert.match(markdown.headers.get("content-type") ?? "", /^text\/markdown/)
  assert.match(await markdown.text(), /# Shared capability fixture/)
  const search = (await (await get("/api/search?q=install%20the%20reader")).json()) as {
    route: string
  }[]
  assert.ok(search.some(({ route }) => route.startsWith("/guide/capability/")))
  assert.deepEqual(await (await get("/api/search?q=private%20inspection%20marker")).json(), [])
  const agent = await get("/api/agent/guide/capability")
  assert.equal(agent.status, 200)
  assert.equal((await get("/api/markdown/guide/access-fixture")).status, 404)
  const robots = await (await get("/robots.txt")).text()
  assert.ok(robots.includes(`Sitemap: ${canonical}/sitemap.xml`))
  const sitemap = await (await get("/sitemap.xml")).text()
  assert.ok(sitemap.includes(`<loc>${canonical}/guide/introduction/</loc>`))
  assert.ok(!sitemap.includes("access-fixture"))

  // Access control: the same request route renders the private page only for a member.
  const anonymous = await (await get("/members/guide/access-fixture/")).text()
  assert.doesNotMatch(anonymous, /private inspection marker/)
  const member = await (
    await get("/members/guide/access-fixture/", { headers: { "x-fixture-member": "member" } })
  ).text()
  assert.match(member, /private inspection marker/)
  assert.match(member.split("</head>")[0]!, /name="robots" content="noindex/)

  if (process.env.DOCS_FRAMEWORK_BROWSER === "1") {
    const { chromium, expect } = await import("@playwright/test")
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage()
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      await page.goto(origin + "/guide/capability/")
      await page.evaluate(() => Reflect.set(window, "softNavigation", true))
      await page.getByRole("tab", { name: "Second", exact: true }).click()
      await expect(page.getByText("The second panel remains addressable.")).toBeVisible()
      await expect(page).toHaveURL(/ctx\.inputMethod=second/)
      await page
        .getByRole("button", { name: /^Search/ })
        .first()
        .click()
      const dialog = page.getByRole("dialog")
      await dialog
        .getByRole("combobox", { name: /search (query|documentation)/i })
        .fill("install the reader")
      await expect(
        dialog.getByRole("option", { name: /Shared capability fixture/ }).first(),
      ).toBeVisible()
      // The first Escape clears the query and the second closes the dialog.
      await page.keyboard.press("Escape")
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
      await page.locator('a[href="/guide/author/"]:visible').first().click()
      await expect(page.getByRole("heading", { name: "Portable body" })).toBeVisible()
      await expect(page).toHaveTitle(/Native authoring/)
      assert.ok(await page.evaluate(() => Reflect.get(window, "softNavigation") === true))
      await page.getByRole("button", { name: "Dark" }).first().click()
      await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "dark")
      await page.reload()
      await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "dark")
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  }
  console.log("Verified the installed One host.")
} finally {
  server?.kill()
  if (process.env.DOCS_KEEP_SCRATCH !== "1") await rm(scratch, { recursive: true, force: true })
  else console.log("Kept " + scratch)
}
