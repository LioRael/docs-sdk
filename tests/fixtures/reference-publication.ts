import { cp, mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"
import { expect, type Page } from "@playwright/test"

export const referenceRoute = "/guide/reference/"
export const referenceIdentity = { scope: "guide", id: "reference" }
export const referenceText = "The documented options belong to the publication."

export async function copyReferencePublication(root: string) {
  await Promise.all(
    [
      "content/pages/guide/reference.mdx",
      "content/pages/guide/reference-inputs/defaults.doc.json",
      "content/pages/guide/reference-inputs/overrides.md",
      "content/outlines/reference.outline.ts",
    ].map(
      async (path) => {
        const target = join(root, path)
        await mkdir(dirname(target), { recursive: true })
        await cp(join("examples/next", path), target)
      },
    ),
  )
}

export async function expectReferencePublication(page: Page, url: string) {
  expect((await page.goto(url))?.status()).toBe(200)
  await expect(page.getByRole("heading", { name: "Reference", exact: true })).toBeVisible()
  await expect(page.getByText(referenceText, { exact: false })).toBeVisible()
  await expect(page.getByText("The default request window is 30 seconds.", { exact: false })).toBeVisible()
}
