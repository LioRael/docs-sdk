import assert from "node:assert/strict"
import test from "node:test"
import { renderToString } from "@solidjs/web"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { DocsLayout, defineSolidTheme, type DocsLayoutProps } from "@docs-sdk-dev/framework-solid/theme"

const props = {
  document: { identity: { scope: "help", id: "install", dimensions: {} }, title: "Install", route: "/help/install/" },
  navigation: { groups: [], sections: [], editions: [], switchers: [] },
  locale: "en", siteTitle: "Toolkit",
  regions: { article: () => "Host article" },
} satisfies Omit<DocsLayoutProps, "regions"> & { regions: Pick<DocsLayoutProps["regions"], "article"> }

test("an embedded host inherits page placement, can replace it, and keeps headless article fallback", () => {
  const theme = defineSolidTheme({ Layout: p => [p.siteTitle, p.regions.outline(), p.regions.article()] })
  const embedded = defineSolidTheme({ extends: theme, EmbeddedLayout: p => [p.document.title, p.regions.article()] })
  const render = (options: Pick<Parameters<typeof DocsLayout>[0], "theme" | "surface">) =>
    renderToString(() => DocsLayout({ ...props, ...options })).replace(/<!--.*?-->/g, "")
  assert.equal(render({}), "Host article")
  assert.equal(render({ theme }), "ToolkitHost article")
  assert.equal(render({ theme: embedded }), "InstallHost article")
  assert.equal(render({ theme: embedded, surface: "page" }), "ToolkitHost article")
})

test("a host can emit the same resolved tokens within its help panel", () => {
  const theme = resolveTheme({ tokens: { colors: { accent: { light: "#527", dark: "#dbf" } } } })
  const css = themeTokenStyles(theme, ".product-help")
  assert.ok(!css.includes(":root"))
  assert.ok(css.includes(".product-help"))
  assert.ok(css.includes("--docs-color-accent: #527") && css.includes("--docs-color-accent: #dbf"))
  assert.ok(css.includes('[data-docs-theme="dark"]'))
})
