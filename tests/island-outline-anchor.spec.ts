import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { serveSite } from "@docs-sdk-dev/site/server"

test("an island keeps the published outline fragment through activation and updates", async ({
  page,
}) => {
  test.setTimeout(60_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/island-outline-anchor-"))
  let server: Awaited<ReturnType<typeof serveSite>> | undefined
  try {
    await mkdir(resolve(root, "content/pages"), { recursive: true })
    await mkdir(resolve(root, "site"))
    await writeFile(
      resolve(root, "docs.config.ts"),
      `import { defineConfig, defineComponent } from "@docs-sdk-dev/site/config"
export default defineConfig({ components: [defineComponent({
  name: "Counter",
  web: "site/counter.tsx",
  activation: "interaction",
  markdown: () => "## Portable options\\n\\nRead the portable options.",
})] })`,
    )
    await writeFile(
      resolve(root, "content/pages/start.mdx"),
      "# Start\n\n## Overview\n\nThe counter is interactive.\n\n<Counter />\n",
    )
    await writeFile(
      resolve(root, "site/counter.tsx"),
      `export default function Counter() {
  return <button id="portable-options" onClick={event => {
    const duplicate = document.createElement("span")
    duplicate.id = "portable-options"
    duplicate.textContent = "Updated counter"
    event.currentTarget.after(duplicate)
  }}>Update counter</button>
}`,
    )
    await buildSite(root, { ssr: true })
    server = await serveSite(root, { host: "127.0.0.1", port: 0 })
    await page.goto(new URL("start/", server.url).href)
    const target = page.locator("#portable-options")
    const fragment = page
      .getByRole("navigation", { name: "On this page" })
      .getByRole("link", { name: "Portable options" })
    await expect(fragment).toBeVisible()
    await expect(target).toBeVisible()

    await page.getByRole("button", { name: "Open Counter" }).click()
    const counter = page.getByRole("button", { name: "Update counter" })
    await expect(counter).toBeVisible()
    await expect(target).toHaveCount(1)
    await expect(target).toHaveText("Portable options")
    await counter.click()
    await expect(page.getByText("Updated counter")).toBeVisible()
    await expect(target).toHaveCount(1)
    await fragment.click()
    await expect(page).toHaveURL(/#portable-options$/)
    await expect(target).toBeVisible()
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
