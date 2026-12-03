import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { serveSite } from "@docs-sdk-dev/site/server"

test("the Solid Site renders and safely hydrates an opt-in React preview", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/site-island-preview-"))
  let server: Awaited<ReturnType<typeof serveSite>> | undefined
  let releaseClient!: () => void
  const clientPaused = new Promise<void>((done) => {
    releaseClient = done
  })
  try {
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await mkdir(resolve(root, "site"))
    await writeFile(
      resolve(root, "docs.config.ts"),
      `
import { defineConfig, defineComponent } from "@docs-sdk-dev/site/config"
export default defineConfig({ components: [
  defineComponent({ name: "Counter", framework: "react", web: "site/counter.ts", activation: "interaction", preload: "intent", markdown: () => "Portable counter preview." }),
  defineComponent({ name: "Notice", web: "site/notice.tsx", activation: "interaction", preload: "eager", markdown: () => "Portable notice." }),
] })
`,
    )
    await writeFile(
      resolve(root, "content/pages/guide/start.md"),
      "---\norder: 1\n---\n# Start\n\nA readable document.\n",
    )
    await writeFile(
      resolve(root, "content/pages/guide/preview.mdx"),
      "---\norder: 2\n---\n# Preview\n\n<Counter />\n\n<Notice />\n",
    )
    await writeFile(
      resolve(root, "site/notice.tsx"),
      "export default function Notice() { return <p>Solid notice</p> }",
    )
    await writeFile(
      resolve(root, "site/counter.ts"),
      `
import { createElement, useState } from "react"
export default function Counter() {
  const [count, setCount] = useState(0)
  return createElement("button", { onClick: () => setCount(value => value + 1) }, "Server counter " + count)
}
`,
    )
    await writeFile(
      resolve(root, "site/theme.tsx"),
      `
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import Counter from "./counter.ts"
export default defineTheme({ islandPreviews: {
  Counter: { adapter: "react-preview", revision: "1", render: () => renderToString(createElement(Counter)) },
} })
`,
    )
    await writeFile(
      resolve(root, "site/theme-client.ts"),
      `
import { createElement } from "react"
import { createRoot, hydrateRoot } from "react-dom/client"
import { createIslandLoader } from "@docs-sdk-dev/solid/islands"
export const islandLoaders = { Counter: createIslandLoader({
  id: "react-preview",
  mount({ module, host }) { const root = createRoot(host); root.render(createElement(module)); return { dispose: () => root.unmount() } },
  hydrate({ module, host }) { const root = hydrateRoot(host, createElement(module)); return { dispose: () => root.unmount() } },
}, () => import("./counter.ts").then(module => module.default), { revision: "1" }) }
`,
    )
    await buildSite(root, { ssr: true })
    const staticHtml = await readFile(resolve(root, "dist/site/guide/preview/index.html"), "utf8")
    expect(staticHtml).toContain('data-docs-ssr-adapter="react-preview"')
    expect(staticHtml).toContain("Server counter 0")
    expect(staticHtml).toContain("data-docs-island-hint")
    server = await serveSite(root, { host: "127.0.0.1", port: 0 })
    const url = new URL("guide/preview/", server.url).href
    const saveData = await request.get(url, { headers: { "Save-Data": "on" } })
    expect(saveData.headers().vary).toContain("Save-Data")
    expect(await saveData.text()).not.toContain("data-docs-island-hint")
    await page.route("**/assets/client-*.js", async (route) => {
      await clientPaused
      await route.continue()
    })
    await page.goto(new URL("guide/start/", server.url).href, { waitUntil: "commit" })
    const next = page.locator("a[data-docs-prefetch]")
    await expect(next).toHaveAttribute("href", "/guide/preview/")
    await expect(page.getByRole("button", { name: "Search" })).toBeVisible()
    const path = (
      JSON.parse((await next.getAttribute("data-docs-prefetch"))!) as { files: { href: string }[] }
    ).files[0]!.href
    const prefetch = page.waitForRequest((asset) => new URL(asset.url()).pathname === "/" + path, {
      timeout: 10_000,
    })
    await next.focus()
    releaseClient()
    await prefetch
    await expect(page).toHaveURL(/\/guide\/start\/$/)
    await next.press("Enter")
    const counter = page.getByRole("button", { name: "Server counter 0" })
    const original = await counter.elementHandle()
    await page.getByRole("button", { name: "Open Counter" }).click()
    await expect(page.locator("[data-docs-mounted]")).toHaveCount(1)
    expect(await original?.evaluate((node) => node.isConnected)).toBe(true)
    await counter.click()
    await expect(page.getByRole("button", { name: "Server counter 1" })).toBeVisible()
  } finally {
    releaseClient()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
