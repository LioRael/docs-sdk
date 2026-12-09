import { readFile } from "node:fs/promises"

export const islandsSource = new URL(import.meta.resolve("@docs-sdk-dev/web/islands.css"))

export function islandsRules(source: string, mobile: string, narrow: string) {
  return source
    .replace(/\/\* docs:framework-shell \*\/[\s\S]*?\/\* docs:end-framework-shell \*\//g, "")
    .replaceAll(
      'html[data-docs-preset="default"]:is([data-docs-islands-site], :has([data-docs-islands-shell]))',
      'html[data-docs-islands-site][data-docs-preset="default"]',
    )
    .replaceAll(":is(body, [data-docs-islands-shell])", "body")
    .replaceAll("/* islands mobile */ 760px", mobile)
    .replaceAll("/* islands narrow */ 1120px", narrow)
}

export function islandsStyleBoundary(mobile: string, narrow: string) {
  return `/* docs-islands-layout ${mobile} ${narrow} */`
}

export async function refreshIslandsRules(published: string) {
  const marker = /\/\* docs-islands-layout (\d+px) (\d+px) \*\//.exec(published)
  if (!marker) return
  const [, mobile, narrow] = marker
  return (
    published.slice(0, marker.index) +
    islandsRules(await readFile(islandsSource, "utf8"), mobile!, narrow!)
  )
}
