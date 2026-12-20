import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { resolveTheme } from "../packages/core/src/theme.ts"
import {
  isSketchIconName,
  sketchIconDrawings,
  sketchIconPaths,
  sketchIconUrl,
  sketchTokens,
  type SketchIconName,
} from "../packages/web/src/sketch.ts"
import { sketchTheme as reactSketchTheme } from "../packages/react/src/sketch.ts"

const names = Object.keys(sketchIconDrawings) as SketchIconName[]

test("Sketch tokens pass theme validation and keep the Islands layout", () => {
  const theme = resolveTheme({}, sketchTokens)
  assert.equal(theme.light.colors.canvas, "#f4efe4")
  assert.equal(theme.dark.colors.canvas, "#1c1a17")
  assert.match(theme.light.typography.heading, /cursive$/)
  assert.equal(theme.light.layout.sidebarWidth, resolveTheme().light.layout.sidebarWidth)
})

test("Sketch icons render the same filled paths on every build", () => {
  for (const name of names) {
    const paths = sketchIconPaths(name)
    assert.ok(paths.length > 1, `${name} has a mark and crumbs`)
    assert.ok(
      paths.every((d) => /^M[\d.\- L]+Z/.test(d)),
      `${name} paths are closed polygons`,
    )
    assert.deepEqual(sketchIconPaths(name), paths, `${name} is deterministic`)
  }
  assert.notDeepEqual(sketchIconPaths("check"), sketchIconPaths("close"))
  assert.equal(isSketchIconName("rocket"), true)
  assert.equal(isSketchIconName("constructor"), false)
})

test("the Sketch stylesheet ships its heading font with the license", async () => {
  const styles = new URL("../packages/web/styles/", import.meta.url)
  const css = await readFile(new URL("sketch.css", styles), "utf8")
  const font = /font-family: DocsCaveat;\s*src: url\("\.\/(fonts\/sketch\/[^"]+\.woff2)"\)/.exec(
    css,
  )?.[1]
  assert.ok(font, "sketch.css declares the DocsCaveat face")
  assert.ok((await readFile(new URL(font, styles))).byteLength > 10_000)
  assert.match(
    await readFile(new URL("fonts/sketch/Caveat-OFL.txt", styles), "utf8"),
    /SIL Open Font License, Version 1\.1/,
  )
  assert.match(sketchTokens.typography?.heading ?? "", /^DocsCaveat,/)
})

test("the Sketch stylesheet carries the generated icons", async () => {
  const css = await readFile(new URL("../packages/web/styles/sketch.css", import.meta.url), "utf8")
  for (const name of ["chevron", "note", "tip", "important", "warning", "danger"] as const)
    assert.ok(
      css.includes(sketchIconUrl(name)),
      `run bun scripts/sketch-icons.ts to refresh ${name}`,
    )
})

test("the React Sketch layer renders the filter, set icons and custom icons", () => {
  const theme = reactSketchTheme({ icons: { rocket: () => createElement("i", null, "custom") } })
  assert.deepEqual(theme.tokens, sketchTokens)
  const icon = (name: string) =>
    renderToStaticMarkup(createElement("span", null, theme.NavigationIcon!({ name }) as ReactNode))
  assert.match(
    icon("book"),
    /data-docs-sketch-icon="book"[^>]*fill="currentColor"|fill="currentColor"[^>]*data-docs-sketch-icon="book"/,
  )
  assert.equal(icon("rocket"), "<span><i>custom</i></span>")
  assert.equal(icon("unknown"), "<span></span>")
  const Header = theme.Header as (props: { children: ReactNode }) => ReactNode
  const header = renderToStaticMarkup(createElement("div", null, Header({ children: "page" })))
  assert.match(header, /<filter id="docs-sketch-rough"/)
  assert.match(header, /page<\/div>$/)
})
