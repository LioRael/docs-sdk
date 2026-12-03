import test from "node:test"
import assert from "node:assert/strict"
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
