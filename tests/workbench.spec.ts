import { test, expect, type TestInfo } from "@playwright/test"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { serveDev } from "../packages/cli/dist/dev.js"

async function startWorkbench(root: string, info: TestInfo) {
  const startup = 120_000
  const remaining = info.timeout
  const started = performance.now()
  info.setTimeout(remaining + startup)
  const server = await test.step(
    "Build and start the development site",
    () => serveDev(root, { port: 0, workbench: true, log() {} }),
    { timeout: startup },
  )
  info.setTimeout(remaining + Math.ceil(performance.now() - started))
  return server
}

test("Workbench reviews, writes, restores and detects concurrent source edits", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/workbench-"))
  const directory = join(root, "content/pages/guides")
  const file = join(directory, "start.md")
  await mkdir(directory, { recursive: true })
  const original = "# Start\n\nFirst version.\n"
  await writeFile(file, original)
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const server = await startWorkbench(root, info)
  try {
    await page.goto(new URL("/__docs/workbench", server.url).href)
    const editor = page.getByRole("textbox", { name: "Page source" })
    await expect(editor).toHaveValue(original)
    const updated = original.replace("First", "Second")
    await editor.fill(updated)
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByRole("status")).toHaveText("Preview ready.")
    expect(await readFile(file, "utf8")).toBe(original)
    const applied = page.waitForResponse((response) =>
      response.url().endsWith("/__docs/workbench/apply"),
    )
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    const saved = await applied
    expect(saved.ok()).toBe(true)
    const replay = await page.request.post(saved.url(), {
      headers: { origin: new URL(saved.url()).origin },
      data: saved.request().postDataJSON(),
    })
    expect(replay.ok()).toBe(true)
    expect((await replay.json()).status).toBe("already-current")
    await expect(page.getByRole("status")).toContainText("Saved")
    expect(await readFile(file, "utf8")).toBe(updated)
    await page.getByRole("button", { name: "Restore previous text" }).click()
    await expect(editor).toHaveValue(original)
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByRole("status")).toHaveText("Preview ready.")
    await writeFile(file, "# Concurrent edit\n")
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    await expect(page.getByRole("status")).toContainText("changed")
    expect(await readFile(file, "utf8")).toBe("# Concurrent edit\n")
    const foreign = await fetch(new URL("/__docs/workbench/source", server.url), {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://example.test" },
      body: JSON.stringify({ file: "content/pages/guides/start.md" }),
    })
    expect(foreign.status).toBe(403)
    expect(await readFile(join(root, "dist/site/guides/start/index.html"), "utf8")).not.toContain(
      "/__docs/workbench",
    )
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("Workbench edits typed template fields, reorders sections and scaffolds a generated document", async ({
  page,
}, info) => {
  const root = await mkdtemp(resolve(".docs-sdk/workbench-schema-"))
  const directory = join(root, "content/pages/guide")
  const template = join(root, "content/templates")
  await mkdir(directory, { recursive: true })
  await mkdir(template, { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await writeFile(
    join(template, "topic.template.json"),
    JSON.stringify({
      id: "topic",
      sections: [
        { id: "lead", field: "summary", required: true },
        { id: "footer", markdown: "Footer" },
      ],
    }),
  )
  const file = join(directory, "topic.doc.json")
  await writeFile(
    file,
    JSON.stringify({
      kind: "template",
      template: "topic",
      title: "Authored topic",
      data: { summary: "Original" },
    }),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"
export default { collections: [{ id: "auto",
    from: defineSource({ load: () => ({ records: [{ id: "news", title: "Generated news", data: {} }] }) }), template: {
      id: "article", source: "docs.config.ts", sections: [{ id: "body", build: () => ({ markdown: "News item" }) }] } }] }`,
  )
  const server = await startWorkbench(root, info)
  try {
    await page.goto(new URL("/__docs/workbench", server.url).href)
    const documents = page.getByRole("navigation", { name: "Documents" })
    await expect(documents.locator('[aria-current="page"]')).toBeEnabled()
    const topic = documents.getByRole("button", { name: /Authored topic/ })
    if (!(await topic.isVisible()))
      await documents
        .locator("summary")
        .filter({ hasText: /^guide$/ })
        .click()
    await topic.press("Enter")
    await page.getByLabel("summary", { exact: true }).fill("Edited from the schema form")
    await page.getByRole("button", { name: "Move footer earlier" }).click()
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByRole("status")).toHaveText("Preview ready.")
    const requestsAfterReview: string[] = []
    page.on("request", (request) => requestsAfterReview.push(new URL(request.url()).pathname))
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    await expect(page.getByRole("status")).toContainText("Saved")
    expect(requestsAfterReview).not.toContain("/__docs/workbench/source")
    const edited = JSON.parse(await readFile(file, "utf8"))
    expect(edited.data.summary).toBe("Edited from the schema form")
    expect(edited.sectionOrder).toEqual(["footer", "lead"])
    const generated = documents.getByRole("button", { name: /Generated news/ })
    if (!(await generated.isVisible()))
      await documents
        .locator("summary")
        .filter({ hasText: /^auto$/ })
        .click()
    await generated.press("Enter")
    await expect(generated).toHaveAttribute("aria-current", "page")
    await page.getByRole("button", { name: "Preview changes" }).click()
    await expect(page.getByRole("status")).toHaveText("Preview ready.")
    requestsAfterReview.length = 0
    await page.getByRole("button", { name: "Save reviewed changes" }).click()
    await expect(page.getByRole("status")).toContainText("Saved")
    expect(requestsAfterReview).not.toContain("/__docs/workbench/source")
    const overlay = JSON.parse(
      await readFile(join(root, "content/pages/auto/news.doc.json"), "utf8"),
    )
    expect(overlay.kind).toBe("overlay")
    expect(overlay.upstreamRevision).toMatch(/^[0-9a-f]{64}$/)
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})
