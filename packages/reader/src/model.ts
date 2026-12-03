import type { Evidence } from "./semantic.js"

export interface Identity {
  scope: string
  id: string
  dimensions?: Record<string, string>
}

export interface Provenance {
  git?: { source: string; commit: string; path: string; ownership: "upstream" }
  source: string
  revision?: string
  symbol?: string
  layer?: "template" | "collection" | "entry"
  position?: "before" | "body" | "after"
  /** 1-based inclusive line range in the source. */
  range?: { start: number; end: number }
  extractor?: { name: string; version: string }
  evidence?: Evidence
}

/**
 * Something a projection target cannot express. `warning` means readers of that target lose content; `info` means a
 * deliberate reduction, such as an interactive example shown as text in Markdown.
 */
export interface ProjectionLoss {
  target: "web" | "markdown"
  kind:
    | "raw-html"
    | "interactive-example"
    | "mdx-component"
    | "custom-block"
    | "custom-mark"
    | "media-player"
    | "native-view"
  severity: "warning" | "info"
  source: string
  line?: number
  message: string
}

/** The authored Markdown heading count and the zero-based positions of rendered anchors in that sequence. */
export interface MarkdownHeadingIndexes {
  count: number
  indexes: number[]
}

const docsErrorBrand = Symbol.for("@docs-sdk-dev/core/DocsError")

/** Project modules loaded in a separate module namespace can use another copy of this class. */
export function isDocsError(value: unknown): value is DocsError {
  return value instanceof DocsError || (value instanceof Error && docsErrorBrand in value)
}

export interface DiagnosticFix {
  title: string
  operation: string
  version: number
  input: Readonly<Record<string, unknown>>
  source: string
  sourceRevision: string
}

export class DocsError extends Error {
  readonly [docsErrorBrand] = true
  readonly severity = "error" as const
  constructor(
    readonly code: string,
    message: string,
    readonly location: {
      source?: string
      section?: string
      field?: string
      document?: string
      line?: number
    } = {},
    readonly fixes?: readonly DiagnosticFix[],
  ) {
    super(message)
  }

  diagnostic() {
    return {
      code: this.code,
      severity: this.severity,
      message: this.message,
      ...this.location,
      ...(this.fixes?.length && { fixes: this.fixes }),
    }
  }
}
