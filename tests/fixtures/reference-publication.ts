import { cp, mkdir, readFile, writeFile } from "node:fs/promises"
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
export const toolReleases = [
  {
    route: "/guide/reference-inputs/tools/weather/v1/",
    identity: { scope: "guide/reference-inputs/tools/weather-kit/v1", id: "index" },
    text: "Field equipment: weather-kit v1.",
  },
  {
    route: "/guide/reference-inputs/tools/survey/v2/",
    identity: { scope: "guide/reference-inputs/tools/survey/v2", id: "index" },
    text: "Field equipment: survey v2.",
  },
  {
    route: "/guide/reference-inputs/tuples/pressure/standard/",
    identity: { scope: "guide/reference-inputs/tuples/pressure-meter/standard", id: "index" },
    text: "Field calibration: pressure-meter standard.",
  },
] as const
export const unavailableRelease = "/guide/reference-inputs/tools/weather/v2/"
export const coastalText = "The Coastal station verifies the anemometer every 24 days."
export const workshopRoute = "/guide/reference-inputs/receiver-workshop/"
export const workshopIdentity = { scope: "guide/reference-inputs/receiver-workshop", id: "index" }
export const benchIdentity = { ...workshopIdentity, id: "bench" }

export async function copyReferencePublication(
  root: string,
  { publicWorkflow = false, renderer = "react", privateAccess = false }: {
    privateAccess?: boolean
    publicWorkflow?: boolean
    renderer?: "solid" | "react"
  } = {},
) {
  await Promise.all(
    [
      "content/pages/guide/reference.mdx",
      "content/pages/guide/reference.meta.json",
      "content/pages/guide/reference-inputs",
      "content/outlines/reference.outline.ts",
      "content/extensions/reference-reading.extension.ts",
      "content/pages/guide/field-console.page.tsx",
    ].map(async (path) => {
      const target = join(root, path)
      await mkdir(dirname(target), { recursive: true })
      await cp(join("examples/next", path), target, { recursive: true })
    }),
  )
  if (renderer === "solid") {
    for (const source of [
      "content/pages/guide/field-console.page.tsx",
      "content/pages/guide/reference-inputs/body-override.render.tsx",
    ]) {
      const file = join(root, source)
      const contents = await readFile(file, "utf8")
      await writeFile(file, contents.replace("/** @jsxImportSource react */\n", "").replace('import("react").ReactNode', 'import("solid-js").JSX.Element'))
    }
  }
  if (privateAccess) await copyReferenceAccess(root)
  if (publicWorkflow)
    await cp(
      "tests/fixtures/reference-workflow.mdx",
      join(root, "content/pages/guide/workflow.mdx"),
    )
}

export async function expectReferencePublication(
  page: Page,
  url: string,
  { portableMarkdown = false } = {},
) {
  expect((await page.goto(url))?.status()).toBe(200)
  await expect(page.getByRole("heading", { name: "Reference", exact: true })).toBeVisible()
  const main = page.getByRole("main")
  await expect(main.getByText(referenceText, { exact: false })).toBeVisible()
  const snippet = main.locator("pre").filter({ hasText: "inspectionRetries = 3" })
  await expect(snippet).toBeVisible()
  if (portableMarkdown) {
    await expect(snippet).toContainText("highlight=1 lineNumbers=true")
  } else {
    await expect(snippet.locator('[data-docs-code-line~="highlight"]')).toHaveText(
      "export const inspectionRetries = 3",
    )
    await expect(snippet.locator('[data-docs-line="1"]')).toHaveCount(1)
  }
  await expect(
    main.getByText("The default request window is 30 seconds.", {
      exact: false,
    }),
  ).toBeVisible()
  const defaultInstructions = "The default configuration is ready to use."
  if (portableMarkdown) await expect(snippet).toContainText(defaultInstructions)
  else await expect(main.getByRole("note").getByText(defaultInstructions, { exact: true })).toBeVisible()
  await expect(main.getByText(alpineText, { exact: false })).toBeVisible()
  await expect(main.getByText("The identifier is BAR-16.", { exact: false })).toBeVisible()
}

