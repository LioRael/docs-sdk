export type InlinePart = {
  value: string
  mark?: "strong" | "emphasis" | "delete" | "link" | "break" | "inlineCode"
  linkId?: string
}
export type SourceInline = InlinePart & { raw: string; linkSuffix?: string }
export type BoundLink = {
  id: string
  element: Element
  href: string
  source: SourceInline
}
export const markupMessage =
  "This change cannot be saved without changing unsupported Markdown or layout. Use Undo or Workbench."
export const editorLink = "data-docs-editor-inline-link"

export function literal(value: string) {
  return (
    value
      .replace(/[\\`*_[\]<>#{}|~]/g, "\\$&")
      .replace(/&(?=(?:[a-z][a-z\d]*|#(?:x[\da-f]+|\d+));)/gi, "\\&")
      // A pasted line of hyphens is text, not a thematic break.
      .replace(/^-(?=(?:[ \t]*-){2,}[ \t]*$)/, "\\-")
      .replace(/^(?:[+\-=]|\d+[.)])(?=\s|$)/, (marker) =>
        marker.length === 1 ? "\\" + marker : marker.slice(0, -1) + "\\" + marker.slice(-1),
      )
  )
}

export function readInline(
  node: Element,
  reading = false,
  heading = false,
  links?: ReadonlyMap<string, BoundLink>,
) {
  const parts: InlinePart[] = []
  function visit(parent: ParentNode, mark?: InlinePart["mark"]) {
    for (const child of parent.childNodes) {
      if (child.nodeType === 3) {
        const text = child.textContent ?? ""
        // The Markdown HTML renderer emits a formatting newline after <br>.
        const value =
          parent === node && parts.at(-1)?.mark === "break" && !mark
            ? text.replace(/^\r?\n/, "")
            : text
        if (!value) continue
        const previous = parts.at(-1)
        if (previous && previous.mark === mark) previous.value += value
        else parts.push({ value, mark })
        continue
      }
      if (!(child instanceof Element)) throw new Error(markupMessage)
      if (!reading && child.matches("br") && parent === node && child === node.lastChild) continue
      if (
        !heading &&
        !mark &&
        node.matches("p") &&
        child.parentNode === node &&
        child.matches("br") &&
        !child.attributes.length
      ) {
        parts.push({ value: "\n", mark: "break" })
        continue
      }
      if (!reading && child.matches("span[style]") && child.attributes.length === 1) {
        // Chromium sometimes adds an inline paint wrapper when two blocks join.
        visit(child, mark)
      } else if (!reading && heading && child.matches('a[href^="#"]') && !child.children.length) {
        visit(child, mark)
      } else if (
        !heading &&
        !mark &&
        child.matches("code") &&
        !child.attributes.length &&
        !child.children.length
      ) {
        parts.push({ value: child.textContent ?? "", mark: "inlineCode" })
      } else if (
        !heading &&
        !mark &&
        child.matches(reading ? "a[href]" : `a[${editorLink}]:not([href])`) &&
        !child.children.length
      ) {
        const id = child.getAttribute(editorLink) ?? undefined
        const bound = id ? links?.get(id) : undefined
        if (!reading && !bound) throw new Error(markupMessage)
        parts.push({ value: child.textContent ?? "", mark: "link", linkId: id })
      } else if (
        !heading &&
        !mark &&
        !child.attributes.length &&
        child.matches("strong, b, em, i, del, strike, s")
      ) {
        visit(
          child,
          child.matches("del, strike, s")
            ? "delete"
            : child.matches("strong, b")
              ? "strong"
              : "emphasis",
        )
      } else throw new Error(markupMessage)
    }
  }
  visit(node)
  return parts
}

export function sameInline(a: readonly InlinePart[], b: readonly InlinePart[]) {
  return (
    a.length === b.length &&
    a.every((part, i) => part.value === b[i]?.value && part.mark === b[i]?.mark)
  )
}

function inlineBoundary(value: string | undefined, atEnd: boolean) {
  const character = Array.from(value ?? "").at(atEnd ? -1 : 0)
  if (!character || /\s/.test(character)) return "space"
  return /[\p{P}\p{S}]/u.test(character) ? "punctuation" : "word"
}

export function writeCodeSpan(value: string, original?: SourceInline) {
  if (!value.trim() || /[\r\n]/.test(value)) throw new Error(markupMessage)
  if (original?.mark === "inlineCode" && original.value === value) return original.raw
  // Reuse the author's delimiter when possible. CommonMark removes one
  // surrounding space on both sides of a non-blank code span.
  let length = original?.raw.match(/^`+/)?.[0].length ?? 1
  for (const match of value.matchAll(/`+/g)) length = Math.max(length, match[0].length + 1)
  const fence = "`".repeat(length)
  const pad =
    value.startsWith("`") || value.endsWith("`") || (value.startsWith(" ") && value.endsWith(" "))
      ? " "
      : ""
  return fence + pad + value + pad + fence
}

export function writeHeadingTitle(value: string) {
  // The leading H1 is page metadata. Its reader takes the raw label, so
  // escaping Markdown punctuation here would display literal backslashes.
  if (/[`\r\n]|#$/.test(value))
    throw new Error("Use a single line without backticks or a closing hash for the page title.")
  return value
}

function writePlainText(value: string, original: SourceInline | undefined, eol: string) {
  if (!value.includes("\n")) return literal(value)
  const previous = original?.value.split("\n")
  const raw = original?.raw.split(/\r?\n/)
  return value
    .split("\n")
    .map((line, i, lines) => {
      if (!original?.mark && raw && raw.length === previous?.length && previous[i] === line)
        return raw[i]
      // Keep the space before a following inline mark on the last line.
      return literal(i === lines.length - 1 ? line : line.trimEnd())
    })
    .join(eol)
}

export function writeInline(
  parts: readonly InlinePart[],
  original: readonly SourceInline[] | undefined,
  links: ReadonlyMap<string, BoundLink>,
  eol: string,
) {
  return parts
    .map((part, index) => {
      if (part.mark === "break")
        return original?.[index]?.mark === "break" ? original[index].raw : "\\" + eol
      if (part.mark === "link") {
        const bound = part.linkId ? links.get(part.linkId) : undefined
        if (!bound?.source.linkSuffix || !part.value.trim()) throw new Error(markupMessage)
        if (part.value === bound.source.value) return bound.source.raw
        return "[" + literal(part.value) + bound.source.linkSuffix
      }
      const existing = original?.[index]
      if (part.mark === "inlineCode") {
        if (parts[index - 1]?.mark === "inlineCode") throw new Error(markupMessage)
        return writeCodeSpan(part.value, existing)
      }
      const left = inlineBoundary(parts[index - 1]?.value, true)
      const right = inlineBoundary(parts[index + 1]?.value, false)
      if (
        part.value === existing?.value &&
        part.mark === existing.mark &&
        (!part.mark ||
          (left === inlineBoundary(original?.[index - 1]?.value, true) &&
            right === inlineBoundary(original?.[index + 1]?.value, false)))
      )
        return existing.raw
      if (!part.mark) return writePlainText(part.value, existing, eol)
      // Spaces selected at the edge of a mark belong outside the Markdown
      // delimiters, otherwise the text comes back unstyled on the next render.
      const text = part.value.trim()
      if (!text) return part.value
      const marker = part.mark === "strong" ? "**" : part.mark === "delete" ? "~~" : "*"
      const before = part.value.slice(0, part.value.length - part.value.trimStart().length)
      const after = part.value.slice(part.value.trimEnd().length)
      const escaped = literal(text)
      // Do not silently turn a style into visible asterisks when punctuation
      // or touching marks make this delimiter sequence invalid or ambiguous.
      if (
        (!before &&
          (parts[index - 1]?.mark ||
            (left === "word" && inlineBoundary(escaped, false) === "punctuation"))) ||
        (!after &&
          (parts[index + 1]?.mark ||
            (right === "word" && inlineBoundary(escaped, true) === "punctuation")))
      )
        throw new Error(markupMessage)
      return before + marker + escaped + marker + after
    })
    .join("")
}
