import { cp, mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"
import { expect, type APIResponse, type Page } from "@playwright/test"

export const referenceRoute = "/guide/reference/"
export const referenceIdentity = { scope: "guide", id: "reference" }
export const referenceText = "The documented options belong to the publication."
export const alpineRoute = "/guide/reference-inputs/regions/europe/alpine/"
export const fieldRoute = "/guide/reference-inputs/regions/europe/field-check/"
export const fieldContext = {
  inspectionMode: "field",
  inspectionDetail: "calibration",
}
export const fieldQuery = "?ctx.inspectionMode=field&ctx.inspectionDetail=calibration"
export const coastalRoute = "/guide/reference-inputs/regions/europe/coastal/"
export const alpineText = "The Alpine station verifies the anemometer every 12 days."
export const coastalText = "The Coastal station verifies the anemometer every 24 days."

export async function copyReferencePublication(root: string, publicWorkflow = false) {
  await Promise.all(
    [
      "content/pages/guide/reference.mdx",
      "content/pages/guide/reference-inputs",
      "content/outlines/reference.outline.ts",
      "content/extensions/reference-reading.extension.ts",
    ].map(async (path) => {
      const target = join(root, path)
      await mkdir(dirname(target), { recursive: true })
      await cp(join("examples/next", path), target, { recursive: true })
    }),
  )
  if (publicWorkflow)
    await cp(
      "tests/fixtures/reference-workflow.mdx",
      join(root, "content/pages/guide/workflow.mdx"),
    )
}

export async function expectReferencePublication(page: Page, url: string) {
  expect((await page.goto(url))?.status()).toBe(200)
  await expect(page.getByRole("heading", { name: "Reference", exact: true })).toBeVisible()
  const main = page.getByRole("main")
  await expect(main.getByText(referenceText, { exact: false })).toBeVisible()
  await expect(
    main.getByText("The default request window is 30 seconds.", {
      exact: false,
    }),
  ).toBeVisible()
  await expect(main.getByText(alpineText, { exact: false })).toBeVisible()
  await expect(main.getByText("The identifier is BAR-16.", { exact: false })).toBeVisible()
}

export async function expectReferenceRoutes(page: Page, base: string) {
  await expectReferencePublication(page, base + referenceRoute + "#station-schedules")
  await expect(page.locator("#station-schedules")).toBeVisible()
  await expect(
    page
      .getByRole("navigation", { name: "On this page" })
      .getByRole("link", { name: "Station schedules" }),
  ).toHaveAttribute("href", "#station-schedules")
  await page.getByRole("main").getByRole("link", { name: "Alpine station", exact: true }).click()
  await expect(page).toHaveURL(base + alpineRoute)
  await expect(page.getByRole("heading", { name: "Inspection interval" }).first()).toBeVisible()
  await expect(page.getByText(alpineText, { exact: true })).toBeVisible()
  expect((await page.goto(base + coastalRoute + "#interval"))?.status()).toBe(200)
  await expect(page.getByText(coastalText, { exact: true })).toBeVisible()
}

export function expectReferenceMarkdown(markdown: string) {
  expect(markdown).toContain(referenceText)
  expect(markdown).toContain("The default request window is 30 seconds.")
  expect(markdown).toContain(alpineText)
  expect(markdown).toContain("The identifier is BAR-16.")
  expect(markdown).toMatch(/^## Station schedules$/m)
  expect(markdown).not.toContain("<Include")
}

export async function expectReferenceResponse(response: APIResponse) {
  expect(response.status()).toBe(200)
  expectReferenceMarkdown(await response.text())
}

export function expectReferenceSearch(hits: readonly { route: string; title: string }[]) {
  expect(hits).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        route: expect.stringMatching(/\/guide\/reference\/?(?:#.*)?$/),
        title: "Reference",
      }),
      expect.objectContaining({
        route: expect.stringMatching(/\/regions\/europe\/alpine\/?(?:#.*)?$/),
        title: "Alpine station",
      }),
      expect.objectContaining({
        route: expect.stringMatching(/\/regions\/europe\/coastal\/?(?:#.*)?$/),
        title: "Coastal station",
      }),
    ]),
  )
}

export async function expectReferenceTabs(page: Page) {
  await page.getByRole("tab", { name: "Advanced", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Overrides", exact: true })).toBeVisible()
  await expect(
    page.getByText("The default configuration is ready to use.", {
      exact: true,
    }),
  ).toBeHidden()
  await page.getByRole("tab", { name: "Defaults", exact: true }).press("Enter")
  await expect(
    page.getByText("The default configuration is ready to use.", {
      exact: true,
    }),
  ).toBeVisible()
}

export function expectReferenceFieldProjection(markdown: string) {
  expect(markdown).toContain("Record the field calibration reading.")
  expect(markdown).not.toContain("Review the station record from the desk.")
  expect(markdown).not.toContain("Inspect the station in person.")
}

export async function expectReferenceFieldResponse(response: APIResponse) {
  expect(response.status()).toBe(200)
  expectReferenceFieldProjection(await response.text())
}

export async function expectConditionalDocument(missing: APIResponse, selected: APIResponse) {
  expect(missing.status()).toBe(404)
  expect(selected.status()).toBe(200)
  expect(await selected.text()).toContain("Record the serial number before adjusting the sensor.")
}