export async function expectReferenceRoutes(page: Page, base: string) {
  await expectReferencePublication(page, base + referenceRoute + "#station-schedules")
  await expect(page.locator("#station-schedules")).toBeVisible()
  const diagram = page.getByRole("img", { name: "Receiver mounting diagram" })
  await expect(diagram).toBeVisible()
  const checklist = await page.getByRole("link", { name: "Download the receiver checklist" }).getAttribute("href")
  expect(checklist).toBeTruthy()
  const download = await page.request.get(new URL(checklist!, page.url()).href)
  expect(download.ok()).toBeTruthy()
  expect(await download.text()).toBe("Mount the receiver before connecting the antenna.\n")
  const image = page.getByRole("img", { name: "Pressure dial" })
  await expect(image).toBeVisible()
  const source = await image.getAttribute("src")
  expect(source).toBeTruthy()
  const asset = await page.request.get(new URL(source!, page.url()).href)
  expect(asset.status()).toBe(200)
  expect(asset.headers()["content-type"]).toContain("image/svg+xml")
  expect(await asset.text()).toContain("<title>Pressure instrument dial</title>")
  await expect(
    page
      .getByRole("navigation", { name: "On this page" })
      .getByRole("link", { name: "Station schedules" }),
  ).toHaveAttribute("href", "#station-schedules")
  await page.getByRole("main").getByRole("link", { name: "Alpine station", exact: true }).click()
  await expect(page).toHaveURL(base + alpineRoute)
  await expect(page.getByRole("heading", { name: "Inspection interval" }).first()).toBeVisible()
  await expect(page.getByText(alpineText, { exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Anemometer calibration" })).toHaveCount(0)
  expect((await page.goto(base + coastalRoute + "#interval"))?.status()).toBe(200)
  await expect(page.getByText(coastalText, { exact: true })).toBeVisible()
  await expectToolReleases(page, base)
  const service = base + "/guide/reference-inputs/receiver-service/"
  expect((await page.goto(service + "#verify-the-receiver"))?.status()).toBe(200)
  await expect(page.getByRole("heading", { level: 1, name: "Receiver service" })).toBeVisible()
  await expect(page.locator("#verify-the-receiver")).toHaveText("Verify the receiver")
  await expect(
    page.getByRole("main").getByText("The receiver passes a 10-minute signal check.", { exact: true }),
  ).toBeVisible()
  const override = base + "/guide/reference-inputs/body-override/"
  expect((await page.goto(override + "#callback-status"))?.status()).toBe(200)
  await expect(page.getByRole("heading", { name: "Response procedure", exact: true })).toBeVisible()
  await expect(page.locator("[data-response-body] #callback-status")).toBeVisible()
  await expectReferenceDirectory(page, base)
}

export async function expectReferenceDirectory(page: Page, base: string, { portableMarkdown = false } = {}) {
  expect((await page.goto(base + workshopRoute))?.status()).toBe(200)
  await expect(page.getByRole("heading", { level: 1, name: "Receiver workshop" })).toBeVisible()
  const main = page.getByRole("main")
  if (portableMarkdown) {
    await expect(main.locator("article pre")).toContainText(`[bench procedure](${workshopRoute}bench/)`)
    expect((await page.goto(base + workshopRoute + "bench/"))?.status()).toBe(200)
  } else {
    await expect(page.getByText("Workshop procedures", { exact: true }).filter({ visible: true }).first()).toBeVisible()
    await main.getByRole("link", { name: "bench procedure", exact: true }).click()
    await expect(page).toHaveURL(base + workshopRoute + "bench/")
  }
  await expect(page.getByRole("heading", { level: 1, name: "Bench procedure" })).toBeVisible()
  if (portableMarkdown)
    await expect(main.locator("article pre")).toContainText(`[receiver workshop](${workshopRoute})`)
  else
    await expect(main.getByRole("link", { name: "receiver workshop", exact: true })).toHaveAttribute(
      "href",
      new URL(base + workshopRoute).pathname,
    )
}

export async function expectReferenceTemplateCondition(page: Page, base: string) {
  expect((await page.goto(base + alpineRoute + fieldQuery + "#calibration"))?.status()).toBe(200)
  await expect(page.locator("#calibration")).toBeVisible()
  await expect(page.getByRole("heading", { name: "Anemometer calibration" })).toBeVisible()
  await expect(page.getByText("Record the anemometer serial number before calibrating.")).toBeVisible()
}

export async function expectToolReleases(page: Page, base: string) {
  for (const release of toolReleases) {
    expect((await page.goto(base + release.route))?.status()).toBe(200)
    await expect(page.getByRole("heading", { name: "Tool release", exact: true })).toBeVisible()
    await expect(page.getByRole("main").getByText(release.text, { exact: false })).toBeVisible()
  }
  expect((await page.request.get(base + unavailableRelease)).status()).toBe(404)
  expect((await page.request.get(base + "/guide/reference-inputs/tuples/pressure/extended/")).status()).toBe(404)
  expect((await page.request.get(base + "/guide/reference-inputs/draft/")).status()).toBe(404)
}

export function expectReferenceMarkdown(markdown: string) {
  expect(markdown).toContain(referenceText)
  expect(markdown).toContain("The default configuration is ready to use.")
  expect(markdown).toContain("The default request window is 30 seconds.")
  expect(markdown).toContain(alpineText)
  expect(markdown).toContain("The identifier is BAR-16.")
  expect(markdown).toContain("export const inspectionRetries = 3")
  expect(markdown).not.toContain('const transport = "serial"')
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

export function expectConditionalDocumentContent(markdown: string) {
  expect(markdown).toContain("Record the serial number before adjusting the sensor.")
  expect(markdown).toContain("The receiver passes a 10-minute signal check.")
}

export async function expectConditionalDocument(missing: APIResponse, selected: APIResponse) {
  expect(missing.status()).toBe(404)
  expect(selected.status()).toBe(200)
  expectConditionalDocumentContent(await selected.text())
}


export async function expectReferenceAgent(response: APIResponse) {
  expect(response.status()).toBe(200)
  const body = await response.json()
  expect(body.buildRevision).toMatch(/^[a-f0-9]{64}$/)
  expect((body.document ?? body).route).toMatch(/\/guide\/reference\/?$/)
  expectReferenceMarkdown(body.markdown)
}

export async function expectReferenceMetadata(page: Page) {
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Calibrate the published field instruments.",
  )
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Reference")
}

export const nativeReferenceRoute = "/guide/field-console/"

export async function expectReferenceNativePage(page: Page, base: string) {
  expect((await page.goto(base + nativeReferenceRoute))?.status()).toBe(200)
  const layout = page.locator('[data-field-console-layout="custom"]')
  await expect(layout).toBeVisible()
  const native = layout.locator('[data-field-console="native"]')
  await expect(native).toContainText("The field console records one inspection per station.")
}

export const privateReferenceRoute = "/private/members/calibration/"
export const privateReferenceText = "An authorized meteorograph record."

export async function copyReferenceAccess(root: string) {
  const path = "content/pages/private/members/calibration.md"
  const target = join(root, path)
  await mkdir(dirname(target), { recursive: true })
  await cp(join("examples/next", path), target)
}

export async function expectReferenceAccess(denied: APIResponse, authorized: APIResponse) {
  expect(denied.status()).toBe(404)
  expect(denied.headers()["cache-control"]?.split(/,\s*/)).toEqual(expect.arrayContaining(["private", "no-store"]))
  expect(await denied.text()).not.toContain(privateReferenceText)
  expect(authorized.status()).toBe(200)
  expect(authorized.headers()["cache-control"]?.split(/,\s*/)).toEqual(expect.arrayContaining(["private", "no-store"]))
  expect(await authorized.text()).toContain(privateReferenceText)
}

export async function expectReferencePackageManager(page: Page, base: string) {
  await page.goto(base + referenceRoute + "?pm=pnpm")
  await expect(page.getByRole("tab", { name: "pnpm", exact: true })).toHaveAttribute(
    "aria-selected", "true", { timeout: 15_000 },
  )
  await page.getByRole("tab", { name: "Bun", exact: true }).click()
  await expect(page).toHaveURL(/pm=bun$/)
  const command = page.getByRole("tabpanel", { name: "Bun", exact: true })
  await expect(command).toContainText("bun add @docs-sdk-dev/next")
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await command.getByRole("button").press("Enter")
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("bun add @docs-sdk-dev/next")
  await page.reload()
  await expect(page.getByRole("tab", { name: "Bun", exact: true })).toHaveAttribute(
    "aria-selected", "true",
  )
}
