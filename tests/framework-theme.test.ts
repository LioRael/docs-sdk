import assert from "node:assert/strict"
import test from "node:test"
import { renderToString } from "@solidjs/web"
import { createCompiler } from "@docs-sdk-dev/core"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import {
  DocsLayout,
  defineTheme,
  uiSdkTheme,
  type DocsLayoutProps,
} from "@docs-sdk-dev/solid/theme"

const props = {
  document: {
    identity: { scope: "help", id: "install", dimensions: {} },
    title: "Install",
    route: "/help/install/",
  },
  navigation: { groups: [], sections: [], editions: [], switchers: [] },
  locale: "en",
  siteTitle: "Toolkit",
  regions: { article: () => "Host article" },
} satisfies Omit<DocsLayoutProps, "regions"> & {
  regions: Pick<DocsLayoutProps["regions"], "article">
}

test("an embedded host inherits page placement, can replace it, and keeps headless article fallback", () => {
  const theme = defineTheme({
    Layout: (p) => [p.siteTitle, p.regions.outline(), p.regions.article()],
  })
  const embedded = defineTheme({
    extends: theme,
    EmbeddedLayout: (p) => [p.document.title, p.regions.article()],
  })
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

test("Solid and React inherit the same token overrides and region order", async () => {
  const { createElement } = await import("react")
  const { renderToStaticMarkup } = await import("react-dom/server")
  const {
    DocsLayout: ReactLayout,
    defineTheme: defineReactTheme,
    uiSdkTheme: reactTheme,
  } = await import("@docs-sdk-dev/react/theme")
  const tokens = { colors: { accent: "#527", muted: "#999" } }
  const overrides = { colors: { accent: { dark: "#dbf" } } }
  const solid = defineTheme({
    extends: defineTheme({ extends: uiSdkTheme, tokens }),
    tokens: overrides,
  })
  const react = defineReactTheme({
    extends: defineReactTheme({ extends: reactTheme, tokens }),
    tokens: overrides,
  })
  assert.deepEqual(react.tokens, {
    colors: { accent: { light: "#527", dark: "#dbf" }, muted: "#999" },
  })
  assert.deepEqual(react.tokens, solid.tokens)
  const resolved = resolveTheme({ tokens: { colors: { muted: "#888" } } }, react.tokens)
  assert.equal(resolved.light.colors.accent, "#527")
  assert.equal(resolved.dark.colors.accent, "#dbf")
  assert.equal(resolved.light.colors.muted, "#888")

  const regions = {
    header: () => "Header",
    search: () => "Search",
    navigation: () => "Nav",
    article: () => "Article",
    outline: () => "Outline",
    footer: () => "Footer",
  }
  const solidMarkup = renderToString(() => DocsLayout({ ...props, theme: solid, regions })).replace(
    /<!--.*?-->/g,
    "",
  )
  const reactMarkup = renderToStaticMarkup(
    createElement(ReactLayout, { ...props, theme: react, regions }),
  )
  const layout = /HeaderSearch<div[^>]*data-docs-layout[^>]*>NavArticleOutline<\/div>Footer/
  assert.match(solidMarkup, layout)
  assert.match(reactMarkup, layout)
  const embedded = defineReactTheme({
    extends: react,
    EmbeddedLayout: (layout) => layout.regions.article(),
  })
  assert.equal(
    renderToStaticMarkup(createElement(ReactLayout, { ...props, theme: embedded, regions })),
    "Article",
  )
})

test("React theme layers render named slots as native components and respect cleared ancestors", async () => {
  const { createElement, useId } = await import("react")
  const { renderToStaticMarkup } = await import("react-dom/server")
  const { defineTheme, composeThemes } = await import("@docs-sdk-dev/react/theme")
  const base = defineTheme({
    slots: {
      "article.before": ({ children }) => createElement("p", { id: useId() }, "Base ", children),
    },
  })
  const outer = defineTheme({
    slots: { "article.before": ({ children }) => createElement("div", { id: useId() }, children) },
  })
  const document = await createCompiler(async () => ({
    text: "Documentation.",
    revision: "1",
  })).page({
    id: "install",
    scope: "help",
    title: "Install",
    file: "install.md",
  })
  const regionProps = { ...props, document, children: "Article" }
  const inherited = composeThemes(base, { slots: { "article.before": undefined } }, outer)
  const Slot = inherited.slots!["article.before"]!
  const markup = renderToStaticMarkup(createElement(Slot, regionProps))
  const matches = [...markup.matchAll(/id="([^"]+)"/g)]
  assert.equal(matches.length, 2)
  assert.notEqual(matches[0]![1], matches[1]![1])
  assert.match(markup, /Base Article/)
  const cleared = composeThemes(base, { slots: { "article.before": null } }, outer)
  const Cleared = cleared.slots!["article.before"]!
  assert.match(
    renderToStaticMarkup(createElement(Cleared, regionProps)),
    /^<div id="[^"]+"><\/div>$/,
  )
})
