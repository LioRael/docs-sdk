import test from "node:test"
import assert from "node:assert/strict"
import { siteThemePlugins } from "@docs-sdk-dev/node/internal/project"
import { composeSiteTheme, defineThemePlugin } from "@docs-sdk-dev/site/theme-plugins"
import {
  composeThemes,
  isStaticRegion,
  staticRegion,
  type ThemeRegionProps,
} from "@docs-sdk-dev/web/theme"

type Props = ThemeRegionProps<string>
const props = { children: "header", locale: "en" } as unknown as Props

test("composed plugins wrap the same region in order and merge their renderers", () => {
  const banner = { Header: staticRegion((region: Props) => `banner+${region.children}`) }
  const ask = {
    Header: staticRegion((region: Props) => `${region.children}+ask`),
    renderers: { image: () => "zoom" },
  }
  const actions = {
    ArticleHeader: (region: Props) => `${region.children}+actions`,
    renderers: { link: () => "link" },
  }
  const theme = composeThemes<string>(banner, ask, actions)
  assert.equal(theme.Header!(props), "banner+header+ask")
  assert.equal(theme.ArticleHeader!(props), "header+actions")
  assert.deepEqual(Object.keys(theme.renderers ?? {}).sort(), ["image", "link"])
  assert.equal(isStaticRegion(theme.Header), true, "static plugins stay static together")
})

test("a region stays static only when every plugin wrapping it is static", () => {
  const theme = composeThemes<string>(
    { Header: staticRegion((region: Props) => `a+${region.children}`) },
    { Header: (region: Props) => `${region.children}+b` },
  )
  assert.equal(theme.Header!(props), "a+header+b")
  assert.equal(isStaticRegion(theme.Header), false)
  assert.equal(
    isStaticRegion(() => "x"),
    false,
  )
})

test("Site discovers explicit plugins and composes their required layers before dependents", () => {
  const files = [
    "site/plugins/z-base.ts",
    "site/plugins/alpha.ts",
    "site/plugins/alpha.client.ts",
    "site/plugins/unused.client.ts",
    "site/plugins/nested/hidden.ts",
    "node_modules/theme/site/plugins/installed.ts",
  ]
  assert.deepEqual(siteThemePlugins(files), [
    { id: "alpha", server: "site/plugins/alpha.ts", client: "site/plugins/alpha.client.ts" },
    { id: "z-base", server: "site/plugins/z-base.ts", client: undefined },
  ])
  assert.throws(
    () => siteThemePlugins([...files, "site/plugins/alpha.js"]),
    /Duplicate theme plugin/,
  )
  const base = { Header: () => "base" }
  const themed = composeSiteTheme(base, [
    [
      "alpha",
      files[1]!,
      defineThemePlugin({
        requires: ["z-base"],
        theme: { Header: (region) => `${region.children}+alpha` },
      }),
    ],
    ["z-base", files[0]!, { Header: (region) => `${region.children}+required` }],
  ])
  assert.equal(themed.Header!(props), "base+required+alpha")
  assert.throws(
    () => composeSiteTheme(base, [["alpha", files[1]!, { theme: base, requires: ["missing"] }]]),
    /Enable required theme plugin missing/,
  )
  assert.throws(
    () => composeSiteTheme(base, [["alpha", files[1]!, { theme: base, requires: ["alpha"] }]]),
    /Theme plugin cycle/,
  )
})
