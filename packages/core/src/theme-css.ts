import type { ResolvedTheme } from "./theme.js"

/** CSS for a trusted host selector. Set data-docs-theme on the selected element to override system appearance. */
export function themeTokenStyles(theme: ResolvedTheme, scope = ":root"): string {
  const selector = scope === ":root" ? scope : `:is(${scope})`
  const declarations = (scheme: "light" | "dark") =>
    Object.entries(theme[scheme])
      .flatMap(([domain, tokens]) =>
        Object.entries(tokens)
          .filter(
            ([key, value]) =>
              scheme === "light" ||
              (theme.light[domain as keyof typeof theme.light] as Record<string, string>)[key] !==
                value,
          )
          .map(([key, value]) => {
            const name = key.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase())
            return `--docs-${domain === "colors" ? "color" : domain}-${name}: ${value};`
          }),
      )
      .join("\n")
  const shadows = theme.light.shape.elevation === "raised"
  return `@layer docs.tokens {
  ${selector} { color-scheme: light dark; ${declarations("light")}
    --docs-dialog-shadow: ${shadows ? "0 20px 50px rgb(0 0 0 / .25)" : "none"};
    --docs-menu-shadow: ${shadows ? "0 8px 24px rgb(0 0 0 / .12)" : "none"};
  }
  @media (prefers-color-scheme: dark) { ${selector}:not([data-docs-theme="light"]) { ${declarations("dark")} } }
  ${selector}[data-docs-theme="light"] { color-scheme: light }
  ${selector}[data-docs-theme="dark"] { color-scheme: dark; ${declarations("dark")} }
}`
}
