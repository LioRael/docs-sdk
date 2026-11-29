/** A location chosen by a consuming application. Embedded placements can omit a route. */
export interface ViewPlacement {
  id: string
  route?: string
}

export interface Identity {
  scope: string
  id: string
  dimensions?: Record<string, string>
}

import type { EntityInput, EntityType, Evidence } from "./semantic.js"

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

/** One prop a reader can change in an example's playground, and the value it starts with. */
export interface ExampleControl {
  name: string
  kind: "boolean" | "string" | "number" | "select" | "text"
  /** The values a `select` offers. */
  options?: readonly string[]
  value?: string | number | boolean
  description?: string
}
/** A playground for an example: the component module it renders, and the props readers can change. */
export interface ExampleControls {
  source: string
  export: string
  props: readonly ExampleControl[]
  /** Props the example passes that no control edits; the playground passes them as they are. */
  fixed?: Readonly<Record<string, string | number | boolean>>
}
export interface Fragment {
  /** Losses reported while producing this fragment from another source. */
  losses?: readonly ProjectionLoss[]
  markdown: string
  source?: string
  example?: { id: string; source: string; controls?: ExampleControls }
  /** Entity IDs this content was generated from. They become derivedFrom relations of the section. */
  derivedFrom?: readonly string[]
}

export type Content = Fragment | { file: string }
export type Contents = Content | readonly Content[]
export interface SectionOverride {
  before?: Contents | null
  replace?: Content | false | null
  after?: Contents | null
  omit?: boolean
  title?: string | null
}
export interface TemplateConfig {
  order?: readonly string[]
  sections?: Record<string, SectionOverride>
}
export interface TemplateContract {
  /** Entity type that each entry using the template must supply. */
  entityType?: EntityType
  /** Targets on which the assembled sections must be free of projection warnings. */
  requiredProjections?: readonly ProjectionLoss["target"][]
}
export interface Template<Data> {
  id: string
  source: string
  /** Definition revision supplied by a packaged template. The host hashes local template sources by default. */
  revision?: string
  contract?: TemplateContract
  sections: readonly {
    id: string
    title?: string
    required?: boolean
    /** `source` is where the entry was declared, for provenance of text that comes from entry data. */
    build: (context: { data: Data; source: string }) => Contents | null
  }[]
  validateData?: (data: unknown) => data is Data
}
interface EntryMetadata {
  id: string
  title: string
  /** One or two sentences for search results, link previews and the HTML description. */
  description?: string
  /**
   * This edition translates another: `from` names the dimensions that differ (such as `{ locale: "en" }`) and
   * `revision` pins the source edition's authored-content revision the translation was made from.
   */
  translation?: Translation
  slug?: string
  dimensions?: Record<string, string>
  source?: string
  /** Typed entities a provider extracted for this entry, such as a component and its props. */
  entities?: readonly EntityInput[]
}
export type Entry<Data> = EntryMetadata & (
  | { data: Data; order?: readonly string[]; sections?: Record<string, SectionOverride>; replace?: never }
  | { replace: Content; data?: never; order?: never; sections?: never }
)
export interface Collection<Data> {
  id: string
  scope: string
  template: Template<Data>
  templateConfig?: string
  /** Where entries are declared. Entry provenance falls back to it before the template source. */
  source?: string
  load: () => readonly Entry<Data>[] | Promise<readonly Entry<Data>[]>
}

/**
 * Something a projection target cannot express. `warning` means readers of that target lose content; `info` means a
 * deliberate reduction, such as an interactive example shown as text in Markdown.
 */
export interface ProjectionLoss {
  target: "web" | "markdown"
  kind: "raw-html" | "interactive-example" | "mdx-component" | "custom-block" | "custom-mark" | "media-player"
  severity: "warning" | "info"
  source: string
  line?: number
  message: string
}

/** The authored Markdown heading count and the zero-based positions of rendered anchors in that sequence. */
export interface MarkdownHeadingIndexes { count: number; indexes: number[] }

export interface Artifact {
  markdown: string
  html: string
  provenance: Provenance[]
  losses?: ProjectionLoss[]
  /** Site-absolute links and images, checked against the published routes when the site is written. */
  links?: { url: string; line?: number; image?: true; media?: true }[]
  /** Headings inside the artifact, in order, with the anchor IDs they render with. Sections are anchored by their own ID. */
  headings?: { id: string; text: string; depth: number }[]
  headingIndexes?: MarkdownHeadingIndexes
  /** Additional fragment targets emitted in the web projection. */
  anchors?: string[]
  example?: Fragment["example"]
  derivedFrom?: readonly string[]
}
export interface Section {
  id: string
  title?: string
  artifacts: Artifact[]
}
export interface Translation { from: Record<string, string>; revision: string }

export interface Document {
  identity: Identity & { dimensions: Record<string, string> }
  key: string
  route: string
  title: string
  description?: string
  translation?: Translation
  /** Frontmatter fields Docs SDK does not define, as the author wrote them, for themes, plugins and agents. */
  meta?: Record<string, unknown>
  /** Entities the page describes, pinned to the entity revision it was written against. */
  references?: readonly { object: string; revision?: string }[]
  mode: "template" | "replacement" | "markdown"
  binding?: string
  template?: { id: string; revision: string }
  customOrder?: boolean
  sections: Section[]
  omitted: { id: string; provenance: Provenance[] }[]
  provenance: Provenance[]
  entities?: readonly EntityInput[]
}
export interface ReadSource {
  /** Byte-capable hosts can also expose an independent copy of the original input on demand. */
  (path: string): Promise<{ text: string; revision: string; bytes?: () => Uint8Array; git?: Provenance["git"] }>
}

const docsErrorBrand = Symbol.for("@docs-sdk-dev/core/DocsError")

/** Project modules loaded in a separate module namespace can use another copy of this class. */
export function isDocsError(value: unknown): value is DocsError {
  return value instanceof DocsError || value instanceof Error && docsErrorBrand in value
}

export class DocsError extends Error {
  readonly [docsErrorBrand] = true
  readonly severity = "error"
  constructor(readonly code: string, message: string, readonly location: {
    source?: string; section?: string; field?: string; document?: string; line?: number
  } = {}) {
    super(message)
  }

  diagnostic() {
    return { code: this.code, severity: this.severity, message: this.message, ...this.location }
  }
}
