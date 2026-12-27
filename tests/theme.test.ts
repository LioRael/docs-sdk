import assert from "node:assert/strict"
import test from "node:test"
import { defaults, tokenize } from "../packages/site/assets/highlight.ts"
import { siteSettings } from "../packages/cli/src/web.ts"
import { defineConfig, defineTokens } from "@docs-sdk-dev/site/config"
import { defineTheme, defineRenderers, defineThemeProfile } from "@docs-sdk-dev/solid/theme"
import { palettes, resolveTheme, type ThemeConfig } from "@docs-sdk-dev/core/theme"
import officialConfig from "../apps/web/docs.config.ts"
import { hasPassiveThemeSlots } from "@docs-sdk-dev/node/internal/site-build"

test("theme resolution is isolated, serializable and inherits individual appearance values", () => {
  const preset = defineTokens({
    id: "manual",
    title: "Manual",
    tokens: {
      code: { syntax: "ayu" },
      colors: { accent: "#abc", text: { dark: "#eee" } },
      layout: { sidebarWidth: "18rem" },
    },
  })
  const config = defineConfig({
    site: {
      theme: {
        presets: [preset],
        preset: "manual",
        density: "compact",
        contrast: "increased",
        tokens: {
          code: { syntax: { dark: "github-high-contrast" } },
          colors: { accent: { light: "#345" } },
        },
      },
    },
  })
  const base = resolveTheme()
  const result = resolveTheme(config.site!.theme)
  assert.deepEqual(
    [base.preset, base.appearance, base.density, base.contrast, base.cssMode],
    ["default", "system", "comfortable", "standard", "extend"],
  )
  assert.deepEqual([result.light.colors.accent, result.dark.colors.accent], ["#345", "#abc"])
  assert.equal(result.light.code.syntax, "ayu")
  assert.equal(result.dark.code.syntax, "github-high-contrast")
  assert.equal(result.dark.code.lineNumbers, "hidden")
  assert.equal(result.dark.colors.text, "#eee")
  assert.equal(result.light.colors.text, "#171717")
  assert.equal(result.dark.layout.sidebarWidth, "18rem")
  assert.notEqual(result.light.spacing.codeInset, base.light.spacing.codeInset)
  assert.notEqual(result.dark.colors.border, base.dark.colors.border)
  assert.deepEqual(result, resolveTheme(JSON.parse(JSON.stringify(config.site!.theme))))
  assert.deepEqual(base, resolveTheme())
})

test("the default Islands palette matches explicit Slate in both appearances", () => {
  assert.deepEqual(resolveTheme(), resolveTheme({ palette: "slate" }))
  const highContrast = resolveTheme({ contrast: "increased" })
  assert.equal(highContrast.light.colors.border, "#707070")
  assert.equal(highContrast.dark.colors.muted, "#dddddd")
  const customNeutral = resolveTheme({ neutral: "#a68570" })
  assert.equal(customNeutral.light.colors.accent, resolveTheme().light.colors.accent)
  assert.notEqual(customNeutral.dark.colors.canvas, resolveTheme().dark.colors.canvas)
})

test("the official site retains its original Islands colors", () => {
  const { light, dark } = resolveTheme(officialConfig.site!.theme)
  assert.deepEqual(
    [light.colors.accent, dark.colors.accent, light.colors.focus, dark.colors.focus],
    ["#345344", "#c5d9c8", "#204fd6", "#a8bbff"],
  )
  assert.deepEqual([light.colors.canvas, dark.colors.canvas], ["#ffffff", "#151715"])
  assert.deepEqual([light.code.background, dark.code.background], ["#edefea", "#323632"])
})

test("built-in presets resolve distinct tokens and accept site overrides", () => {
  const islands = resolveTheme()
  const ui = resolveTheme({ preset: "uisdk" })
  const fuma = resolveTheme({
    preset: "fumadocs",
    density: "compact",
    contrast: "increased",
    tokens: {
      colors: { canvas: { light: "#fff" } },
      layout: { sidebarWidth: "300px" },
    },
  })
  assert.equal(islands.light.layout.sidebarWidth, "320px")
  assert.equal(ui.light.layout.sidebarWidth, "256px")
  assert.equal(fuma.light.layout.sidebarWidth, "300px")
  assert.equal(fuma.light.colors.canvas, "#fff")
  assert.equal(fuma.dark.colors.canvas, "#121212")
  assert.equal(fuma.light.colors.border, "#707070")
  assert.equal(fuma.light.spacing.navigationInset, ".12rem")
  assert.throws(
    () => resolveTheme({ presets: [{ id: "fumadocs", title: "Duplicate" }] }),
    /duplicate preset fumadocs/,
  )
})

