import { expect, test } from "@playwright/test"
import { openDocs } from "@docs-sdk-dev/reader"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { servePreview } from "../packages/cli/src/dev.ts"

test("a pinned Reader and static HTML expose the projection while live variants replace it", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/projection-consumers-"))
  const noJS = await browser.newContext({ javaScriptEnabled: false })
  let server: Awaited<ReturnType<typeof servePreview>> | undefined
  try {
    const fixture = resolve("tests/fixtures/example-projections")
    const modules = resolve("tests/fixtures/registered-examples/site")
    await cp(modules, join(root, "site"), { recursive: true })
    await cp(join(fixture, "docs.config.ts"), join(root, "docs.config.ts"))
    await writeFile(
      join(root, "site/theme.tsx"),
      `import { defineTheme } from "@docs-sdk-dev/solid/theme"
export default defineTheme({ navigationPreset: "sidebar", slots: {
  "navigation.filters": ({ dimensionControls }) => dimensionControls?.("navigation.filters", "framework"),
} })`,
    )
    await mkdir(join(root, "catalog/print"), { recursive: true })
    await cp(join(fixture, "example.meta.json"), join(root, "catalog/print/example.meta.json"))
    await cp(join(modules, "react.tsx"), join(root, "catalog/print/print.tsx"))
    const pages = join(root, "content/pages/guide")
    await mkdir(pages, { recursive: true })
    await writeFile(
      join(pages, "drawing.mdx"),
      '# Drawing\n\n<Choice field="framework" />\n\n<Example ref="drawing" />\n',
    )
    await writeFile(
      join(pages, "fallbacks.mdx"),
      '# Fallbacks\n\n<Example ref="drawing" context={{"framework":"solid"}} locked={["framework"]} />\n\n<Example ref="legacy" />\n\n<Example ref="printed" />\n',
    )
    const revision = (
      JSON.parse(
        execFileSync(
          process.execPath,
          [resolve("packages/cli/dist/cli.js"), "build", "--root", root, "--json"],
          { encoding: "utf8" },
        ),
      ) as { inventoryRevision: string }
    ).inventoryRevision
    const site = join(root, "dist/site")
    const reader = await openDocs({
      revision,
      host: {
        readBytes: (path) => readFile(join(site, path)),
        sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
      },
    })
    const drawing = await reader.read("guide/drawing", { section: "body" })
    expect(drawing.status).toBe("exact")
    if (drawing.status !== "exact") throw Error("Missing drawing section")
    expect(drawing.value.markdown).toContain("**Prismatic contour**")
    expect(drawing.value.markdown).toContain("draw --contour")
    expect(drawing.value.markdown).not.toContain("verdigris")
    const generated = await reader.read("reference/plate", { section: "drawing" })
    if (generated.status !== "exact") throw Error("Missing generated example section")
    expect(generated.value.markdown).toContain("**Prismatic contour**")
    expect(generated.value.markdown).toContain("draw --contour")
    const fallbacks = await reader.read("guide/fallbacks")
    if (fallbacks.status !== "exact") throw Error("Missing fallback document")
    for (const word of ["ochre", "sienna"]) {
      expect(fallbacks.value.markdown).toContain("**" + word + "**")
    }
    expect(
      (await reader.search("prismatic contour")).some(
        (hit) => hit.route === "/guide/drawing/#body",
      ),
    ).toBe(true)

    server = await servePreview(root, { port: 0 })
    const address = (path: string) => new URL(path, server!.url).href
    const staticPage = await noJS.newPage()
    await staticPage.goto(address("/guide/drawing/"))
    await expect(
      staticPage.locator("strong").filter({ hasText: "Prismatic contour" }),
    ).toBeVisible()
    await expect(staticPage.locator("pre code").filter({ hasText: "draw --contour" })).toBeVisible()
    await staticPage.goto(address("/reference/plate/"))
    await expect(
      staticPage.locator("strong").filter({ hasText: "Prismatic contour" }),
    ).toBeVisible()
    await staticPage.goto(address("/guide/fallbacks/"))
    for (const word of ["ochre", "sienna"]) {
      await expect(staticPage.locator("strong").filter({ hasText: word })).toBeVisible()
    }

    await page.goto(address("/guide/drawing/"))
    await expect(page.getByRole("button", { name: "react 0", exact: true })).toBeVisible()
    const choice = page.getByRole("main").getByRole("combobox", { name: "framework" })
    const filter = page.getByRole("combobox", { name: "Framework", exact: true })
    await choice.selectOption("vue")
    await expect(filter.locator('[data-slot="select-value"]')).toHaveText("vue")
    await expect(page.getByRole("button", { name: "vue 0", exact: true })).toBeVisible()
    await expect(page.locator("strong").filter({ hasText: "verdigris" })).toHaveCount(1)
    await expect(page.locator("strong").filter({ hasText: "verdigris" })).toBeHidden()
    await expect(page.getByText("Prismatic contour", { exact: true })).toHaveCount(0)
    await filter.click({ timeout: 7_000 })
    await page
      .getByRole("listbox")
      .getByRole("option", { name: "solid", exact: true })
      .click({ timeout: 7_000 })
    await expect(choice).toHaveValue("solid")
    await expect(page.locator("strong").filter({ hasText: "ochre" })).toHaveCount(1)
    await expect(page.locator("strong").filter({ hasText: "ochre" })).toBeHidden()
    await expect(page.getByText("verdigris", { exact: true })).toHaveCount(0)
    await choice.selectOption("react")
    await expect(page.locator("pre code").filter({ hasText: "draw --contour" })).toHaveCount(1)
    await expect(page.locator("pre code").filter({ hasText: "draw --contour" })).toBeHidden()
    await page.getByRole("button", { name: "react 0", exact: true }).click()
    await expect(page.getByRole("button", { name: "react 1", exact: true })).toBeVisible()

    expect(fallbacks.value.markdown).toContain("**Printed ultramarine**")
    await expect(
      staticPage.locator("strong").filter({ hasText: "Printed ultramarine" }),
    ).toBeVisible()
  } finally {
    await noJS.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
