import {
  expectReferenceAgent,
  expectReferenceMetadata,
  expectReferenceNativePage,
  expectReferencePackageManager,
  copyReferencePublication,
  expectConditionalDocument,
  expectReferenceFieldResponse,
  expectReferenceResponse,
  expectReferenceRoutes,
  expectReferenceTemplateCondition,
  expectReferenceSearch,
  expectReferenceTabs,
  fieldQuery,
  fieldRoute,
  referenceRoute,
} from "./fixtures/reference-publication.js"
import { test, expect } from "@playwright/test"
import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { appendFile, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { promisify } from "node:util"
import { createProject } from "create-docs-sdk"

const run = promisify(execFile)

test("the generated React host serves readable SSR and activates native controls", async ({
  browser,
  page,
}) => {
  test.setTimeout(120_000)
  const directory = await mkdtemp(join(tmpdir(), "docs-react-host-"))
  try {
    await createProject(directory, { framework: "react" })
    await copyReferencePublication(directory, { publicWorkflow: true })
    await symlink(resolve("node_modules"), join(directory, "node_modules"), "dir")
    await writeFile(
      join(directory, "content/guide/_meta.json"),
      JSON.stringify({ pages: ["field", "introduction", "writing", "..."] }),
    )
    await writeFile(
      join(directory, "content/guide/field.md"),
      "---\nwhen: { inspectionMode: field }\n---\n\n# Field homepage\n\nInspect the station.\n",
    )
    await appendFile(
      join(directory, "content/guide/introduction.md"),
      '\n## Installation\n\n```sh\nnpm install example\n```\n\nThe literal `</script>` remains readable after hydration.\n\n```sh title="Check"\nbun install\nbun run check\n```\n',
    )
    await writeFile(
      join(directory, "content/guide/reading.mdx"),
      `---
dimensionDefinitions:
  inputMethod:
    kind: preference
    values: [keyboard, pointer]
    default: keyboard
---
# Reading choices

<Tabs context="inputMethod">
<Tab title="Keyboard" value="keyboard">Use the keyboard.</Tab>
<Tab title="Pointer" value="pointer">Use a pointer.</Tab>
</Tabs>
`,
    )
    await writeFile(
      join(directory, "content/guide/anchor-tabs.mdx"),
      `# Links in tabs

<Tabs>
<Tab title="Summary">
The first panel remains readable.
</Tab>
<Tab title="Details">

## Linked detail

The second panel can be linked to directly.
</Tab>
</Tabs>
`,
    )
    await mkdir(join(directory, "content/api"), { recursive: true })
    await writeFile(
      join(directory, "content/api/fixture.json"),
      JSON.stringify({
        openapi: "3.1.0",
        info: { title: "Fixture", version: "1" },
        servers: [{ url: "https://request-fixture.test" }],
        paths: {
          "/orders/{id}": {
            patch: {
              operationId: "updateOrder",
              summary: "Update an order",
              parameters: [
                {
                  name: "id",
                  in: "path",
                  required: true,
                  schema: { type: "string" },
                  example: "o-1",
                },
              ],
              requestBody: {
                required: true,
                content: {
                  "application/json": { schema: { type: "object" }, example: { paid: true } },
                },
              },
              responses: { "200": { description: "Updated." } },
            },
          },
        },
      }),
    )
    await writeFile(
      join(directory, "docs.config.ts"),
      `import { defineConfig } from "@docs-sdk-dev/node/config"
import { apiReference } from "@docs-sdk-dev/openapi"
export default defineConfig({ site: { title: "Docs", theme: { navigationPreset: "sidebar" } },
  dimensions: { locale: { values: ["en", "fr"], default: "en" } },
  urls: { editions: "values", omitDefaults: true },
  collections: [apiReference({ id: "api", scope: "reference", spec: "content/api/fixture.json" })] })
`,
    )
    await mkdir(join(directory, "content/guide/@locale=fr"), { recursive: true })
    await writeFile(
      join(directory, "content/guide/@locale=fr/introduction.md"),
      "# Guide français\n\n## Installation locale\n\nInstallation locale du projet.\n",
    )
    await mkdir(join(directory, "site/labels"), { recursive: true })
    await writeFile(
      join(directory, "site/theme.tsx"),
      `import { defineTheme } from "@docs-sdk-dev/solid/theme"
export default defineTheme({ slots: {
  "header.dimensions": ({ dimensionControls }) =>
    ["inspectionMode", "inspectionDetail"].flatMap((name) => dimensionControls?.("header", name) ?? []),
} })`,
    )
    await writeFile(
      join(directory, "site/labels/fr.json"),
      JSON.stringify({
        searchDocumentation: "Chercher dans le guide",
        documentationNavigation: "Manuel",
      }),
    )
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", PORT: "0" }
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
      await expectReferenceRoutes(page, origin!)
      await expectReferenceTemplateCondition(page, origin!)
      await page.goto(origin + referenceRoute)
      await expectReferenceTabs(page)
      await expectReferenceMetadata(page)
      await expectReferenceAgent(await page.request.get(origin + "/_docs/agent" + referenceRoute))
      await expectReferencePackageManager(page, origin!)
      await expectReferenceNativePage(page, origin!)
      await expectReferenceResponse(
        await page.request.get(origin + referenceRoute, {
          headers: { accept: "text/markdown" },
        }),
      )
      const markdownHeaders = { headers: { accept: "text/markdown" } }
      for (const [query, title] of [
        ["", "Introduction"],
        [fieldQuery, "Field homepage"],
      ]) {
        const home = await page.request.get(origin + "/" + query, markdownHeaders)
        expect(await home.text()).toContain("# " + title)
        const agent = await page.request.get(origin + "/_docs/agent/" + query)
        expect(await agent.json()).toMatchObject({ title })
      }
      await expectConditionalDocument(
        await page.request.get(origin + fieldRoute, markdownHeaders),
        await page.request.get(origin + fieldRoute + fieldQuery, markdownHeaders),
      )
      await expectReferenceFieldResponse(
        await page.request.get(origin + "/guide/workflow/" + fieldQuery, markdownHeaders),
      )
      expectReferenceSearch(
        await (await page.request.get(origin + "/_docs/search?q=anemometer")).json(),
      )
      const script = await page.request.get(origin! + "/_docs/client.js", {
        headers: { "accept-encoding": "gzip" },
      })
      expect(script.headers()["content-encoding"]).toBe("gzip")
      const uncompressed = await page.request.get(origin! + "/_docs/client.js", {
        headers: { "accept-encoding": "gzip;q=0" },
      })
      expect(uncompressed.headers()["content-encoding"]).toBeUndefined()
      const brotli = await page.request.get(origin! + "/_docs/client.js", {
        headers: { "accept-encoding": "br" },
      })
      expect(brotli.headers()["content-encoding"]).toBe("br")
      const clientBundle = await uncompressed.text()
      expect(await brotli.text()).toBe(clientBundle)
      for (const serverMessage of ["Fermer la recherche", "关闭搜索", "Chercher dans le guide"])
        expect(clientBundle).not.toContain(serverMessage)
      expect(clientBundle.toLowerCase()).not.toContain("\\u5173\\u95ed\\u641c\\u7d22")
      await test.step("publish and hydrate only the active theme language", async () => {
        const localized = await page.request.get(origin! + "/fr/guide/introduction/")
        expect(localized.ok()).toBe(true)
        const html = await localized.text()
        expect(html).toContain('lang="fr"')
        expect(html).toContain('aria-label="Manuel"')
        expect(html).not.toContain("关闭搜索")
        await page.goto(origin! + "/fr/guide/introduction/")
        await page.getByRole("button", { name: "Chercher dans le guide" }).press("Enter")
        const dialog = page.getByRole("dialog", { name: "Chercher dans le guide" })
        await expect(dialog.getByRole("button", { name: "Fermer la recherche" })).toBeVisible()
        await dialog.getByRole("combobox").fill("installation locale")
        await expect(
          dialog.getByRole("option", { name: /Guide français.*Installation locale/ }),
        ).toBeVisible()
      })

      const staticContext = await browser.newContext({ javaScriptEnabled: false })
      try {
        const staticPage = await staticContext.newPage()
        await staticPage.goto(origin!)
        await expect(staticPage.getByRole("heading", { name: "Introduction" })).toBeVisible()
        await expect(staticPage.locator("h2#installation")).toBeVisible()
        const numbered = staticPage.locator("figure[data-docs-code-frame]")
        await expect(numbered.locator("pre")).toHaveAttribute("tabindex", "0")
        await expect(numbered.locator("[data-docs-line]")).toHaveCount(2)
        await staticPage.setViewportSize({ width: 620, height: 720 })
        await expect(staticPage.locator(".ui-mobile-outline")).toHaveCount(0)
        const outline = staticPage.getByRole("navigation", { name: "On this page" })
        await expect(outline).toBeHidden()
        const compact = staticPage.locator(".islands-compact-outline")
        await compact.locator("summary").click()
        await expect(outline.getByRole("link", { name: "Installation" })).toBeVisible()
        await outline.getByRole("link", { name: "Installation" }).click()
        await expect(staticPage).toHaveURL(/#installation$/)
        await compact.locator("summary").click()
        await staticPage.setViewportSize({ width: 1440, height: 720 })
        await outline.getByRole("link", { name: "Installation" }).click()
        await expect(staticPage).toHaveURL(/#installation$/)
        await staticPage.getByRole("link", { name: "Writing pages", exact: true }).last().click()
        await expect(staticPage).toHaveTitle("Writing pages · Docs")
        await staticPage.goto(origin! + "/guide/anchor-tabs/#linked-detail")
        await expect(staticPage.getByText("The first panel remains readable.")).toBeVisible()
        await expect(staticPage.locator("h2#linked-detail")).toBeVisible()
      } finally {
        await staticContext.close()
      }

      await test.step("Site and React use the same theme for the same published guide", async () => {
        // Compose the same Guide and Reference links that the React host provides.
        await mkdir(join(directory, "content/navigation"), { recursive: true })
        await writeFile(
          join(directory, "content/navigation/header.navigation.ts"),
          `import { defineNavigation, nav } from "@docs-sdk-dev/core"
export default defineNavigation([nav.directory("guide"), nav.directory("reference")])`,
        )
        await run(process.execPath, [resolve("packages/cli/dist/cli.js"), "build"], {
          cwd: directory,
          env,
        })
        const context = await browser.newContext()
        try {
          const site = await context.newPage()
          const react = await context.newPage()
          await site.route("http://docs-site.test/**", async (route) => {
            const path = new URL(route.request().url()).pathname
            try {
              await route.fulfill({
                path: join(directory, "dist/site", path, path.endsWith("/") ? "index.html" : ""),
              })
            } catch {
              await route.fulfill({ status: 404 })
            }
          })
          const readStyles = (surface: typeof page) =>
            surface.evaluate(() => {
              const declarations = [
                ["body", ["backgroundColor", "color"]],
                ["[data-slot=docs-header]", ["backgroundColor", "height"]],
                [".brand", ["fontSize", "fontWeight"]],
                ["main h1", ["fontSize", "fontWeight", "lineHeight"]],
                ["main", ["backgroundColor", "borderRadius", "overflowY", "paddingTop"]],
                [".prose", ["fontFamily", "lineHeight"]],
              ] as const
              return declarations.map(([selector, properties]) => {
                const styles = getComputedStyle(document.querySelector(selector)!)
                return properties.map((property) => styles[property])
              })
            })
          for (const [width, colorScheme] of [
            [1440, "dark"],
            [390, "light"],
          ] as const) {
            for (const surface of [site, react]) {
              await surface.setViewportSize({ width, height: 800 })
              await surface.emulateMedia({ colorScheme })
            }
            await site.goto("http://docs-site.test/guide/introduction/")
            await react.goto(origin! + "/guide/introduction/")
            await expect(react.locator("[data-docs-layout]")).toBeVisible()
            await expect(site.locator("[data-docs-layout]")).toBeVisible()
            expect(await readStyles(react)).toEqual(await readStyles(site))
          }
          // Both hosts show reading preferences in the sidebar controls area.
          const preference = (surface: typeof page) =>
            surface.locator(".docs-header-preferences").getByRole("combobox", {
              name: "InspectionMode",
            })
          await site.setViewportSize({ width: 1440, height: 800 })
          await react.setViewportSize({ width: 1440, height: 800 })
          await site.goto("http://docs-site.test/guide/introduction/")
          await react.goto(origin! + "/guide/introduction/")
          await expect(preference(site)).toBeVisible()
          await expect(preference(react)).toBeVisible()
          expect(await preference(react).boundingBox()).toEqual(
            await preference(site).boundingBox(),
          )
          await preference(react).click()
          await react.getByRole("option", { name: "field" }).click()
          await expect(react).toHaveURL(/[?&]ctx\.inspectionMode=field/)
          await expect(
            react.locator(".docs-header-preferences").getByRole("combobox", {
              name: "InspectionDetail",
            }),
          ).toBeVisible()
          await site.goto("http://docs-site.test/guide/introduction/?ctx.inspectionMode=field")
          await expect(
            site.locator(".docs-header-preferences").getByRole("combobox", {
              name: "InspectionDetail",
            }),
          ).toBeVisible()
          // The sidebar header grows to fit the second selector on both hosts.
          await expect
            .poll(async () => [(await readStyles(react))[1][1], (await readStyles(site))[1][1]])
            .toEqual(["242px", "242px"])
        } finally {
          await context.close()
        }
      })

      const errors: Error[] = []
      const scripts: string[] = []
      page.on("request", (request) => {
        if (request.resourceType() === "script") scripts.push(request.url())
      })
      page.on("pageerror", (error) => errors.push(error))
      page.setDefaultTimeout(10_000)
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin })
      await page.goto(origin!)
      const appearance = page.getByRole("group", { name: "Appearance" })
      const dark = appearance.getByRole("button", { name: "Dark" })
      await dark.press("Space")
      await expect(dark).toHaveAttribute("aria-pressed", "true")
      await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "dark")
      await page.reload()
      await expect(dark).toHaveAttribute("aria-pressed", "true")
      await appearance.getByRole("button", { name: "System" }).press("Enter")
      await expect(page.locator("html")).not.toHaveAttribute("data-docs-theme")
      await expect(page.locator("article p code").last()).toHaveText("</script>")
      const startupBytes = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .reduce(
            (total, entry) =>
              total +
              (entry instanceof PerformanceResourceTiming &&
              new URL(entry.name).pathname.endsWith(".js")
                ? entry.encodedBodySize
                : 0),
            0,
          ),
      )
      expect(
        startupBytes,
        "Hydrated guide JavaScript transfer budget in encoded bytes",
      ).toBeGreaterThan(0)
      // UI SDK's core renderer imports the Select parts, so any Select, including the lazily loaded sidebar
      // preference selector, keeps them in the startup chunks.
      expect(
        startupBytes,
        "Hydrated guide JavaScript transfer budget in encoded bytes",
      ).toBeLessThan(260_000)
      await page.getByRole("button", { name: "Copy code" }).first().click()
      await expect(page.getByRole("button", { name: "Copied" })).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe("npm install example")
      await page.getByRole("button", { name: "Search documentation" }).press("Enter")
      const dialog = page.getByRole("dialog", { name: "Search documentation" })
      const input = dialog.getByRole("combobox")
      await expect(input).toBeFocused()
      await input.fill("installation")
      await expect(dialog.getByRole("option", { name: /Introduction.*Installation/ })).toBeVisible()
      await page.goto(origin! + "/guide/reading/?ctx.inputMethod=pointer")
      await expect(page.getByRole("tab", { name: "Pointer" })).toHaveAttribute(
        "aria-selected",
        "true",
      )
      await expect(page.getByRole("tabpanel").filter({ hasText: "Use a pointer." })).toBeVisible()
      await page.getByRole("tab", { name: "Keyboard" }).click()
      await expect(page).toHaveURL(/ctx\.inputMethod=keyboard$/)
      await page.goto(origin! + "/guide/anchor-tabs/#linked-detail")
      await expect(page.getByRole("tab", { name: "Details" })).toHaveAttribute(
        "aria-selected",
        "true",
      )
      await expect(
        page.getByRole("tabpanel", { name: "Details" }).locator("h2#linked-detail"),
      ).toBeVisible()
      await page.getByRole("tab", { name: "Summary" }).press("ArrowRight")
      await expect(page.getByRole("tab", { name: "Details" })).toHaveAttribute(
        "aria-selected",
        "true",
      )
      expect(scripts.some((url) => url.includes("api-request-"))).toBe(false)
      await page.route("https://request-fixture.test/orders/*", (request) =>
        request.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: request.request().postData() ?? "{}",
        }),
      )
      await page.goto(origin! + "/reference/update-order/")
      const trigger = page.getByRole("button", { name: "Try it" })
      await trigger.press("Enter")
      await expect(trigger).toHaveAttribute("aria-expanded", "true")
      expect(scripts.some((url) => url.includes("api-request-"))).toBe(true)
      const body = page.getByLabel("Body application/json")
      const status = page.locator(".api-request").getByRole("status")
      const send = page.getByRole("button", { name: "PATCH Send request" })
      await body.fill("{")
      await send.click()
      await expect(status).toHaveText("The body is not valid JSON.")
      await expect(body).toBeFocused()
      await body.fill('{"paid": false}')
      await send.click()
      await expect(status).toHaveText(/^200.* · \d+ ms$/)
      await expect(page.getByLabel("Response body")).toContainText('"paid": false')
      expect(errors).toEqual([])
    } finally {
      server.kill()
      await closed
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
