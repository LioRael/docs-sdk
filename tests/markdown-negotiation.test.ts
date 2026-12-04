import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { prefersMarkdown } from "../packages/site/src/published-file.ts"
import { buildSite } from "../packages/site/src/build.ts"
import { serveSite } from "../packages/site/src/site-server.ts"
import { serveDev } from "../packages/cli/src/dev.ts"

test("a request prefers Markdown only when it names text/markdown at least as highly as HTML", () => {
  assert.equal(prefersMarkdown("text/markdown"), true)
  assert.equal(prefersMarkdown("text/markdown, text/html;q=0.8"), true)
  assert.equal(
    prefersMarkdown("text/html, text/markdown"),
    true,
    "equal weight goes to the representation named for agents",
  )
  assert.equal(
    prefersMarkdown("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"),
    false,
    "a browser's header",
  )
  assert.equal(prefersMarkdown("text/html, text/markdown;q=0.5"), false)
  assert.equal(prefersMarkdown("*/*"), false)
  assert.equal(prefersMarkdown("text/markdown;q=0"), false)
  assert.equal(prefersMarkdown(undefined), false)
})

test("docs start and docs dev answer a page route with its Markdown when the request prefers it", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/markdown-negotiation-"))
  const closeServers: (() => void | Promise<void>)[] = []
  t.after(async () => {
    for (const close of closeServers.reverse()) await close()
    await rm(root, { recursive: true, force: true })
  })
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(root, "package.json"),
    '{"type":"module","name":"negotiation-fixture","version":"1.0.0"}',
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineConfig } from "@docs-sdk-dev/site/config"
export default defineConfig({ site: { title: "Negotiation", url: "https://example.test/manual" } })`,
  )
  await writeFile(
    join(root, "content/pages/guide/intro.md"),
    "# Introduction\n\nRead this first.\n",
  )
  const { directory } = await buildSite(root, { ssr: true })
  const published = await readFile(join(root, directory, "content/guide/intro/index.md"), "utf8")

  const { url, close } = await serveSite(root, { port: 0, host: "127.0.0.1" })
  closeServers.push(close)
  const page = new URL("manual/guide/intro/", url)
  const markdown = await fetch(page, { headers: { accept: "text/markdown" } })
  assert.equal(markdown.status, 200)
  assert.equal(markdown.headers.get("content-type"), "text/markdown; charset=utf-8")
  assert.equal(markdown.headers.get("content-location"), "/manual/content/guide/intro/index.md")
  assert.match(markdown.headers.get("vary") ?? "", /\bAccept\b/)
  assert.equal(await markdown.text(), published)
  const html = await fetch(page, {
    headers: { accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
  })
  assert.equal(html.headers.get("content-type"), "text/html; charset=utf-8")
  assert.match(
    html.headers.get("vary") ?? "",
    /\bAccept\b/,
    "caches keep the two representations apart",
  )
  assert.match(await html.text(), /<h1[^>]*>Introduction<\/h1>/)
  const head = await fetch(page, { method: "HEAD", headers: { accept: "text/markdown" } })
  assert.equal(head.headers.get("content-type"), "text/markdown; charset=utf-8")

  const dev = await serveDev(root, { port: 0, log() {} })
  closeServers.push(() => dev.close())
  const fromDev = await fetch(new URL("manual/guide/intro/", dev.url), {
    headers: { accept: "text/markdown" },
  })
  assert.equal(fromDev.headers.get("content-type"), "text/markdown; charset=utf-8")
  assert.match(await fromDev.text(), /^# Introduction/m)
  const devHtml = await fetch(new URL("manual/guide/intro/", dev.url))
  assert.match(devHtml.headers.get("content-type") ?? "", /^text\/html/)
  assert.match(await devHtml.text(), /Introduction/)
})