test("invalid themes identify the configuration field, including unused registrations", () => {
  const p = { id: "x", title: "X" }
  for (const [input, field] of [
    [{ preset: "unknown" }, "preset"],
    [{ presets: [p, p] }, "presets"],
    [{ presets: {} }, "presets"],
    [{ presets: [{ id: "default", title: "X" }] }, "id"],
    [{ presets: [{ ...p, tokens: { other: {} } }] }, "other"],
    [{ tokens: { code: { syntax: { dark: "missing" } } } }, "syntax.dark"],
    [{ tokens: { code: { lineNumbers: "yes" } } }, "lineNumbers"],
    [{ density: "dark" }, "density"],
    [{ contrast: null }, "contrast"],
    [{ appearance: "auto" }, "appearance"],
    [{ cssMode: "add" }, "cssMode"],
    [{ tokens: { colors: [] } }, "colors"],
    [{ tokens: { colors: { accent: { dim: "#fff" } } } }, "dim"],
    [{ tokens: { colors: { accent: "red; color: green" } } }, "accent"],
    [{ tokens: { layout: { sidebarWidth: -1 } } }, "sidebarWidth"],
    [
      { tokens: { layout: { mobileBreakpoint: "1000px", narrowBreakpoint: "999px" } } },
      "mobileBreakpoint",
    ],
    [{ tokens: { typography: { body: {} } } }, "body"],
  ] as const) {
    assert.throws(() => resolveTheme(input as unknown as ThemeConfig), {
      code: "DOCS_SITE_INVALID",
      message: new RegExp(field),
    })
  }
})

test("validating replacement mode requires a captured stylesheet", () => {
  for (const cssMode of ["replace", "replace-skin"] as const) {
    assert.throws(() => siteSettings({ theme: { cssMode } }, [], false), {
      code: "DOCS_SITE_INVALID",
      message: `site.theme.cssMode ${cssMode} requires site/style.css.`,
    })
    assert.doesNotThrow(() => siteSettings({ theme: { cssMode } }, [], true))
    assert.equal(resolveTheme({ cssMode }).cssMode, cssMode)
  }
})

test("headless Site mode needs no stylesheet and leaves the default theme unchanged", () => {
  assert.doesNotThrow(() => siteSettings({ theme: { cssMode: "none" } }, [], false))
  assert.equal(resolveTheme({ cssMode: "none" }).cssMode, "none")
  assert.equal(resolveTheme().cssMode, "extend")
})

test("Solid theme composition preserves layouts and renderer profiles", () => {
  const base = defineTheme({
    Layout: (props) => props.regions.article(),
    renderers: defineRenderers({ heading: null }),
  })
  const theme = defineTheme({
    extends: base,
    profiles: { print: defineThemeProfile({ renderers: { link: null } }) },
  })
  assert.equal(theme.Layout, base.Layout)
  assert.equal(theme.renderers?.heading, null)
  assert.equal(theme.profiles?.print?.renderers.link, null)
})

test("literal theme slots do not suppress enhancement for authored controls or delegated markup", () => {
  const theme = (markup: string, parameters = "") => `
    import { defineTheme as theme, staticRegion as slot } from "@docs-sdk-dev/solid/theme"
    export default theme({
      tokens: { colors: { accent: "#753" } },
      slots: { "brand.after": slot((${parameters}) => ${markup}) },
    })
  `
  assert.equal(
    hasPassiveThemeSlots("site/theme.tsx", theme('<a href="/reference/">Notes</a>')),
    true,
  )
  assert.equal(
    hasPassiveThemeSlots(
      "site/theme.tsx",
      theme("<span>{content}<small>Notes</small></span>", "{ children: content }"),
    ),
    true,
  )
  assert.equal(
    hasPassiveThemeSlots("site/theme.tsx", theme("<span>{title}</span>", "{ title }")),
    false,
  )
  assert.equal(
    hasPassiveThemeSlots("site/theme.tsx", theme('<span data-docs-image-zoom="">Image</span>')),
    false,
  )
  assert.equal(
    hasPassiveThemeSlots("site/theme.tsx", theme("<span>{dynamicContent()}</span>")),
    false,
  )
  assert.equal(hasPassiveThemeSlots("site/theme.tsx", theme("<Action />")), false)
  assert.equal(
    hasPassiveThemeSlots(
      "site/theme.tsx",
      theme('<a href="/reference/">Notes</a>').replace("@docs-sdk-dev/solid/theme", "./theme.ts"),
    ),
    false,
  )
})

