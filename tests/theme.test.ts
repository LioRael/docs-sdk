import assert from "node:assert/strict"
import test from "node:test"
import { siteSettings } from "../packages/cli/src/web.ts"
import { defineConfig, defineTheme } from "@docs-sdk-dev/site/config"
import { resolveTheme, type ThemeConfig } from "@docs-sdk-dev/core/theme"

test("theme resolution is isolated, serializable and inherits individual appearance values", () => {
  const preset = defineTheme({ id: "manual", title: "Manual", tokens: {
    code: { syntax: "ayu" }, colors: { accent: "#abc", text: { dark: "#eee" } }, layout: { sidebarWidth: "18rem" },
  } })
  const config = defineConfig({ site: { theme: { presets: [preset], preset: "manual", density: "compact", contrast: "increased",
    tokens: { code: { syntax: { dark: "github-high-contrast" } }, colors: { accent: { light: "#345" } } } } } })
  const base = resolveTheme()
  const result = resolveTheme(config.site!.theme)
  assert.deepEqual([base.preset, base.appearance, base.density, base.contrast, base.cssMode], ["default", "system", "comfortable", "standard", "extend"])
  assert.deepEqual([result.light.colors.accent, result.dark.colors.accent], ["#345", "#abc"])
  assert.equal(result.light.code.syntax, "ayu")
  assert.equal(result.dark.code.syntax, "github-high-contrast")
  assert.equal(result.dark.code.lineNumbers, "hidden")
  assert.equal(result.dark.colors.text, "#eee")
  assert.equal(result.light.colors.text, base.light.colors.text)
  assert.equal(result.dark.layout.sidebarWidth, "18rem")
  assert.notEqual(result.light.spacing.codeInset, base.light.spacing.codeInset)
  assert.notEqual(result.dark.colors.border, base.dark.colors.border)
  assert.deepEqual(result, resolveTheme(JSON.parse(JSON.stringify(config.site!.theme))))
  assert.deepEqual(base, resolveTheme())
})

test("invalid themes identify the configuration field, including unused registrations", () => {
  const p = { id: "x", title: "X" }
  for (const [input, field] of [
    [{ preset: "unknown" }, "preset"], [{ presets: [p, p] }, "presets"], [{ presets: {} }, "presets"],
    [{ presets: [{ id: "default", title: "X" }] }, "id"], [{ presets: [{ ...p, tokens: { other: {} } }] }, "other"],
    [{ tokens: { code: { syntax: { dark: "missing" } } } }, "syntax.dark"], [{ tokens: { code: { lineNumbers: "yes" } } }, "lineNumbers"],
    [{ density: "dark" }, "density"], [{ contrast: null }, "contrast"], [{ appearance: "auto" }, "appearance"],
    [{ cssMode: "add" }, "cssMode"], [{ tokens: { colors: [] } }, "colors"], [{ tokens: { colors: { accent: { dim: "#fff" } } } }, "dim"],
    [{ tokens: { colors: { accent: "red; color: green" } } }, "accent"], [{ tokens: { layout: { sidebarWidth: -1 } } }, "sidebarWidth"],
    [{ tokens: { layout: { mobileBreakpoint: "901px" } } }, "mobileBreakpoint"], [{ tokens: { typography: { body: {} } } }, "body"],
  ] as const) {
    assert.throws(() => resolveTheme(input as unknown as ThemeConfig), { code: "DOCS_SITE_INVALID", message: new RegExp(field) })
  }
})


test("validating replacement mode requires a captured stylesheet", () => {
  assert.throws(() => siteSettings({ theme: { cssMode: "replace" } }, [], false),
    { code: "DOCS_SITE_INVALID", message: /site.theme.cssMode replace requires site\/style.css/ })
})
