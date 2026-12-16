import { posix } from "node:path"
import {
  inspectMdx,
  markdownLinks,
  materializeFumadocsConditions,
  parsePageFrontmatter,
} from "@docs-sdk-dev/core"
import { extractCodeRegion } from "fumadocs-core/mdx-plugins/remark-include"

/**
 * @param {string} value
 * @param {string} lang
 * @param {string} [meta]
 */
function codeFence(value, lang, meta) {
  const longest = Math.max(2, ...[...value.matchAll(/`+/g)].map((match) => match[0].length))
  const fence = "`".repeat(longest + 1)
  return fence + lang + (meta ? " " + meta : "") + "\n" + value.replace(/\n$/, "") + "\n" + fence
}

/**
 * Port the upstream app's static presentation contracts. Retain unknown JSX for the normal migration diagnostics.
 * @param {{
 *   file: string,
 *   body: string,
 *   framework?: string,
 *   frameworkName?: string,
 *   read: (path: string) => string | undefined,
 *   iconAssets?: Set<string>,
 *   stack?: string[],
 * }} options
 * @returns {string}
 */
export function prepareFumadocsArticle({
  file,
  body,
  framework,
  frameworkName,
  read,
  iconAssets,
  stack = [],
}) {
  const materialized = materializeFumadocsConditions(body, framework ? { framework } : {})
  const nodes = inspectMdx(materialized, { sourceRanges: true })
  const helpers = nodes
    .filter((node) => node.kind === "esm")
    .map((node) => materialized.slice(node.range.start, node.range.end))
  const nameImport = /^import \{ frameworkName \} from ['"]@\/lib\/framework['"];?$/m
  const hasName = framework && helpers.some((text) => nameImport.test(text))
  /** @type {{ start: number, end: number, replacement: string }[]} */
  const edits = []
  // This host uses literal Lucide imports as decorative title metadata. Keep the original SVG in the native article.
  if (iconAssets) {
    /** @type {Map<string, { start: number, end: number }>} */
    const imports = new Map()
    for (const node of nodes.filter((node) => node.kind === "esm")) {
      const raw = materialized.slice(node.range.start, node.range.end)
      const match = /^import \{ ([A-Z][A-Za-z0-9]+) \} from ['"]lucide-static['"];?$/.exec(raw)
      if (match) imports.set(match[1], node.range)
    }
    for (const node of nodes.filter((node) => node.kind === "esm")) {
      const raw = materialized.slice(node.range.start, node.range.end)
      const icon = /^export const frontmatter = \{ icon: ([A-Z][A-Za-z0-9]+) \};?$/.exec(raw)?.[1]
      if (!icon || !imports.has(icon)) continue
      const slug = icon.replace(/[a-z0-9][A-Z]/g, (pair) => pair[0] + "-" + pair[1]).toLowerCase()
      if (!iconAssets.has(slug)) continue
      edits.push(
        { ...imports.get(icon), replacement: "" },
        { ...node.range, replacement: "![](/fumadocs-icons/" + slug + ".svg)" },
      )
    }
  }
  for (const { kind, name, range, literalAttributes: attrs } of nodes) {
    const raw = materialized.slice(range.start, range.end)
    let replacement
    if (hasName && kind === "esm" && nameImport.test(raw)) replacement = raw.replace(nameImport, "")
    if (hasName && kind === "expression" && raw.trim() === "{frameworkName(props.framework)}")
      replacement = frameworkName
    if (kind === "jsx" && attrs) {
      if (
        name === "Installation" &&
        raw.trimEnd().endsWith("/>") &&
        Object.keys(attrs).length === 1 &&
        typeof attrs.name === "string" &&
        /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(attrs.name)
      )
        replacement =
          "Install to your codebase\n\nEasier customization & control.\n\n" +
          codeFence("npx @fumadocs/cli@latest add " + attrs.name, "bash")
      if (name === "Customization" && raw.trimEnd().endsWith("/>") && !Object.keys(attrs).length)
        replacement =
          "Install via Fumadocs CLI\n\nFor advanced customization that supported options cannot suffice.\n\n" +
          codeFence("npx @fumadocs/cli@latest customize", "bash")
      if (
        name === "Callout" &&
        !materialized.slice(0, range.start).split("\n").at(-1).trim() &&
        !materialized.slice(range.end).split("\n")[0].trim() &&
        !raw.includes("\n") &&
        /^<Callout(?:\s[^<>]*)?>[^]*<\/Callout>$/.test(raw)
      )
        replacement = raw
          .replace(/^(<Callout(?:\s[^<>]*)?>)/, "$1\n\n")
          .replace(/<\/Callout>$/, "\n\n</Callout>")
      if (
        name === "include" &&
        Object.keys(attrs).every((key) => ["cwd", "lang", "meta"].includes(key)) &&
        (attrs.cwd === undefined || attrs.cwd === true) &&
        [attrs.lang, attrs.meta].every(
          (value) => value === undefined || (typeof value === "string" && !/[\r\n]/.test(value)),
        )
      ) {
        const spec = raw
          .slice(raw.indexOf(">") + 1, raw.lastIndexOf("</include>"))
          .trim()
          .replaceAll("&#91;", "[")
          .replaceAll("&#93;", "]")
        const [input, fragment] = spec.split("#")
        if (!input || !/^[\w./()\[\]-]+$/.test(input) || posix.isAbsolute(input)) continue
        const target = posix.normalize(
          posix.join(attrs.cwd ? "apps/docs" : posix.dirname(file), input),
        )
        if (target.startsWith("../") || stack.includes(target) || target === file) continue
        const source = read(target)
        if (source === undefined) continue
        if (!attrs.lang && /\.mdx?$/.test(target)) {
          const lines = source.split("\n")
          let inner = lines.slice(parsePageFrontmatter(lines, target).end).join("\n")
          if (fragment) {
            const section = inspectMdx(inner, { sourceRanges: true }).find(
              (node) => node.name === "section" && node.literalAttributes?.id === fragment,
            )
            if (!section) continue
            const block = inner.slice(section.range.start, section.range.end)
            inner = block.slice(block.indexOf(">") + 1, block.lastIndexOf("</section>"))
          }
          // Unresolved relative content links belong to the included file; keep the include for explicit adaptation.
          if (
            markdownLinks(inner, { mdx: target.endsWith(".mdx") }).some(
              ({ url }) => !/^(?:[a-z][a-z0-9+.-]*:|[\/#])/i.test(url),
            )
          )
            continue
          replacement = prepareFumadocsArticle({
            file: target,
            body: inner,
            framework,
            frameworkName,
            read,
            iconAssets,
            stack: [...stack, file],
          })
        } else {
          const value = fragment ? extractCodeRegion(source, fragment) : source
          if (typeof value === "string")
            replacement = codeFence(value, attrs.lang ?? posix.extname(target).slice(1), attrs.meta)
        }
      }
    }
    if (replacement !== undefined) edits.push({ ...range, replacement })
  }
  // A replaced parent owns its source span. Its children must not apply a second overlapping edit.
  /** @type {typeof edits} */
  const disjoint = []
  for (const edit of edits.sort((a, b) => a.start - b.start || b.end - a.end))
    if (!disjoint.length || edit.start >= disjoint.at(-1).end) disjoint.push(edit)
  let result = materialized
  for (const { start, end, replacement } of disjoint.reverse())
    result = result.slice(0, start) + replacement + result.slice(end)
  return result
}