test("brand seeds keep readable surfaces and honor individual semantic overrides", () => {
  function luminance(hex: string) {
    return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
      const c = Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255
      return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    }, 0)
  }
  assert.equal(resolveTheme({ palette: "green" }).dark.colors.accent, "#c5d9c8")
  assert.equal(
    resolveTheme({ palette: "indigo", contrast: "increased" }).light.colors.border,
    "#707070",
  )
  const syntax = [
    ...tokenize('const brand = { label: "demo" } // comment', "ts", defaults)!.flat(),
    ...tokenize('<section class="panel">Read</section>', "html", defaults)!.flat(),
    ...tokenize("card { color: red; }", "css", defaults)!.flat(),
  ]
  for (const palette of Object.keys(palettes) as (keyof typeof palettes)[]) {
    const theme = resolveTheme({ palette })
    for (const mode of ["light", "dark"] as const) {
      const { colors, code } = theme[mode]
      for (const piece of syntax) {
        const foreground = piece[mode]
        if (!foreground) continue
        const a = luminance(foreground),
          b = luminance(code.background)
        assert.ok(
          (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
          palette +
            " " +
            mode +
            " syntax " +
            piece.text +
            " " +
            foreground +
            " on " +
            code.background,
        )
      }
      assert.equal(colors.focus, colors.accent)
      for (const state of ["warning", "success", "danger", "info"] as const)
        assert.equal(colors[state], resolveTheme()[mode].colors[state])
      for (const foreground of [
        colors.accent,
        colors.muted,
        colors.text,
        colors.warning,
        colors.danger,
        colors.success,
        colors.info,
      ]) {
        for (const bg of [colors.canvas, colors.surface, colors.elevated, code.background]) {
          const a = luminance(foreground),
            b = luminance(bg)
          assert.ok(
            (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
            palette + " " + foreground + " on " + bg,
          )
        }
      }
    }
  }
  for (const accent of [
    "#ffffff",
    "#000000",
    "#ffff00",
    "#00ffff",
    "#ff00ff",
    "#0011bb",
    "#109948",
  ]) {
    const theme = resolveTheme({ accent, neutral: "#c68754" })
    for (const { colors } of [theme.light, theme.dark]) {
      for (const bg of [colors.canvas, colors.surface, colors.elevated, colors.onAccent]) {
        const a = luminance(colors.accent),
          b = luminance(bg)
        assert.ok(
          (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
          accent + " against " + bg,
        )
      }
    }
  }
  const theme = resolveTheme({
    palette: "rose",
    tokens: { colors: { accent: { dark: "#f1c1cb" } } },
  })
  assert.equal(theme.dark.colors.accent, "#f1c1cb")
  assert.equal(theme.light.colors.warning, resolveTheme().light.colors.warning)
  assert.throws(() => resolveTheme({ accent: "red" }), /rrggbb/)
  assert.throws(
    () =>
      resolveTheme({
        chrome: { regions: { before: [{ href: "javascript:alert(1)", label: "Bad" }] } },
      }),
    /Web link/,
  )
  assert.throws(() => resolveTheme({ chrome: { tree: { view: "guides", depth: -1 } } }), /depth/)
})

test("Reference is opt-in and validates the scope boundary", () => {
  const reference = resolveTheme({
    preset: "reference",
    tokens: { layout: { sidebarWidth: "270px" } },
  })
  assert.equal(reference.light.layout.sidebarWidth, "270px")
  assert.equal(reference.dark.layout.outlineWidth, "390px")
  const scopes = ["api/client", "lib"]
  assert.deepEqual(resolveTheme({ referenceScopes: scopes }).referenceScopes, scopes)
  assert.equal(resolveTheme().referenceScopes, undefined)
  for (const guideSidebar of ["auto", true, false] as const) {
    const mixed = resolveTheme({ referenceScopes: scopes, guideSidebar, referenceStyle: "islands" })
    assert.equal(mixed.guideSidebar, guideSidebar)
    assert.equal(mixed.referenceStyle, "islands")
  }
  const islands = resolveTheme({ preset: "reference", referenceStyle: "islands" })
  assert.equal(islands.light.colors.canvas, resolveTheme().light.colors.canvas)
  assert.throws(() => resolveTheme({ referenceStyle: "other" as never }), /referenceStyle/)
  assert.throws(() => resolveTheme({ guideSidebar: "yes" as never }), /guideSidebar/)
  for (const invalid of [[], ["/api"], ["a//b"], ["api/../guide"]]) {
    assert.throws(() => resolveTheme({ referenceScopes: invalid }), /referenceScopes/)
  }
  assert.throws(
    () => resolveTheme({ preset: "reference", referenceScopes: scopes }),
    /referenceScopes/,
  )
  assert.throws(() => resolveTheme({ preset: "reference", skin: "fumadocs" }), /skin/)
})
