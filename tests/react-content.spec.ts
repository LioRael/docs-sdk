import { test, expect } from "@playwright/test"
import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { promisify } from "node:util"
import { createProject } from "create-docs-sdk"

const run = promisify(execFile)

test("a React consumer composes static content and controls interactive content parts", async ({
  browser,
  page,
}) => {
  test.setTimeout(120_000)
  const directory = await mkdtemp(join(tmpdir(), "docs-react-content-"))
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", PORT: "0" }
  try {
    await createProject(directory, { framework: "react" })
    await symlink(resolve("node_modules"), join(directory, "node_modules"), "dir")
    await writeFile(
      join(directory, "content/guide/custom-content.tsx"),
      `
      import { Callout, FileList, Heading, Table } from "@docs-sdk-dev/react/content"
      import type { NativePageProps } from "@docs-sdk-dev/react/server"
      import { content } from "@docs-sdk-dev/core/content"
      export const meta = { title: "Custom content" }
      export const body = content.paragraph("Portable document body.")
      export default function Page({ children }: NativePageProps) {
        return <>
          <Heading.Root depth={3} anchor="consumer-é">Consumer structure</Heading.Root>
          <Heading.Anchor anchor="consumer-é">Jump to structure</Heading.Anchor>
          <Callout.Root><Callout.Title>Source status</Callout.Title><Callout.Content>Published</Callout.Content></Callout.Root>
          <Table.Root>
            <caption>Supported files</caption>
            <Table.Header><Table.Row><Table.HeaderCell scope="col">File</Table.HeaderCell></Table.Row></Table.Header>
            <Table.Body><Table.Row><Table.Cell>README.md</Table.Cell></Table.Row></Table.Body>
          </Table.Root>
          <FileList.Root><FileList.Node><FileList.Branch>
            <FileList.Label>source directory</FileList.Label>
            <FileList.Children><FileList.Node>guide.ts</FileList.Node></FileList.Children>
          </FileList.Branch></FileList.Node></FileList.Root>
          {children}
        </>
      }
    `,
    )
    await writeFile(
      join(directory, "content/guide/authored-accordion.mdx"),
      `# Authored accordion

<Accordions>
<Accordion title="Overview" id="overview">
The overview stays portable.
</Accordion>
<Accordion title="Installation detail" id="installation-panel">

## Installation commands

Commands stay reachable from a fragment inside the group.
</Accordion>
</Accordions>
`,
    )
    await writeFile(
      join(directory, "content/guide/custom-controls.tsx"),
      `
      import { useEffect, useMemo, useState } from "react"
      import { createAgent } from "@ui-sdk/react/agent"
      import { Button } from "@ui-sdk/react/button"
      import {
        Accordion, CodeBlock, FileTree, Heading, MediaZoom, PackageInstall, Playground,
        createCodeBlockBehavior, createHeadingBehavior, ReferencePreview, usePlaygroundBehavior, useReferencePreview,
      } from "@docs-sdk-dev/react/content/client"
      export const meta = { title: "Custom controls" }
      export const interactive = true
      export const projection = { markdown: "The interactive control guide." }
      const controls = { source: "demo.tsx", export: "Example", props: [{ name: "visible", type: "boolean", kind: "boolean" as const, value: false }] }
      const loadPreview = (reference: string, signal: AbortSignal) => new Promise<string>(resolve => {
        const timer = setTimeout(() => resolve(reference + " reference"), reference === "old" ? 800 : 50)
        signal.addEventListener("abort", () => clearTimeout(timer), { once: true })
      })
      export default function Page() {
        const [manager, setManager] = useState<string | null>("npm")
        const code = useMemo(() => createCodeBlockBehavior(() => ({ value: "first line\\nsecond line" })), [])
        const heading = useMemo(() => createHeadingBehavior("notes-é", () => new URL(location.href)), [])
        const widget = usePlaygroundBehavior(controls)
        const [referenceOpen, setReferenceOpen] = useState(false)
        const [reference, setReference] = useState("old")
        const preview = useReferencePreview(reference, referenceOpen, loadPreview)
        useEffect(() => {
          const agent = createAgent()
          const host = window as Window & { contentCopyAgent?: () => Promise<unknown> }
          host.contentCopyAgent = async () => {
            const copy = agent.snapshot().find(part => part.label === "Copy Bun command")
            if (!copy || !copy.actions.includes("copy")) throw new Error("Copy command is unavailable")
            return agent.act({ steps: [{ ref: copy.ref, action: "copy" }] })
          }
          return () => { delete host.contentCopyAgent }
        }, [])
        return <>
          <Heading.Root depth={3} anchor="notes-é">Local notes</Heading.Root>
          <Heading.CopyTrigger behavior={heading}>Copy heading URL</Heading.CopyTrigger>
          <PackageInstall.Root value={manager} onValueChange={setManager}>
            <PackageInstall.List aria-label="Package managers">
              <PackageInstall.Trigger value="npm">npm</PackageInstall.Trigger>
              <PackageInstall.Trigger value="bun">Bun</PackageInstall.Trigger>
            </PackageInstall.List>
            <PackageInstall.Panel value="npm"><PackageInstall.Command value="npm install example" /></PackageInstall.Panel>
            <PackageInstall.Panel value="bun">
              <PackageInstall.Command value="bun add example" />
              <PackageInstall.CopyTrigger value="bun add example">Copy Bun command</PackageInstall.CopyTrigger>
            </PackageInstall.Panel>
          </PackageInstall.Root>
          <Accordion.Root aria-label="Details about content">
            <Accordion.Item value="contracts">
              <Accordion.Header><Accordion.Trigger>Rendering contracts</Accordion.Trigger></Accordion.Header>
              <Accordion.Panel>Portable source is preserved.</Accordion.Panel>
            </Accordion.Item>
          </Accordion.Root>
          <FileTree.Root aria-label="File explorer">
            <FileTree.Node value="src">
              <FileTree.Label>src</FileTree.Label>
              <FileTree.Children><FileTree.Node value="src/index.ts"><FileTree.Label>index.ts</FileTree.Label></FileTree.Node></FileTree.Children>
            </FileTree.Node>
          </FileTree.Root>
          <MediaZoom.Root>
            <MediaZoom.Trigger>Enlarge diagram</MediaZoom.Trigger>
            <MediaZoom.Preview>
              <MediaZoom.Title>Architecture diagram</MediaZoom.Title>
              <MediaZoom.Close>Close diagram</MediaZoom.Close>
            </MediaZoom.Preview>
          </MediaZoom.Root>
          <ReferencePreview.Root open={referenceOpen} onOpenChange={setReferenceOpen}>
            <ReferencePreview.Trigger>Preview reading reference</ReferencePreview.Trigger>
            <ReferencePreview.Content aria-label="Reading reference preview">
              <Button onClick={() => setReference("current")}>Use current reference</Button>
              <output>{preview.status === "ready" ? preview.markdown : preview.status}</output>
              <ReferencePreview.Close>Close preview</ReferencePreview.Close>
            </ReferencePreview.Content>
          </ReferencePreview.Root>
          <ReferencePreview.Inline title="Installation" href="/guide/install/" endpoint="/excerpt.json" />
          <CodeBlock.Root behavior={code}>
            <CodeBlock.CollapseTrigger>Toggle source</CodeBlock.CollapseTrigger>
            <CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport>
          </CodeBlock.Root>
          <Playground.Preview>{widget.values.visible ? "Visible preview" : "Hidden preview"}</Playground.Preview>
          <Playground.Reset onClick={() => widget.set("visible", true)}>Show preview</Playground.Reset>
          <Playground.Reset onClick={widget.reset}>Reset preview</Playground.Reset>
        </>
      }
    `,
    )
    await run(process.execPath, [resolve("packages/cli/dist/cli.js"), "prepare-web"], {
      cwd: directory,
      env,
    })
    await run(process.execPath, ["build.mjs"], { cwd: directory, env })
    const server = spawn(process.execPath, ["server.mjs"], {
      cwd: directory,
      env,
      stdio: ["ignore", "pipe", "inherit"],
    })
    const closed = once(server, "exit")
    try {
      const lines = createInterface({ input: server.stdout })
      const [line] = await Promise.race([
        once(lines, "line") as Promise<[string]>,
        closed.then(([code]) => {
          throw new Error("The React host exited before listening: " + code)
        }),
      ])
      lines.close()
      const origin = /http:\/\/localhost:\d+/.exec(line)?.[0]
      expect(origin).toBeTruthy()
      const staticContext = await browser.newContext({ javaScriptEnabled: false })
      try {
        const staticPage = await staticContext.newPage()
        await staticPage.goto(origin + "/guide/custom-content/")
        await expect(
          staticPage.getByRole("heading", { level: 3, name: "Consumer structure" }),
        ).toBeVisible()
        await expect(staticPage.getByRole("link", { name: "Jump to structure" })).toHaveAttribute(
          "href",
          "#consumer-%C3%A9",
        )
        await expect(staticPage.getByRole("note")).toContainText("Published")
        await expect(
          staticPage.getByRole("table", { name: "Supported files" }).getByRole("columnheader"),
        ).toHaveText("File")
        await staticPage.getByText("source directory").click()
        await expect(staticPage.getByText("guide.ts", { exact: true })).toBeVisible()
        await expect(staticPage.getByText("Portable document body.")).toBeVisible()
        await staticPage.goto(origin + "/guide/authored-accordion/")
        const fallback = staticPage
          .locator("details")
          .filter({ has: staticPage.locator("#installation-panel") })
        await fallback.locator("summary").click()
        await expect(fallback.locator("#installation-commands")).toBeVisible()
      } finally {
        await staticContext.close()
      }

      await page.goto(origin + "/guide/authored-accordion/#installation-commands")
      await expect(page.getByRole("button", { name: "Installation detail" })).toHaveAttribute(
        "aria-expanded",
        "true",
      )
      await expect(page.locator("#installation-panel #installation-commands")).toBeVisible()
      await page.getByRole("button", { name: "Overview" }).press("Enter")
      await expect(page.getByRole("button", { name: "Installation detail" })).toHaveAttribute(
        "aria-expanded",
        "false",
      )
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin })
      await page.goto(origin + "/guide/custom-controls/")
      await page.getByRole("button", { name: "Copy heading URL" }).press("Enter")
      await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe(origin + "/guide/custom-controls/#notes-%C3%A9")
      await page.getByRole("tab", { name: "npm" }).press("ArrowRight")
      await expect(page.getByRole("tab", { name: "Bun" })).toHaveAttribute("aria-selected", "true")
      await expect(page.getByRole("button", { name: "Copy Bun command" })).toBeVisible()
      await page.evaluate(() =>
        (window as unknown as { contentCopyAgent: () => Promise<unknown> }).contentCopyAgent(),
      )
      await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe("bun add example")
      await page.getByRole("button", { name: "Rendering contracts" }).press("Space")
      await expect(page.getByText("Portable source is preserved.")).toBeVisible()
      const src = page.getByRole("treeitem", { name: "src" })
      await src.press("ArrowRight")
      await expect(page.getByRole("treeitem", { name: "index.ts" })).toBeVisible()
      const enlarge = page.getByRole("button", { name: "Enlarge diagram" })
      await enlarge.press("Enter")
      await expect(page.getByRole("dialog", { name: "Architecture diagram" })).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(enlarge).toBeFocused()
      await page.getByRole("button", { name: "Preview reading reference" }).press("Enter")
      await page.getByRole("button", { name: "Use current reference" }).click()
      await expect(page.getByText("current reference", { exact: true })).toBeVisible()
      await expect(page.getByText("old reference", { exact: true })).toHaveCount(0)
      await page.getByRole("button", { name: "Close preview" }).click()
      await page.route("**/excerpt.json", (route) =>
        route.fulfill({ json: { markdown: "Install the client." } }),
      )
      await page.route("**/excerpt.json", (route) => route.fulfill({ status: 503 }), { times: 1 })
      const inline = page.getByRole("button", { name: "Preview Installation" })
      await inline.click()
      await expect(page.getByText("Reference unavailable.")).toBeVisible()
      await page.getByRole("button", { name: "Retry", exact: true }).press("Enter")
      await expect(page.getByText("Install the client.", { exact: true })).toBeVisible()
      await expect(inline).toBeFocused()
      await page.getByRole("button", { name: "Toggle source" }).press("Space")
      await expect(page.getByText("first line second line")).toBeHidden()
      await page.getByRole("button", { name: "Show preview" }).press("Enter")
      await expect(page.getByText("Visible preview", { exact: true })).toBeVisible()
      await page.getByRole("button", { name: "Reset preview" }).press("Enter")
      await expect(page.getByText("Hidden preview", { exact: true })).toBeVisible()
    } finally {
      server.kill()
      await closed
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
