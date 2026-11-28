import type { ResolvedTheme, SyntaxPalette } from "@docs-sdk-dev/core/theme"

export interface CodePresentation {
  light: SyntaxPalette
  dark: SyntaxPalette
  lineNumbers: boolean
}

export type SiteRenderTheme = Pick<ResolvedTheme, "appearance" | "density" | "contrast" | "preset"> & { code: CodePresentation }

export function themeStyles(theme: ResolvedTheme, components: string) {
  const declarations = (scheme: "light" | "dark") => Object.entries(theme[scheme]).flatMap(([domain, tokens]) =>
    Object.entries(tokens).filter(([key, value]) => scheme === "light" ||
      (theme.light[domain as keyof typeof theme.light] as Record<string, string>)[key] !== value).map(([key, value]) => {
      const name = key.replace(/[A-Z]/g, letter => "-" + letter.toLowerCase())
      return `--docs-${domain === "colors" ? "color" : domain}-${name}: ${value};`
    })).join("\n")
  const { mobileBreakpoint, narrowBreakpoint } = theme.light.layout
  const responsive = components.replaceAll("/* mobile */560px", mobileBreakpoint).replaceAll("/* narrow */900px", narrowBreakpoint)
  const shadows = theme.light.shape.elevation === "raised"
  return `@layer docs.tokens, docs.components;
@layer docs.tokens {
  :root { ${declarations("light")}
    --docs-dialog-shadow: ${shadows ? "0 20px 50px rgb(0 0 0 / .25)" : "none"};
    --docs-menu-shadow: ${shadows ? "0 8px 24px rgb(0 0 0 / .12)" : "none"};
  }
  @media (prefers-color-scheme: dark) { :root:not([data-docs-theme="light"]) { ${declarations("dark")} } }
  :root[data-docs-theme="dark"] { ${declarations("dark")} }
}
@layer docs.components {
${responsive}
}
`
}
