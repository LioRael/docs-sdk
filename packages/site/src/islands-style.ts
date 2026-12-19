import { readFile } from "node:fs/promises"

export const islandsSource = new URL(import.meta.resolve("@docs-sdk-dev/web/islands.css"))

export const themeScopeEnd =
  ' to ([data-docs-theme-scope]:not(html), [data-docs-style-isolate], [data-docs-example]:not([data-docs-inherit-theme]) > :not(.example-playground, .example-body, [data-docs-example-settled]), [data-docs-example-prerender]:not([data-docs-inherit-theme]) > :not(.playground-toolbar, .example-body, .example-playground), .example-body:not([data-docs-inherit-theme], [data-docs-inherit-theme] *) > :not(.playground-controls, [data-docs-example-error], [role="status"]), [data-docs-example-fallback]:not([data-docs-inherit-theme]) > *)'

export function withoutThemeScope(css: string) {
  return css
    .replace(/\/\* docs:theme-scope \*\/\s*(?:\/\* prettier-ignore \*\/\s*)?@scope[^{]+\{\n/, "")
    .replace(/\n\}\n\/\* docs:end-theme-scope \*\/\s*$/, "")
}

export function siteThemeScope(css: string) {
  return `@scope (html[data-docs-site-root])${themeScopeEnd} {${css}}`
}

export function islandsRules(
  source: string,
  mobile: string,
  narrow: string,
  frameworkShell = false,
) {
  const layout = frameworkShell
    ? source
    : source.replace(
        /\/\* docs:framework-shell \*\/[\s\S]*?\/\* docs:end-framework-shell \*\//g,
        "",
      )
  return layout
    .replaceAll(
      ":is(body, [data-docs-islands-shell])",
      frameworkShell ? "[data-docs-islands-shell]" : "body",
    )
    .replaceAll("/* islands mobile */ 760px", mobile)
    .replaceAll("/* islands narrow */ 1120px", narrow)
}

export function islandsStyleBoundary(mobile: string, narrow: string, frameworkShell: boolean) {
  return `/* docs-islands-layout ${mobile} ${narrow}${frameworkShell ? " shell" : ""} */`
}

export async function refreshIslandsRules(published: string) {
  const marker = /\/\* docs-islands-layout (\d+px) (\d+px)( shell)? \*\//.exec(published)
  if (!marker) return
  const [, mobile, narrow, shell] = marker
  return (
    published.slice(0, marker.index) +
    islandsRules(await readFile(islandsSource, "utf8"), mobile!, narrow!, !!shell)
  )
}
