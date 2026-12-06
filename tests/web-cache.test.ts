import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { publish, withWeb } from "../packages/cli/src/web.ts"
import { impact } from "../packages/cli/src/impact.ts"

async function tree(directory: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {}
  for (const entry of await readdir(directory, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    files[path.slice(directory.length)] = createHash("sha256")
      .update(await readFile(path))
      .digest("hex")
  }
  return files
}

test("a fresh process validates nested CSS imports and URL assets before reusing a bundle", async (t) => {
  const parent = resolve(".docs-sdk")
  await mkdir(parent, { recursive: true })
  const fixture = await mkdtemp(join(parent, "css-cache-"))
  t.after(() => rm(fixture, { recursive: true, force: true }))
  await mkdir(join(fixture, "theme"))
  await writeFile(join(fixture, "example.ts"), 'import "./entry.css"; export default () => null')
  await writeFile(join(fixture, "entry.css"), '@import "./theme/colors.css";')
  await writeFile(join(fixture, "theme/colors.css"), '@import "./tokens.css";')
  const tokens = join(fixture, "theme/tokens.css")
  const css = (color: string) => `:root { --probe: ${color}; background-image: url("./tile.svg") }`
  const tile = join(fixture, "theme/tile.svg")
  await writeFile(tile, '<svg xmlns="http://www.w3.org/2000/svg"><title>first</title></svg>')
  await writeFile(tokens, css("green"))
  const build = async () => {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import { buildSiteAssets } from "@docs-sdk-dev/site/adapter"
      import { mkdtemp, readdir, readFile } from "node:fs/promises"
      import { join, resolve } from "node:path"
      const stage = await mkdtemp(resolve("stage-"))
      const result = await buildSiteAssets(process.cwd(), stage, undefined, ["example.ts"], { directory: resolve("cache"), toolchain: "test" })
      const assets = join(stage, "public/assets")
      const styles = (await readdir(assets)).filter(name => name.endsWith(".css"))
      console.log(JSON.stringify([result.cache, (await Promise.all(styles.map(file => readFile(join(assets, file), "utf8")))).join("")]))
    `,
      ],
      { cwd: fixture },
    )
    return JSON.parse(stdout) as [string, string]
  }
  const [cold, first] = await build()
  assert.equal(cold, "miss")
  assert.match(first, /--probe:green/)
  assert.deepEqual(await build(), ["hit", first])
  await writeFile(tokens, css("orange"))
  const [edited, second] = await build()
  assert.equal(edited, "miss")
  assert.match(second, /--probe:orange/)
  await writeFile(tile, '<svg xmlns="http://www.w3.org/2000/svg"><title>second</title></svg>')
  const [assetEdit, third] = await build()
  assert.equal(assetEdit, "miss")
  assert.notEqual(third, second)
  await rm(tokens)
  await assert.rejects(build, /tokens\.css/)
  await writeFile(tokens, css("orange"))
  assert.deepEqual(await build(), ["hit", third])
})

test("cold and warm previews replay captured example styles and environment files", async (t) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/style-replay-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await copyPlayground(root)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const example = join(root, "site/examples/callout.tsx")
  await writeFile(
    example,
    'import "../theme/entry.css"\n' +
      (await readFile(example, "utf8")).replace(
        'title="Before publishing"',
        "title={import.meta.env.VITE_DOCS_REPLAY_EDITION}",
      ),
  )
  const environment = join(root, ".env.production")
  await writeFile(environment, "VITE_DOCS_REPLAY_EDITION=CapturedSummer")
  const theme = join(root, "site/theme")
  await mkdir(theme)
  await writeFile(join(theme, "entry.css"), '@import "/site/theme/colors.css";')
  await writeFile(
    join(theme, "colors.css"),
    ':root { --edition: summer; background-image: url("./tile.svg") }',
  )
  await writeFile(
    join(theme, "tile.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg"><title>summer</title></svg>',
  )
  const snapshot = await capture(root)
  const documents = await project(snapshot, await loadProject(root, snapshot)).compile()
  async function preview(
    expectedCache: "hit" | "miss",
    inputs = snapshot,
    edition = "summer",
    label = "CapturedSummer",
  ) {
    let files
    await withWeb(root, inputs, documents, async (web) => {
      assert.equal(web.cache, expectedCache)
      files = await tree(web.output)
      const assets = join(web.output, "assets")
      const entries = await readdir(assets)
      const styles = entries.filter((file) => file.endsWith(".css"))
      const css = (
        await Promise.all(styles.map((file) => readFile(join(assets, file), "utf8")))
      ).join("")
      assert.ok(css.includes("--edition:" + edition))
      const code = await Promise.all(
        entries
          .filter((file) => file.endsWith(".js"))
          .map((file) => readFile(join(assets, file), "utf8")),
      )
      assert.ok(
        code.some((file) => file.includes(label)),
        label,
      )
      for (const file of ["entry.css", "colors.css", "tile.svg"]) {
        const path = "site/theme/" + file
        assert.equal(web.projectionInputs[path], inputs.files.get(path)?.revision, path)
      }
    })
    return files
  }
  const before = await preview("miss")
  await rename(theme, join(root, "moved-theme"))
  await writeFile(environment, "VITE_DOCS_REPLAY_EDITION=CapturedWinter")
  await rm(join(root, ".docs-sdk/cache"), { recursive: true, force: true })
  assert.deepEqual(await preview("miss"), before)
  assert.deepEqual(await preview("hit"), before)
  await rename(join(root, "moved-theme"), theme)
  const winter = await capture(root)
  await rm(environment)
  const after = await preview("miss", winter, "summer", "CapturedWinter")
  assert.notDeepEqual(after, before)
  assert.deepEqual(await preview("hit", winter, "summer", "CapturedWinter"), after)
  assert.deepEqual(await preview("hit"), before)
  await writeFile(environment, "VITE_DOCS_REPLAY_EDITION=CapturedWinter")
  await writeFile(
    join(theme, "colors.css"),
    ':root { --edition: winter; background-image: url("./tile.svg") }',
  )
  assert.notDeepEqual(await preview("miss", await capture(root), "winter", "CapturedWinter"), after)
})

test("the web build cache reuses identical builds and misses on any bundled source edit", async () => {
  const source = process.cwd()
  await mkdir(resolve(source, ".docs-sdk"), { recursive: true })
  const fixture = await mkdtemp(resolve(source, ".docs-sdk/cache-"))
  try {
    await mkdir(resolve(fixture, "content/pages/guide"), { recursive: true })
    await mkdir(resolve(fixture, "site/examples"), { recursive: true })
    await writeFile(resolve(fixture, "package.json"), '{"type":"module"}')
    await writeFile(
      resolve(fixture, "docs.config.ts"),
      `import { defineExample } from "@docs-sdk-dev/core"
      export default { examples: [
        defineExample({ id: "callout", source: "site/examples/callout.tsx", markdown: "Callout" })
      ] }`,
    )
    await writeFile(
      resolve(fixture, "content/pages/guide/authoring.mdx"),
      [
        "# Authoring",
        "",
        '<Playground ref="callout" />',
        "",
        "```mermaid",
        "flowchart LR",
        "Source --> Publication",
        "```",
        "",
        "```math",
        "a^2 + b^2",
        "```",
      ].join("\n"),
    )
    await writeFile(
      resolve(fixture, "site/card.tsx"),
      "export const Card = () => <strong>Card</strong>",
    )
    await writeFile(
      resolve(fixture, "site/examples/callout.tsx"),
      'import { Card } from "../card.tsx"; export default () => <Card />',
    )
    const build = async () => {
      const snapshot = await capture(fixture)
      const definition = await loadProject(fixture, snapshot)
      const result = await publish(
        fixture,
        snapshot,
        await project(snapshot, definition).compile(),
        { contracts: definition.contracts },
      )
      return { cache: result.webCache, files: await tree(resolve(fixture, "dist/site/")) }
    }
    const first = await build()
    assert.equal(first.cache, "miss")
    const second = await build()
    assert.equal(second.cache, "hit")
    assert.deepEqual(second.files, first.files, "a cached build publishes the same bytes")

    const authoring = resolve(fixture, "content/pages/guide/authoring.mdx")
    const formulas = await readFile(authoring, "utf8")
    assert.ok(Object.keys(first.files).some((file) => file.includes("/assets/mermaid-")))
    await writeFile(authoring, formulas.replace("```mermaid", "```text"))
    const plain = await build()
    assert.equal(
      plain.cache,
      "miss",
      "removing the last Mermaid fence removes the browser enhancement from the Vite bundle",
    )
    assert.ok(!Object.keys(plain.files).some((file) => file.includes("/assets/mermaid-")))
    await writeFile(authoring, formulas.replace("```math", "```text"))
    assert.equal(
      (await build()).cache,
      "miss",
      "removing the last math fence selects the renderer without KaTeX",
    )
    await writeFile(authoring, formulas)
    assert.equal((await build()).cache, "hit", "restoring the math fence reuses its renderer")

    const card = resolve(fixture, "site/card.tsx")
    const original = await readFile(card, "utf8")
    const icon = join(fixture, "site/cover.png")
    const oldCover = Buffer.alloc(5000, 0xa1)
    await writeFile(icon, oldCover)
    const sign = join(fixture, "site/sign.json")
    await writeFile(sign, '{"label":"CAPTURED_JSON", "detail":"spaced raw value"}')
    await writeFile(
      card,
      `import { label } from "./sign.json"
      import raw from "./sign.json?raw"
      import cover from "./cover.png"
      ${original.replace("<strong>", '<strong data-label={label} data-source={raw} data-cover={cover} data-revision="CAPTURED_EXAMPLE">')}`,
    )
    const exampleEntry = join(fixture, "site/examples/callout.tsx")
    const exampleSource = await readFile(exampleEntry, "utf8")
    await writeFile(exampleEntry, exampleSource.replace("../card.tsx", "../card.js"))
    const captured = await capture(fixture)
    await rm(sign)
    await rename(icon, icon + ".moved")
    const pages = await project(captured, await loadProject(fixture, captured)).compile()
    await writeFile(card, original.replace("<strong>", '<strong data-revision="LATER_EXAMPLE">'))
    await rename(exampleEntry, exampleEntry + ".moved")
    await withWeb(fixture, captured, pages, async (web) => {
      const assets = join(web.output, "assets")
      const scripts = (await readdir(assets)).filter((name) => name.endsWith(".js"))
      const chunks = (
        await Promise.all(scripts.map((name) => readFile(join(assets, name), "utf8")))
      ).join("\n")
      assert.match(chunks, /CAPTURED_EXAMPLE/)
      assert.doesNotMatch(chunks, /LATER_EXAMPLE|LATER_JSON/)
      assert.match(chunks, /CAPTURED_JSON/)
      assert.match(chunks, /spaced raw value/)
      const manifest = JSON.parse(await readFile(join(web.output, ".vite/manifest.json"), "utf8"))
      const asset = manifest["site/cover.png"].file
      assert.ok(chunks.includes(asset.split("/").pop()))
      assert.deepEqual(await readFile(join(web.output, asset)), oldCover)
    })
    await rename(exampleEntry + ".moved", exampleEntry)
    await writeFile(exampleEntry, exampleSource)
    await writeFile(card, original.replace("<strong>", '<strong data-edited="">'))
    const edited = await build()
    assert.equal(
      edited.cache,
      "miss",
      "card.tsx is only imported by an example, and still invalidates",
    )
    await writeFile(card, original)
    assert.equal((await build()).cache, "hit", "reverting finds the earlier entry")

    process.env.DOCS_SDK_WEB_CACHE = "off"
    try {
      assert.equal((await build()).cache, "off")
    } finally {
      delete process.env.DOCS_SDK_WEB_CACHE
    }
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test("dotenv changes are attributed to web output without exposing private file revisions", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/env-impact-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/start.md"), "# Start\n")
  const environment = join(root, ".env.production")
  const text = "PRIVATE_RELEASE_NOTE=test-only\nVITE_DOCS_IMPACT_VALUE=first\n"
  await writeFile(environment, text)
  const snapshot = await capture(root)
  const documents = await project(snapshot, await loadProject(root, snapshot)).compile()
  await publish(root, snapshot, documents)
  assert.equal((await impact(root)).recommendation, "none")
  const site = join(root, "dist/site")
  const manifest = await readFile(join(site, "manifest.json"), "utf8")
  assert.equal(JSON.parse(manifest).snapshot.roles[".env.production"], "projection")
  assert.ok(!manifest.includes(snapshot.files.get(".env.production")!.revision))
  assert.ok(!manifest.includes("PRIVATE_RELEASE_NOTE"))

  await writeFile(environment, text.replace("first", "next"))
  for (const mode of ["files", "semantic"] as const) {
    const report = await impact(root, { mode })
    assert.equal(report.recommendation, "rebuild-all")
    assert.deepEqual(
      report.changes.map(({ path, change, attribution }) => [path, change, attribution]),
      [[".env.production", "modified", "projection"]],
    )
  }
  const inventory = await readFile(join(site, "artifacts.json"))
  const against = await impact(root, {
    against: site,
    baselinePin: createHash("sha256").update(inventory).digest("hex"),
  })
  assert.equal(against.coverage, "conservative")
  assert.equal(against.recommendation, "rebuild-all")
  assert.ok(against.unchecked?.includes(".env.production"))
  await rm(environment)
  const removed = await impact(root)
  assert.equal(removed.recommendation, "rebuild-all")
  assert.deepEqual(
    removed.changes.map(({ path, change, attribution }) => [path, change, attribution]),
    [[".env.production", "removed", "projection"]],
  )
  await writeFile(join(root, ".env.local"), "VITE_DOCS_IMPACT_VALUE=local\n")
  const added = await impact(root)
  assert.deepEqual(
    added.changes.map(({ path, change, attribution }) => [path, change, attribution]),
    [
      [".env.local", "added", "projection"],
      [".env.production", "removed", "projection"],
    ],
  )
})

test("a build's identity covers what it ships, so a changed adapter style or script is a new revision", async () => {
  const { buildSiteAssets } = await import("@docs-sdk-dev/site/adapter")
  const source = process.cwd()
  await mkdir(resolve(source, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(source, ".docs-sdk/identity-"))
  try {
    const cache = { directory: join(root, "cache"), toolchain: "t" }
    const build = async (css: string) => {
      const stage = await mkdtemp(join(root, "stage-"))
      return buildSiteAssets(source, stage, css, [], cache)
    }
    const first = await build("body { color: red }")
    const again = await build("body { color: red }")
    assert.deepEqual([first.cache, again.cache], ["miss", "hit"])
    assert.equal(
      again.identity,
      first.identity,
      "a cached build of the same inputs has the same identity",
    )
    assert.notEqual(
      (await build("body { color: blue }")).identity,
      first.identity,
      "a different stylesheet is a different build",
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("effective Vite environment and installed dependency bytes invalidate cached example chunks", async (t) => {
  const { buildSiteAssets } = await import("@docs-sdk-dev/site/adapter")
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(join(base, "cache-inputs-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dep = join(root, "node_modules/docs-cache-fixture")
  await mkdir(dep, { recursive: true })
  await writeFile(
    join(dep, "package.json"),
    JSON.stringify({ name: "docs-cache-fixture", type: "module", exports: "./index.js" }),
  )
  await writeFile(join(dep, "index.js"), 'export default "FIRST_PACKAGE_VALUE"')
  await writeFile(
    join(root, "example.ts"),
    'import label from "docs-cache-fixture"; export default () => label + import.meta.env.VITE_DOCS_CACHE_FIXTURE',
  )
  const env = join(root, ".env.production")
  await writeFile(env, "VITE_DOCS_CACHE_FIXTURE=FIRST_ENV_VALUE")
  const run = async () => {
    const stage = await mkdtemp(join(root, "stage-"))
    const built = await buildSiteAssets(root, stage, undefined, ["example.ts"], {
      directory: join(root, "cache"),
      toolchain: "same-lock",
    })
    const assets = join(stage, "public/assets")
    const chunk = (await readdir(assets)).find(
      (name) => name.startsWith("example-") && name.endsWith(".js"),
    )
    assert.ok(chunk)
    return { status: built.cache, text: await readFile(join(assets, chunk), "utf8") }
  }
  const first = await run()
  assert.match(first.text, /FIRST_PACKAGE_VALUE/)
  assert.match(first.text, /FIRST_ENV_VALUE/)
  assert.equal((await run()).status, "hit")
  await writeFile(env, "VITE_DOCS_CACHE_FIXTURE=NEW_ENV_VALUE")
  const environment = await run()
  assert.equal(environment.status, "miss")
  assert.match(environment.text, /NEW_ENV_VALUE/)
  await writeFile(join(dep, "index.js"), 'export default "NEW_PACKAGE_VALUE"')
  const installed = await run()
  assert.equal(installed.status, "miss")
  assert.match(installed.text, /NEW_PACKAGE_VALUE/)
})

test("a project-owned Solid theme composes default regions and updates on an imported theme change", async (t) => {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(join(base, "theme-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "site"))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "docs.config.ts"),
    "export const collections = () => ({})\nexport default { collections: Object.values(collections()) }\n",
  )
  await writeFile(join(root, "content/pages/guide/about.md"), "# About")
  const theme = join(root, "site/theme.tsx"),
    label = join(root, "site/label.ts")
  const branding = join(root, "site/branding")
  await mkdir(branding)
  await writeFile(join(branding, "index.ts"), 'export const label = "Visitor centre"')
  await writeFile(label, 'export { label } from "./branding"')
  await writeFile(join(branding, "edition.tsx"), 'export { edition } from "./caption.mjs"')
  await writeFile(join(branding, "caption.mts"), 'export { edition } from "./text.jsx"')
  await writeFile(
    join(branding, "text.tsx"),
    'import text from "./value.cjs"; export const edition = text',
  )
  await writeFile(join(branding, "value.cts"), 'module.exports = "Captured caption"')
  const poster = join(root, "site/poster.png")
  const capturedPoster = Buffer.alloc(5000, 0xca)
  const latestPoster = Buffer.alloc(5000, 0xfb)
  await writeFile(poster, capturedPoster)
  await writeFile(join(root, "site/pixel.png"), Buffer.from([0x80, 0xff]))
  const note = join(root, "site/note.txt")
  await writeFile(note, 'First "quoted" line\nSecond line')
  await writeFile(join(root, "site/footer.css"), "footer { --edition: summer }")
  await writeFile(
    theme,
    `import "./footer.css"
    import note from "/site/note.txt?raw"
    import poster from "./poster.png"
    import inlinePoster from "./poster.png?inline"
    import emittedPixel from "./pixel.png?no-inline"
    import pixel from "./pixel.png?url"
    import { edition } from "./branding/edition.js"
    import { label } from "./label"
    export default { Header: p => <header data-brand={p.locale}>{label}</header>,
      Footer: p => <div data-document={p.document.route}>{p.children}<aside>{note}</aside><small>{edition}</small><img src={poster}/><img src={pixel}/><img src={inlinePoster}/><img src={emittedPixel}/></div> }`,
  )
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const build = async () => {
    const result = await buildSite(root)
    return {
      ...result,
      html: await readFile(join(root, "dist/site/guide/about/index.html"), "utf8"),
    }
  }
  const snapshot = await capture(root)
  const docs = await project(snapshot, await loadProject(root, snapshot)).compile()
  const preview = async () => {
    let status: string | undefined
    await withWeb(root, snapshot, docs, async (web) => {
      const html = web.render(docs[0]!, docs, "preview", web.assets, { title: "Preview" })
      assert.match(html, /data-brand="en">Visitor centre/)
      assert.match(html, /First "quoted" line\nSecond line/)
      const url = /<img src="(\/assets\/poster-[^"]+\.png)"/.exec(html)?.[1]
      assert.ok(url)
      assert.deepEqual(await readFile(join(web.output, url)), capturedPoster)
      assert.ok(html.includes("data:image/png;base64,gP8="))
      assert.ok(html.includes("data:image/png;base64," + capturedPoster.toString("base64")))
      const forcedUrl = /<img src="(\/assets\/pixel-[^"]+\.png)"/.exec(html)?.[1]
      assert.ok(forcedUrl)
      assert.deepEqual(await readFile(join(web.output, forcedUrl)), Buffer.from([0x80, 0xff]))
      const themeSheet = web.assets.styles.at(-1)!
      assert.ok(html.includes(`href="${themeSheet}"`))
      assert.match(await readFile(join(web.output, themeSheet), "utf8"), /--edition:summer/)
      status = web.cache
    })
    return status
  }
  const outputs = async () => {
    let result
    await withWeb(root, snapshot, docs, async (web) => {
      assert.equal(web.cache, "miss")
      const html = web.render(docs[0]!, docs, "preview", web.assets, { title: "Preview" })
      assert.match(html, /<small>Captured caption/)
      result = { identity: web.identity, html, files: await tree(web.output) }
    })
    return result
  }
  const baseline = await outputs()
  await rm(join(root, ".docs-sdk/cache/web"), { recursive: true })
  await rename(join(root, "site"), join(root, "moved-site"))
  assert.deepEqual(await outputs(), baseline, "a cold replay works after the theme directory moves")
  await rename(join(root, "moved-site"), join(root, "site"))
  await writeFile(poster, latestPoster)
  await writeFile(note, "Updated note")
  await writeFile(label, 'export const label = "Later disk edit"')
  assert.equal(await preview(), "hit", "a warm preview checks the same captured revisions")
  const later = await build()
  assert.match(later.html, /data-brand="en">Later disk edit/)
  assert.match(later.html, /Updated note/)
  const publishedPoster = /<img src="(\/assets\/poster-[^"]+\.png)"/.exec(later.html)?.[1]
  assert.ok(publishedPoster)
  assert.deepEqual(await readFile(join(root, "dist/site", publishedPoster)), latestPoster)
  await writeFile(note, "Only the note changed")
  const { impact } = await import("../packages/cli/src/impact.ts")
  for (const options of [{}, { against: "dist/site" }]) {
    const report = await impact(root, options)
    assert.equal(report.recommendation, "rebuild-all")
    assert.deepEqual(report.changes, [
      { path: "site/note.txt", change: "modified", attribution: "projection" },
    ])
  }
  const noteOnly = await build()
  assert.equal(noteOnly.webCache, "miss")
  assert.match(noteOnly.html, /Only the note changed/)
  await writeFile(label, 'export const label = "Visitor centre"')
  const first = await build()
  assert.match(first.html, /data-brand="en">Visitor centre/)
  assert.match(first.html, /data-document="\/guide\/about\/"/)
  assert.match(first.html, /data-slot="docs-footer"/)
  assert.match(first.html, /href="\/manifest.json"/)
  assert.doesNotMatch(first.html, /class="bar"/)
  assert.equal((await build()).webCache, "hit")
  const typed = join(branding, "edition.ts")
  const emitted = join(branding, "edition.js")
  await writeFile(typed, 'export const edition = "TS caption"')
  const tsChoice = await build()
  assert.equal(tsChoice.webCache, "miss")
  assert.match(tsChoice.html, /<small>TS caption/)
  await writeFile(emitted, 'export const edition = "JS caption"')
  const jsChoice = await build()
  assert.equal(jsChoice.webCache, "miss")
  assert.match(jsChoice.html, /<small>JS caption/)
  await rm(typed)
  await rm(emitted)
  await build()
  const preferred = join(root, "site/label.js")
  await writeFile(preferred, 'export const label = "JavaScript edition"')
  const shadowed = await impact(root, { against: "dist/site" })
  assert.equal(shadowed.recommendation, "rebuild-all")
  assert.deepEqual(shadowed.changes, [
    { path: "site/label.js", change: "added", attribution: "projection" },
  ])
  const preferredBuild = await build()
  assert.equal(
    preferredBuild.webCache,
    "miss",
    "adding a higher-priority candidate invalidates the lower-priority bundle",
  )
  assert.match(preferredBuild.html, /data-brand="en">JavaScript edition/)
  await rm(join(root, ".docs-sdk/cache/web"), { recursive: true })
  assert.deepEqual(
    await outputs(),
    baseline,
    "a new higher-priority file cannot change the old snapshot",
  )
  await rm(preferred)
  await writeFile(label, 'export { label } from "./branding"')
  await writeFile(join(branding, "main.js"), 'export const label = "Package entry"')
  await writeFile(join(branding, "package.json"), '{"type":"module","main":"main.js"}')
  const directoryPackage = await build()
  assert.equal(directoryPackage.webCache, "miss")
  assert.match(directoryPackage.html, /data-brand="en">Package entry/)
  await writeFile(label, 'export const label = "Archive"')
  const changed = await build()
  assert.equal(changed.webCache, "miss")
  assert.match(changed.html, /data-brand="en">Archive/)
  await mkdir(join(root, "shared"))
  await writeFile(join(root, "shared/brand.ts"), 'export const label = "Museum"')
  await writeFile(label, 'export { label } from "../shared/brand"')
  await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":[]}')
  await assert.rejects(build, /Declare web module shared\/brand.ts in docs.inputs.json/)
  await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":["shared"]}')
  assert.match((await build()).html, /data-brand="en">Museum/)
  await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":[]}')
  await writeFile(label, 'export const label = "Library"')
  assert.match((await build()).html, /data-brand="en">Library/)
})
