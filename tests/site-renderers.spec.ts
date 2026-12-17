import {
  expectReferenceAccess,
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
  privateReferenceRoute,
} from "./fixtures/reference-publication.js"
import { writeSiteRendererProject } from "./fixtures/site-renderer-project.js"
import { startAstroSite } from "./fixtures/astro-site.js"
import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite } from "../packages/site/src/build.ts"
import { serveSite } from "../packages/site/src/site-server.ts"

for (const framework of ["solid", "react"] as const) {
  test(`the ${framework} Site and Astro-backed Site deliver the same documentation and interactions`, async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(180_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/site-renderer-"))
    let server: Awaited<ReturnType<typeof serveSite>> | undefined
    let astro: Awaited<ReturnType<typeof startAstroSite>> | undefined
    try {
      await writeSiteRendererProject(root, framework)
      await buildSite(root, { ssr: true })
      const staticPage = await readFile(join(root, "dist/site/guide/setup/index.html"), "utf8")
      const scope = framework === "react" ? "react-folder" : "folder"
      expect(staticPage).toContain(`data-scope="${scope}"`)
      expect(staticPage).toContain("Setup shortcut")
      expect(staticPage).toContain("data-highlighted")
      expect(staticPage).toContain("data-docs-token=")
      expect(staticPage).toContain("Install the toolkit with the setup checklist.")
      expect(staticPage).toMatch(/data-setup-body[^]*id="configure-it"/)
      expect(staticPage).toContain('data-scope="named"')
      expect(staticPage).toContain("data-docs-scoped-style")
      if (framework === "react") expect(staticPage).toContain('data-docs-renderer="react"')
      server = await serveSite(root, { port: 0, host: "127.0.0.1" })
      astro = await startAstroSite(root, "server")
      for (const [name, host] of [
        ["Site", server],
        ["Astro-backed Site", astro],
      ] as const) {
        await test.step(name, async () => {
          const url = (path: string) => new URL(path, host.url).href
          await page.goto(url("/field/manual/"))
          await expect(
            page.locator('[data-scope="flat"]').getByRole("heading", { name: "Field manual" }),
          ).toBeVisible()
          await expect(page.getByRole("link", { name: "GitHub", exact: true })).toHaveCount(0)
          await expectReferenceRoutes(page, new URL(host.url).origin)
          await expectReferenceTemplateCondition(page, new URL(host.url).origin)
          await expectReferenceResponse(
            await request.get(url(referenceRoute), {
              headers: { accept: "text/markdown" },
            }),
          )
          await expectConditionalDocument(
            await request.get(url(fieldRoute), { headers: { accept: "text/markdown" } }),
            await request.get(url(fieldRoute + fieldQuery), {
              headers: { accept: "text/markdown" },
            }),
          )
          await page.goto(url("/guide/selected/"))
          await expect(page.getByRole("heading", { level: 1, name: "Named theme" })).toBeVisible()
          await expect(page.locator('[data-scope="named"]')).toBeVisible()
          await page.goto(url("/guide/inherited/"))
          await expect(
            page.getByRole("heading", { level: 1, name: "Inherited theme" }),
          ).toBeVisible()
          await expect(page.locator('[data-scope="named"]')).toHaveCount(0)
          await page.goto(url("/guide/setup/"))
          await expect(
            page.getByRole("heading", { level: 1, name: "Setup", exact: true }),
          ).toBeVisible()
          await expect(
            page.locator("[data-setup-body]").getByRole("heading", { name: "Configure it" }),
          ).toBeVisible()
          expect((await request.get(url("/guide/orphan.render/"))).status()).toBe(404)
          const setupMarkdown = await request.get(url("/guide/setup/"), {
            headers: { accept: "text/markdown" },
          })
          expect(await setupMarkdown.text()).toContain("Install the toolkit.")
          const manifest = (await (await request.get(url("/manifest.json"))).json()) as {
            documents: unknown[]
          }
          expect(manifest.documents).toContainEqual(
            expect.objectContaining({
              route: referenceRoute,
              identity: { scope: "guide", id: "reference", dimensions: {} },
            }),
          )
          const search = await request.get(url("/api/docs/search?q=anemometer"))
          expect(search.status()).toBe(200)
          expectReferenceSearch((await search.json()).results)
          for (const path of [
            privateReferenceRoute,
            "/api/docs/agent?route=" + encodeURIComponent(privateReferenceRoute),
          ]) {
            await expectReferenceAccess(
              await request.get(url(path)),
              await request.get(url(path), { headers: { cookie: "conformance=member" } }),
            )
          }
          const agent = await request.get(
            url("/api/v1/docs/page?path=" + encodeURIComponent(referenceRoute)),
          )
          await expectReferenceAgent(agent)
          await page.goto(url(referenceRoute))
          await expectReferenceTabs(page)
          await expect(page.getByRole("link", { name: "GitHub", exact: true })).toHaveAttribute(
            "href",
            "https://github.com/acme/docs",
          )
          await expect(page.getByRole("link", { name: /Edit this page/ }).first()).toHaveAttribute(
            "href",
            "https://github.com/acme/docs/edit/main/content/pages/guide/reference.mdx",
          )
          await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            "href",
            "https://example.test" + referenceRoute,
          )
          await expectReferenceMetadata(page)
          await expectReferencePackageManager(page, new URL(host.url).origin)
          await expectReferenceNativePage(page, new URL(host.url).origin)
          await page.goto(url("/guide/setup/"))
          await expect(
            page.locator(`[data-scope="${scope}"]`).getByRole("heading", { name: "Setup" }),
          ).toBeVisible()
          await expect(page.getByRole("link", { name: "Setup shortcut" })).toHaveAttribute(
            "href",
            "#configure-it",
          )
          expect(
            await page
              .locator("html")
              .evaluate((root) =>
                getComputedStyle(root).getPropertyValue("--docs-color-accent").trim(),
              ),
          ).toBe("#0c2238")
          await expect(page.locator("html")).toHaveCSS("--guide-scope-test", "applied")
          await expect(page.locator("[data-header-controls] [data-docs-search]")).toHaveCount(1)
          const frame = page.locator("figure[data-docs-code-frame]")
          await expect(frame.locator("pre[data-highlighted] code.language-ts")).toHaveText(
            'const tag = "<toolkit>"',
          )
          await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
          await frame.hover()
          await frame
            .locator("figcaption")
            .getByRole("button", { name: "Copy", exact: true })
            .click()
          await expect
            .poll(() => page.evaluate(() => navigator.clipboard.readText()))
            .toBe('const tag = "<toolkit>"\n')
          await page.goto(url("/another/info/"))
          await expect(page.locator("head link[data-docs-scoped-style]")).toHaveCount(0)
          await expect(page.locator("html")).toHaveCSS("--guide-scope-test", "")
          await expect(page.getByRole("heading", { name: "Another project" })).toBeVisible()
          await expect(page.locator("[data-custom-layout]")).toHaveCount(1)
          await expect(page.locator("[data-scope]")).toHaveCount(0)
          expect(
            await page
              .locator("html")
              .evaluate((root) =>
                getComputedStyle(root).getPropertyValue("--docs-color-accent").trim(),
              ),
          ).not.toBe("#0c2238")
          expect(await (await request.get(url("/content/guide/setup/index.md"))).text()).toContain(
            "Install the toolkit.",
          )
          await page.goto(url("/overview/"))
          await page.waitForFunction(() => history.scrollRestoration === "manual")
          await page.evaluate(() => {
            document.documentElement.dataset.testReadingSession = "active"
          })
          const scopedGuide = page.getByRole("link", { name: "Read the scoped guide" })
          await expect(scopedGuide).toBeVisible()
          await scopedGuide.click()
          await expect(page.getByRole("heading", { name: "Portable guide" })).toBeVisible()
          await expect(page.getByText("Before portable article")).toBeVisible()
          await expect(page.getByText("After portable article")).toBeVisible()
          await expect(page.getByText("Base outline action")).toHaveCount(0)
          await expect(page.locator("html")).toHaveCSS("--portable-scope-test", "applied")
          await expect(page.locator("html")).toHaveCSS("--docs-color-accent", "#112233")
          await expect(page.locator("html")).toHaveAttribute("data-test-reading-session", "active")
          await page.getByRole("link", { name: "Back to overview", exact: true }).click()
          await expect(page.locator("html")).toHaveCSS("--portable-scope-test", "")
          await expect(page.locator("head [data-docs-scoped-tokens]")).toHaveCount(0)
          await expect(page.locator("html")).toHaveAttribute("data-test-reading-session", "active")
          await page.getByRole("link", { name: "Read the controls guide" }).click()
          await expect(page.getByRole("heading", { name: "Controls", exact: true })).toBeVisible()
          await expect(page.locator("html")).toHaveAttribute("data-test-reading-session", "active")
          await page.getByRole("tab", { name: "Second" }).click()
          await expect(page.getByText("Second tab content.")).toBeVisible()
          await expect(page.getByText("First tab content.")).toBeHidden()
          await page.getByRole("button", { name: "Account details" }).click()
          await expect(page.getByText("Account answer.")).toBeVisible()
          if (framework === "react") {
            await page.goto(url("/library/badge/"))
            const preview = page.locator(".prose [data-docs-example-frame]")
            await expect(preview.locator(".example-body strong")).toHaveText("Ready")
            await expect(preview.getByRole("tab", { name: "Preview" })).toHaveCSS(
              "text-transform",
              "none",
            )
            await preview.getByRole("button", { name: "Props", exact: true }).click()
            await preview.getByRole("textbox", { name: "label" }).fill("Updated")
            await expect(preview.locator(".example-body strong")).toHaveText("Updated")
            await page.goto(url("/examples/"))

            await page.getByRole("button", { name: "Preview 0" }).click()
            await expect(page.getByRole("button", { name: "Preview 1" })).toBeVisible()
            await expect(page.getByText("Portable React preview.")).toBeHidden()
            await page.getByRole("button", { name: "Props", exact: true }).click()
            await page.getByRole("textbox", { name: "label" }).fill("Live")
            await expect(page.getByRole("button", { name: "Live 1" })).toBeVisible()
            await page.goto(url("/overview/"))
            await page.waitForFunction(() => history.scrollRestoration === "manual")
            await page.evaluate(() => {
              document.documentElement.dataset.testReadingSession = "active"
            })
            await page
              .getByRole("link", { name: "Framework counters", exact: true })
              .first()
              .click()
            await expect(
              page.getByRole("heading", { name: "Framework counters", exact: true }),
            ).toBeVisible()
            await expect(page.locator("html")).toHaveAttribute(
              "data-test-reading-session",
              "active",
            )
            await expect(page.getByText("Portable Vue counter.")).toBeVisible()
            await expect(page.getByText("Portable Svelte counter.")).toBeVisible()
            await expect(page.getByRole("button", { name: "Vue count 0" })).toHaveCount(0)
            await expect(page.getByRole("button", { name: "Svelte count 0" })).toHaveCount(0)
            await page.getByRole("button", { name: /Open VueCounter/i }).click()
            await page.getByRole("button", { name: "Vue count 0" }).click()
            await expect(page.getByRole("button", { name: "Vue count 1" })).toBeVisible()
            await expect(page.getByRole("button", { name: "Svelte count 0" })).toHaveCount(0)
            await page.getByRole("button", { name: /Open SvelteCounter/i }).click()
            await page.getByRole("button", { name: "Svelte count 0" }).click()
            await expect(page.getByRole("button", { name: "Svelte count 1" })).toBeVisible()
            await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
            await page.goto(url("/another/info/"))
            await page.getByRole("button", { name: "Copy page" }).click({ timeout: 8000 })
            await expect
              .poll(() => page.evaluate(() => navigator.clipboard.readText()))
              .toContain("Unscoped guide.")
            await page.getByRole("button", { name: "Copy", exact: true }).click({ timeout: 8000 })
            await expect
              .poll(() => page.evaluate(() => navigator.clipboard.readText()))
              .toContain("example commands")
            await page.getByRole("button", { name: /Search/ }).click()
            await page.getByRole("dialog").getByRole("combobox").fill("toolkit")
            await expect(
              page.getByRole("option").filter({ hasText: "Setup" }).first(),
            ).toBeVisible()
            const manifest = JSON.parse(
              await (await request.get(url("/manifest.json"))).text(),
            ) as {
              documents: { title: string; route: string }[]
            }
            const native = manifest.documents.find(({ title }) => title === "Counter page")
            expect(native).toBeDefined()
            await page.goto(url(native!.route))
            await expect(page.locator("head link[data-docs-native-client]")).toHaveCount(1)
            const counter = page.getByRole("button", { name: "Count 0" })
            await expect(counter).toBeVisible()
            await expect(page.getByText("Counter fallback.")).toBeVisible()
            await expect(async () => {
              await counter.click({ timeout: 1000 })
              await expect(page.getByRole("button", { name: "Count 1" })).toBeVisible({
                timeout: 650,
              })
            }).toPass({ timeout: 10_000 })
          }
        })
      }
    } catch (error) {
      if (astro)
        await testInfo.attach("Astro Site stderr and stdout", {
          body: astro.logs(),
          contentType: "text/plain",
        })
      throw error
    } finally {
      await astro?.close()
      await server?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}

for (const renderer of ["solid", "react"] as const) {
  test(`${renderer} scoped layouts can place conditional reading controls under a mount path`, async ({
    page,
  }) => {
    test.setTimeout(180_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/site-reading-"))
    let host: Awaited<ReturnType<typeof serveSite>> | undefined
    try {
      await mkdir(join(root, "content/pages/reading"), { recursive: true })
      await writeFile(
        join(root, "docs.config.ts"),
        `
        import { nav } from "@docs-sdk-dev/core"
        export default {
          site: {
            renderer: "${renderer}", url: "https://example.test/manual/", theme: { navigationPreset: "sidebar", chrome: { selectors: [] } },
            navigation: { views: { sidebar: [
              nav.group("Primary", [nav.document("reading/guide"), nav.document("reading/automatic", { icon: "compass" }), nav.document("reading/full"), nav.document("reading/cleared"), nav.document("reading/named")], { presentation: { theme: "primary", toc: false } }),
              nav.group("Secondary", [nav.document("reading/guide"), nav.document("reading/automatic"), nav.document("reading/disabled")], { presentation: { theme: "secondary" } }),
            ] } },
          },
          dimensions: {
            runtime: { kind: "preference", label: "Runtime", values: ["node", "browser"], default: "node" },
            detail: { kind: "preference", label: "Detail", values: ["brief", { id: "deep", when: { runtime: "browser" } }], default: "brief" },
            display: { kind: "preference", label: "Display", values: ["plain", "annotated"], default: "plain", when: { runtime: "browser" } },
          },
        }
      `,
      )
      await writeFile(
        join(root, "content/pages/reading/guide.md"),
        "---\npresentation: { outlineActions: false }\n---\n\n# Mounted guide\n\n## Options\n\nPick a runtime.",
      )
      await writeFile(
        join(root, "content/pages/reading/guide.theme.tsx"),
        `
        ${renderer === "solid" ? 'import { staticRegion } from "@docs-sdk-dev/solid/theme"' : ""}
        const Layout = ({ regions, dimensionControls }) => <div>
          {regions.header()}
          <div data-site-layout-search>{regions.search()}</div>
          <aside aria-label="Custom reading options">
            {dimensionControls("tools", "runtime")}
            {dimensionControls("tools", "detail")}
            {dimensionControls("tools", "display")}
          </aside>
          {regions.article()}
          {regions.outline()}
          <div data-reading-footer>{dimensionControls("footer", "runtime")}</div>
        </div>
        export default {
          Layout: ${renderer === "solid" ? "staticRegion(Layout)" : "Layout"},
          slots: { "outline.actions": () => <a href="#options">Outline action disabled by the page</a> },
        }
      `,
      )
      for (const [file, text] of Object.entries({
        "primary.theme.tsx": `export default {
          tokens: { colors: { accent: "#123456" } },
          NavigationIcon: ({ name }) => name === "compass" ? <span data-reading-icon={name}>◆</span> : null,
        }`,
        "secondary.theme.tsx": 'export default { tokens: { colors: { accent: "#765432" } } }',
        "automatic.md":
          "# Automatic filters\n\n## One\n\nFirst option.\n\n## Two\n\nSecond option.",
        "automatic.theme.tsx": `export default { slots: {
          "article.actions": () => <a href="#two">Jump to the second option</a>,
          "header.dimensions": ({ dimensionControls }) => dimensionControls?.("header", "runtime"),
          "navigation.drawer": ({ dimensionControls }) => <><a href="#one">Jump to the first option</a>
            {dimensionControls?.("drawer", "runtime")}
          </>,
        } }`,
        "full.md": "---\nlayout: full\n---\n\n# Full-width filters",
        "full.theme.tsx": `export default { slots: { "navigation.filters": ({ dimensionControls }) =>
            dimensionControls?.("navigation.filters", "runtime")
          }}`,
        "cleared.md": "---\ntheme: null\n---\n\n# Cleared theme",
        "named.md": "---\ntheme: secondary\n---\n\n# Selected theme",
        "cleared.theme.tsx":
          'export default { slots: { "article.after": () => "Discarded companion theme" } }',
        "named.theme.tsx":
          'export default { slots: { "article.after": () => "Discarded companion theme" } }',
        "disabled.md": "# Filters disabled",
        "disabled.theme.tsx": 'export default { slots: { "navigation.filters": null } }',
      }))
        await writeFile(join(root, "content/pages/reading", file), text)
      await buildSite(root, { ssr: true })
      host = await serveSite(root, { port: 0, host: "127.0.0.1" })
      await page.goto(new URL("/manual/reading/guide/", host.url).href)
      await expect(page.getByRole("heading", { name: "Mounted guide" })).toBeVisible()
      await expect(
        page.getByRole("link", { name: "Outline action disabled by the page" }),
      ).toHaveCount(0)
      await expect(
        page
          .locator("[data-site-layout-search]")
          .getByRole("button", { name: /^Search( the docs)?$/ }),
      ).toBeVisible()
      await expect(page.getByRole("button", { name: /^Search( the docs)?$/ })).toHaveCount(1)
      const tools = page.getByRole("complementary", { name: "Custom reading options" })
      const firstRuntime = tools.getByRole("combobox", { name: "Runtime" })
      const secondRuntime = page
        .locator("[data-reading-footer]")
        .getByRole("combobox", { name: "Runtime" })
      await expect(firstRuntime).toContainText("node")
      const display = tools.getByRole("combobox", { name: "Display" })
      const displayControl = tools.locator('[role="combobox"][aria-label="Display"]')
      await expect(displayControl).toHaveCount(0)
      await firstRuntime.press("Enter")
      await expect(page.getByRole("listbox")).toBeVisible()
      const firstPopup = await firstRuntime.getAttribute("aria-controls")
      await page.keyboard.press("Escape")
      await expect(firstRuntime).toBeFocused()
      await expect(page.getByRole("listbox")).toHaveCount(0)
      await secondRuntime.press("Enter")
      await expect(page.getByRole("listbox")).toBeVisible()
      const secondPopup = await secondRuntime.getAttribute("aria-controls")
      expect(firstPopup).toBeTruthy()
      expect(secondPopup).toBeTruthy()
      expect(secondPopup).not.toBe(firstPopup)
      await page.keyboard.press("Escape")
      await expect(secondRuntime).toBeFocused()
      await expect(page.getByRole("listbox")).toHaveCount(0)
      await firstRuntime.click()
      await page.getByRole("option", { name: "browser" }).click()
      await expect(page).toHaveURL(/[?&]ctx.runtime=browser/)
      await expect(firstRuntime).toContainText("browser")
      await expect(secondRuntime).toContainText("browser")
      await tools.getByRole("combobox", { name: "Detail" }).click()
      await page.getByRole("option", { name: "deep" }).click()
      await expect(page).toHaveURL(/[?&]ctx.detail=deep/)
      await display.click()
      await page.getByRole("option", { name: "annotated" }).click()
      await expect(page).toHaveURL(/[?&]ctx.display=annotated/)
      await page.reload()
      await expect(display).toContainText("annotated")
      await expect(tools.getByRole("combobox", { name: "Detail" })).toContainText("deep")
      await page.setViewportSize({ width: 390, height: 780 })
      await secondRuntime.click()
      await page.getByRole("option", { name: "node" }).click()
      await expect(secondRuntime).toBeFocused()
      await expect(firstRuntime).toContainText("node")
      await expect(displayControl).toHaveCount(0)
      const detail = tools.getByRole("combobox", { name: "Detail" })
      await expect(detail).toContainText("brief")
      await detail.click()
      await expect(page.getByRole("option", { name: "deep" })).toHaveCount(0)
      await page.keyboard.press("Escape")
      await page.setViewportSize({ width: 1280, height: 720 })
      await page.goto(new URL("/manual/reading/automatic/", host.url).href)
      await expect(page.locator("html")).toHaveCSS("--docs-color-accent", "#123456")
      const icon = page
        .locator(".nav-desktop")
        .getByRole("link", { name: "Automatic filters" })
        .locator('[data-docs-navigation-icon][aria-hidden="true"] [data-reading-icon="compass"]')
      await expect(icon).toBeVisible()
      await expect(page.locator("[data-docs-toc]")).toHaveCount(0)
      const articleAction = page
        .getByRole("main")
        .getByRole("link", { name: "Jump to the second option" })
      await expect(articleAction).toHaveAttribute("href", "#two")
      const drawer = page.locator(".nav-mobile")
      const drawerAction = drawer.getByRole("link", { name: "Jump to the first option" })
      await expect(drawerAction).toBeHidden()
      await expect(page.getByRole("combobox", { name: "Runtime" })).toHaveCount(1)
      await page.setViewportSize({ width: 390, height: 780 })
      const trigger = drawer.locator(':scope > summary, [data-slot="collapsible-trigger"]').first()
      await trigger.click()
      await expect(drawerAction).toBeVisible()
      await expect(drawer.locator('[data-reading-icon="compass"]')).toBeVisible()
      await expect(drawer.getByRole("combobox", { name: "Runtime" })).toBeVisible()
      await page.getByRole("combobox", { name: "Runtime" }).click()
      await expect(page.getByRole("option", { name: "browser" })).toBeVisible()
      await page.goto(new URL("/manual/reading/full/", host.url).href)
      await expect(page.locator("[data-docs-layout]")).toHaveAttribute("data-layout", "full")
      await expect(page.getByRole("combobox", { name: "Runtime" })).toBeVisible()
      await page.goto(new URL("/manual/reading/cleared/", host.url).href)
      await expect(page.getByRole("heading", { name: "Cleared theme" })).toBeVisible()
      await expect(page.getByText("Discarded companion theme")).toHaveCount(0)
      expect(
        await page
          .locator("html")
          .evaluate((element) =>
            getComputedStyle(element).getPropertyValue("--docs-color-accent").trim(),
          ),
      ).not.toBe("#123456")
      await page.goto(new URL("/manual/reading/named/", host.url).href)
      await expect(page.locator("html")).toHaveCSS("--docs-color-accent", "#765432")
      await expect(page.getByText("Discarded companion theme")).toHaveCount(0)
      await page.goto(new URL("/manual/reading/disabled/", host.url).href)
      await expect(page.locator("html")).toHaveCSS("--docs-color-accent", "#765432")
      await expect(page.getByRole("combobox", { name: "Runtime" })).toHaveCount(0)

      // Site's stylesheet assembly and Web's scoped token policy are shared. Keep both
      // browser renderers above, but run this identical CSS-mode matrix on one host.
      if (renderer === "solid") return

      await host.close()
      host = undefined
      await mkdir(join(root, "site"), { recursive: true })
      await writeFile(
        join(root, "site/style.css"),
        "main { color: var(--docs-color-accent, navy) }",
      )
      const config = join(root, "docs.config.ts")
      const source = await readFile(config, "utf8")
      for (const cssMode of ["replace-skin", "replace"]) {
        await writeFile(config, source.replace("theme: {", `theme: { cssMode: "${cssMode}",`))
        await buildSite(root, { ssr: true })
        host = await serveSite(root, { port: 0, host: "127.0.0.1" })
        await page.goto(new URL("/manual/reading/named/", host.url).href)
        await expect(page.getByRole("main")).toHaveCSS(
          "color",
          cssMode === "replace-skin" ? "rgb(118, 84, 50)" : "rgb(0, 0, 128)",
        )
        await host.close()
        host = undefined
      }
    } finally {
      await host?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}

test("Astro-backed Site builds a sealed static deployment and rebuilds the same source in dev", async ({
  page,
  request,
}) => {
  test.setTimeout(150_000)
  await mkdir(".docs-sdk", { recursive: true })
  const project = await mkdtemp(resolve(".docs-sdk/astro-site-"))
  const hosts: { close(): Promise<unknown> }[] = []
  try {
    await copyReferencePublication(project, { publicWorkflow: true, renderer: "solid" })
    const mount = "/manual"
    await writeFile(
      join(project, "docs.config.ts"),
      'export default { site: { url: "https://example.test/manual/" } }',
    )
    const dev = await startAstroSite(project, "dev")
    hosts.push(dev)
    const origin = new URL(dev.url).origin + mount
    await expectReferenceRoutes(page, origin)
    await expectReferenceFieldResponse(
      await request.get(origin + "/guide/workflow/" + fieldQuery, {
        headers: { accept: "text/markdown" },
      }),
    )
    const file = join(project, "content/pages/guide/reference.mdx")
    const before = await readFile(file, "utf8")
    const changed = "The revised settings belong to the field publication."
    await writeFile(file, before + "\n" + changed + "\n")
    await expect
      .poll(async () => (await request.get(origin + referenceRoute)).text(), { timeout: 30_000 })
      .toContain(changed)
    const target = await page.goto(origin + referenceRoute)
    expect(target?.status()).toBe(200)
    await expect(page.getByText(changed)).toBeVisible()
    await dev.close()
    hosts.pop()

    const siteInventory = await readFile(join(project, "dist/site/artifacts.json"))
    const preview = await startAstroSite(project, "static")
    hosts.push(preview)
    const astroInventory = await readFile(join(preview.output, mount.slice(1), "artifacts.json"))
    expect(astroInventory.equals(siteInventory), "Astro copies the sealed Site inventory").toBe(
      true,
    )
    const { files } = JSON.parse(astroInventory.toString()) as { files: Record<string, unknown> }
    for (const name of Object.keys(files)) {
      const deployed = await readFile(join(preview.output, mount.slice(1), name))
      const sealed = await readFile(join(project, "dist/site", name))
      expect(deployed.equals(sealed), name).toBe(true)
    }
    await expectReferenceRoutes(page, new URL(preview.url).origin + mount)
    await expectReferenceResponse(
      await request.get(
        new URL(mount + "/content" + referenceRoute + "index.md", preview.url).href,
      ),
    )
  } finally {
    await Promise.all(hosts.map((host) => host.close()))
    await rm(project, { recursive: true, force: true })
  }
})
