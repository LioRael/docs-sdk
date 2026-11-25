export interface Identity {
  scope: string
  id: string
  dimensions?: Record<string, string>
}

export interface Provenance {
  source: string
  revision?: string
  symbol?: string
  layer?: "template" | "collection" | "entry"
  position?: "before" | "body" | "after"
}

export interface Fragment {
  markdown: string
  source?: string
  example?: { id: string; source: string }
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
export interface Template<Data> {
  id: string
  source: string
  /** Definition revision supplied by a packaged template. The host hashes local template sources by default. */
  revision?: string
  sections: readonly {
    id: string
    title?: string
    required?: boolean
    build: (context: { data: Data }) => Contents | null
  }[]
  validateData?: (data: unknown) => data is Data
}
interface EntryMetadata {
  id: string
  title: string
  slug?: string
  dimensions?: Record<string, string>
  source?: string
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
  load: () => readonly Entry<Data>[] | Promise<readonly Entry<Data>[]>
}

export interface Artifact {
  markdown: string
  html: string
  provenance: Provenance[]
  example?: Fragment["example"]
}
export interface Section {
  id: string
  title?: string
  artifacts: Artifact[]
}
export interface Document {
  identity: Identity & { dimensions: Record<string, string> }
  key: string
  route: string
  title: string
  mode: "template" | "replacement" | "markdown"
  binding?: string
  template?: { id: string; revision: string }
  customOrder?: boolean
  sections: Section[]
  omitted: { id: string; provenance: Provenance[] }[]
  provenance: Provenance[]
}
export interface ReadSource {
  (path: string): Promise<{ text: string; revision: string }>
}

export class DocsError extends Error {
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
