import { expect, test } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

const themeFiles = [
  "ui-sdk-document-components.css",
  "ui-sdk-layout.css",
  "site.css",
  "default-theme.css",
  "islands.css",
]

async function frameworkTheme() {
  return (
    await Promise.all(
      themeFiles.map((name) => readFile(resolve("packages/web/styles", name), "utf8")),
    )
  )
    .join("\n")
    .replace(/^@import[^;]+;/gm, "")
}

test("framework theme styles cannot cross host, live preview, or nested preset boundaries", async ({
  page,
}) => {
  const theme = await frameworkTheme()
  await page.setContent(`<!doctype html>
    <html data-docs-theme-scope data-docs-preset="default">
    <head><style>
      :root {
        --docs-color-text: white; --docs-color-canvas: #171717; --docs-color-surface: #292929;
        --docs-color-elevated: #292929; --docs-color-border: #aaa; --docs-color-muted: #ccc;
        --docs-typography-body: system-ui; --docs-typography-body-size: 14px;
      }
      .example-button { padding: 5px 11px; border-radius: 22px; color: rgb(39, 75, 110); }
    </style></head>
    <body>
      <header>
        <button data-slot="button">Host button</button>
        <div class="layout" id="host-layout">Host layout</div>
        <div id="host-popup" data-slot="select-content">Host popup</div>
        <nav class="sidebar"><ul id="host-list"><li>Host list</li></ul></nav>
      </header>
      <section data-docs-theme-scope data-docs-islands-shell data-docs-renderer="react">
        <div class="layout">
          <nav class="sidebar">
            <ul id="docs-list"><li><span>Group</span><ul><li><a href="/selected" aria-current="page">Selected</a></li></ul></li></ul>
          </nav>
          <main class="prose">
            <button data-slot="button">Islands button</button>
            <div data-docs-example-frame>
              <div data-docs-example>
                <div class="example-playground">
                  <header><button data-slot="button">Preview toolbar button</button></header>
                  <div class="example-body"><div data-docs-style-isolate><button class="example-button" data-slot="button">Live preview</button></div></div>
                </div>
              </div>
              <div data-docs-example-prerender><button data-docs-style-isolate class="example-button" data-slot="button">Server preview</button></div>
              <div data-docs-example-fallback><button class="example-button" data-slot="button">Fallback preview</button></div>
            </div>
            <div data-docs-style-isolate><div class="layout" id="custom-layout">Custom component</div></div>
            <section data-docs-theme-scope data-docs-preset="uisdk">
              <button data-slot="button">Legacy button</button>
              <div id="legacy-popup" data-slot="select-content">Legacy popup</div>
            </section>
          </main>
        </div>
        <footer class="site-footer">
          <div class="appearance footer-appearance">
            <div data-docs-appearance-options data-slot="toggle-group">
              <button data-slot="toggle" data-pressed aria-pressed="true">System</button>
            </div>
          </div>
        </footer>
      </section>
      <section data-docs-theme-scope data-docs-preset="default">
        <div id="islands-popup" data-slot="select-content">Islands popup</div>
      </section>
    </body></html>`)
  const host = page.getByRole("button", { name: "Host button" })
  const hostList = page.locator("#host-list")
  const hostListBefore = await hostList.evaluate((el) => {
    const style = getComputedStyle(el)
    return [style.listStyleType, style.paddingInlineStart]
  })
  const hostBefore = await host.evaluate((button) => {
    const style = getComputedStyle(button)
    return [style.display, style.boxShadow, style.padding]
  })
  await page.addStyleTag({ content: theme })
  expect(
    await host.evaluate((button) => {
      const style = getComputedStyle(button)
      return [style.display, style.boxShadow, style.padding]
    }),
  ).toEqual(hostBefore)
  expect(
    await hostList.evaluate((el) => {
      const style = getComputedStyle(el)
      return [style.listStyleType, style.paddingInlineStart]
    }),
  ).toEqual(hostListBefore)
  const docsLists = page.locator("#docs-list, #docs-list ul")
  for (const list of await docsLists.all()) {
    await expect(list).toHaveCSS("list-style-type", "none")
    await expect(list).toHaveCSS("padding-inline-start", "0px")
  }
  const footer = page.locator(".site-footer")
  await expect(footer).toHaveCSS("display", "flex")
  await expect(footer).toHaveCSS("min-block-size", "56px")
  await expect(page.locator("#host-layout")).toHaveCSS("display", "block")
  await expect(page.locator("#custom-layout")).toHaveCSS("display", "block")
  await expect(page.locator("#host-popup")).toHaveCSS("box-shadow", "none")
  for (const name of ["Live preview", "Server preview", "Fallback preview"]) {
    const preview = page.locator("button").filter({ hasText: name })
    await expect(preview).toHaveCSS("border-radius", "22px")
    await expect(preview).toHaveCSS("padding", "5px 11px")
    await expect(preview).toHaveCSS("box-shadow", "none")
  }
  await expect(page.getByRole("button", { name: "Preview toolbar button" })).toHaveCSS(
    "border-radius",
    "10px",
  )
  const button = page.getByRole("button", { name: "Islands button" })
  await expect(button).toHaveCSS("box-shadow", "none")
  await expect(button).toHaveCSS("border-radius", "10px")
  await expect(page.getByRole("button", { name: "System" })).toHaveCSS("border-width", "0px")
  await expect(page.getByRole("button", { name: "System" })).toHaveCSS("border-radius", "8px")
  const legacy = page.getByRole("button", { name: "Legacy button" })
  await expect(legacy).toHaveCSS("border-radius", "0px")
  await expect(legacy).not.toHaveCSS("box-shadow", "none")
  expect(
    await page.locator("#legacy-popup").evaluate((el) => getComputedStyle(el).boxShadow),
  ).not.toBe(await page.locator("#islands-popup").evaluate((el) => getComputedStyle(el).boxShadow))
})

test("the React framework shell keeps both viewport edges inset with and without a footer", async ({
  page,
}) => {
  const theme = await frameworkTheme()
  await page.setContent(`<!doctype html>
    <html data-docs-theme-scope data-docs-site-root data-docs-preset="default">
    <head><style>:root { --docs-layout-column-gap: 6px; }</style></head>
    <body>
      <section data-docs-theme-scope data-docs-islands-shell data-docs-renderer="react">
        <header class="bar">Header</header>
        <div class="layout"><main>Article</main></div>
        <footer class="site-footer">Footer</footer>
      </section>
    </body></html>`)
  await page.addStyleTag({ content: theme })

  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height })
    for (const footerVisible of [true, false]) {
      await page.locator(".site-footer").evaluate((footer, visible) => {
        footer.style.display = visible ? "" : "none"
      }, footerVisible)
      const edges = await page.locator("[data-docs-islands-shell]").evaluate((shell, footer) => {
        const top = shell.querySelector(".bar")!.getBoundingClientRect().top
        const bottom = shell
          .querySelector(footer ? ".site-footer" : ".layout")!
          .getBoundingClientRect().bottom
        const main = getComputedStyle(shell.querySelector("main")!)
        return [top, window.innerHeight - bottom, main.paddingTop, main.paddingBottom]
      }, footerVisible)
      expect(edges).toEqual(width === 390 ? [6, 6, "24px", "32px"] : [6, 6, "64px", "36px"])
    }
  }
})
