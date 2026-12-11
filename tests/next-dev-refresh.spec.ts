import { expect, test } from "@playwright/test"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { createServer } from "node:net"
import { appendFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { createInterface } from "node:readline"
import { createProject } from "../packages/create/src/index.ts"

const filler = Array.from(
  { length: 60 },
  (_, index) => `Paragraph ${index + 1} keeps this page long enough to scroll.`,
).join("\n\n")

test("next dev refreshes an open page in place after a content edit and shows build failures", async ({
  page,
}) => {
  test.setTimeout(180_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/next-dev-refresh-"))
  await createProject(root, { framework: "next" })
  const guide = resolve(root, "content/guide/introduction.md")
  const native = resolve(root, "content/guide/native.tsx")
  const nativeRoute = resolve(root, "app/(docs-sdk-native)/guide/native/page.js")
  const nativeStamp = async () => (await stat(nativeRoute, { bigint: true })).ino
  const nativeBefore = `import { content } from "@docs-sdk-dev/core/content"
export const meta = { title: "Native refresh probe", layout: "full" }
export const body = content.group([content.paragraph("Portable body")])
export default function View({ children }) {
  return <div><p>Native view before edit.</p>{children}</div>
}
`
  await writeFile(native, nativeBefore)
  const declarations = () => readFile(resolve(root, ".docs-sdk/project.d.ts"), "utf8")
  await appendFile(guide, `\n${filler}\n`)
  const original = await readFile(guide, "utf8")
  const probe = createServer().listen(0, "127.0.0.1")
  await once(probe, "listening")
  const address = probe.address()
  if (!address || typeof address === "string") throw new Error("Expected a loopback port.")
  await new Promise<void>((done, fail) => probe.close((error) => (error ? fail(error) : done())))
  const child = spawn(
    process.execPath,
    ["dev.mjs", "--hostname", "127.0.0.1", "--port", String(address.port)],
    {
      cwd: root,
      env: { ...process.env, NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  )
  const closed = once(child, "exit")
  const errors: Buffer[] = []
  child.stderr?.on("data", (data: Buffer) => errors.push(data))
  try {
    let ready = false
    for await (const line of createInterface({ input: child.stdout! }))
      if (line.includes("Ready in")) {
        ready = true
        break
      }
    expect(ready, Buffer.concat(errors).toString()).toBe(true)
    const origin = `http://localhost:${address.port}`
    await page.goto(origin + "/guide/native/")
    await expect(page.getByText("Native view before edit.")).toBeVisible()
    const initialNativeRoute = await nativeStamp()

    const events = page.waitForResponse((response) => response.url().endsWith("/__docs/events"))
    await page.goto(origin + "/guide/introduction/")
    await expect(page.getByRole("heading", { level: 1, name: "Introduction" })).toBeVisible()
    expect((await events).ok()).toBe(true)
    expect(await declarations()).toContain('"/guide/introduction/"')
    const article = page.locator("main")
    await article.evaluate((element) => {
      ;(window as unknown as { docsMarker: boolean }).docsMarker = true
      element.scrollTo(0, 900)
    })
    const scroll = await article.evaluate((element) => element.scrollTop)
    expect(scroll).toBe(900)
    const marked = () =>
      page.evaluate(() => (window as unknown as { docsMarker?: boolean }).docsMarker === true)

    await writeFile(guide, original + "\n## Live authoring anchor\n\nAppended live text.\n")
    await expect(page.getByText("Appended live text.")).toHaveCount(1, { timeout: 60_000 })
    await expect.poll(declarations).toContain('"live-authoring-anchor"')
    expect(await nativeStamp()).toBe(initialNativeRoute)
    const lastGoodTypes = await declarations()
    expect(await marked(), "the document was not reloaded").toBe(true)
    await expect.poll(() => article.evaluate((element) => element.scrollTop)).toBe(scroll)

    // A failed build keeps the last good page and shows its error until a fix lands.
    await writeFile(guide, original + "\n[Broken](/guide/missing/)\n")
    const alert = page.getByRole("alert").filter({ hasText: "Build failed" })
    await expect(alert).toBeVisible({ timeout: 60_000 })
    await expect(alert).toContainText("DOCS_REFERENCE_UNKNOWN")
    expect(await declarations()).toBe(lastGoodTypes)
    await expect(page.getByText("Appended live text.")).toHaveCount(1)
    await writeFile(guide, original + "\n## Recovered authoring anchor\n\nFixed live text.\n")
    await expect(page.getByText("Fixed live text.")).toHaveCount(1, { timeout: 60_000 })
    await expect(alert).toHaveCount(0)
    await expect.poll(declarations).toContain('"recovered-authoring-anchor"')
    expect(await declarations()).not.toContain('"live-authoring-anchor"')
    expect(await marked(), "the document was not reloaded").toBe(true)

    await page.goto(origin + "/guide/native/")
    await writeFile(native, nativeBefore.replace("before edit", "after edit"))
    await expect(page.getByText("Native view after edit.")).toBeVisible({ timeout: 60_000 })
    expect(await nativeStamp()).toBe(initialNativeRoute)
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM")
    await closed
    await rm(root, { recursive: true, force: true })
  }
})
