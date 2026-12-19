export {
  DocsError,
  isDocsError,
  type Identity,
  type Provenance,
  type ProjectionLoss,
  type MarkdownHeadingIndexes,
} from "@docs-sdk-dev/reader"
import type {
  Context,
  PageReference,
  Identity,
  Provenance,
  ProjectionLoss,
  MarkdownHeadingIndexes,
} from "@docs-sdk-dev/reader"
export type { ViewPlacement } from "@docs-sdk-dev/reader/composition"

import type { StandardSchemaV1 } from "./frontmatter.js"
import type { EntityInput, EntityType } from "./semantic.js"
import type { AccessResource, AccessRule, AccessRules } from "./access.js"

export interface AccessOrigin {
  resource: AccessResource
  rules: AccessRules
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
  /** Whether the Site preview offers a scoped event trace. */
  trace?: boolean
  /** Props the example passes that no control edits; the playground passes them as they are. */
  fixed?: Readonly<Record<string, string | number | boolean>>
}
/**
 * An interactive part of a page that only the web shows, such as an API request panel. The web projection ends with an
 * empty `<div data-docs-widget="name" data-docs-props="…">` that a Web host can mount; Markdown keeps the fragment's
 * text and records an `info` projection loss.
 */
export interface Widget {
  /** Lowercase letters, digits and hyphens, such as `api-request`. Web hosts recognize widgets by name. */
  name: string
  /** JSON values only: the web reads them back with `JSON.parse`. */
  props: { readonly [key: string]: unknown }
  /** What Markdown readers miss, for the projection loss, such as "API request panel". */
  description: string
}
export interface IslandResourceFile {
  href: string
  kind: "module" | "style"
  bytes?: number
  credentials?: "anonymous" | "use-credentials"
}

export interface IslandResource {
  revision: string
  /** The ordered static dependency closure, including the entry. Only pass resources the current view can read. */
  files: readonly IslandResourceFile[]
}

export interface ResourcePreview {
  id: string
  entry: string
  css: readonly string[]
  source: string
  export: string
  revision?: string
  files?: readonly { path: string; kind: "module" | "style"; bytes: number }[]
}
/** Requested producer checks. A declaration carries no verifier result. */
export type ExampleVerification = Readonly<Partial<Record<"types" | "build" | "render", boolean>>>
/**
 * What a verifier recorded for one context variant of an example: its overall status, each check's outcome and the
 * exact software versions it ran with. A Site passes these to a theme that shows them.
 */
export interface ExampleVerificationSummary {
  readonly context: Readonly<Record<string, string>>
  readonly status: "passed" | "failed" | "stale" | "unverified"
  readonly checks: readonly {
    readonly kind: string
    readonly status: "passed" | "failed" | "skipped"
  }[]
  readonly software?: Readonly<Record<string, string>>
}
export interface ExampleSetup {
  /** The environment these sources expect, including the host where necessary. */
  environment: string
  /**
   * Unpinned registry names. A verification receipt records tested versions separately. A producer
   * replaces an empty list with the packages the example's files import.
   */
  packages: readonly string[]
  installCommands: ReturnType<typeof import("./package-install.js").packageInstallCommands>
}

/** Presentation for a trusted module. Use a sandbox for untrusted content. */
export interface ExamplePreview {
  layout?: "preview" | "code" | "tabs" | "split" | "stack"
  /** Show viewport, color scheme and fullscreen tools. */
  tools?: boolean
  /** Share edits among matching control schemas on the current page. */
  group?: string
  /** Mount in a shadow root. List self-contained styles in files instead of importing them globally. */
  isolated?: boolean
  /** Allow the host documentation theme to style this example. Defaults to independent styles. */
  theme?: "inherit"
  /** Add a live JSX usage file for the controlled export from this module specifier. */
  importFrom?: string
  /** Allow this instance to select an available variant independently of the page. */
  localDimension?: string
  tokens?: { background?: string; foreground?: string; inset?: string; minHeight?: string }
}

export interface ExampleModule {
  preview?: ExamplePreview
  /** Keep a browser-only example out of Site server rendering. */
  serverPreview?: false
  setup?: ExampleSetup
  preload?: import("./source-reference.js").IslandPreload
  verify?: ExampleVerification
  files?: readonly string[]
  resource?: ResourcePreview
  id: string
  source: string
  export?: string
  framework?: "react" | "vue" | "svelte"
  context?: Context
  controls?: ExampleControls
}
export interface ExampleVariant extends ExampleModule {
  context: Context
  markdown: string
  fallbackBlocks?: readonly import("./content-schema.js").LiteralBlock[]
  fallbackHtml?: string
}
export interface ContentScope {
  values: Record<string, string>
  locked?: readonly string[]
}
export interface ExampleAsset extends ExampleModule {
  when?: import("@docs-sdk-dev/reader").Condition
  offset?: number
  groupFallbackHtml?: string
  contextScope?: ContentScope
  projectionContext?: Record<string, string>
  variants?: readonly ExampleVariant[]
}
export interface Fragment {
  access?: AccessRule
  /** A registered example placement authored in a template. */
  exampleRef?: string
  outline?: readonly import("@docs-sdk-dev/reader").OutlineContribution[]
  /** Losses reported while producing this fragment from another source. */
  losses?: readonly ProjectionLoss[]
  markdown: string
  source?: string
  /** Display the Markdown as written. Value tokens, includes and directives stay text, as for untrusted content. */
  literal?: boolean
  /** Optional dimensions restrict when the browser can run this example. */
  example?: ExampleAsset
  /** A web-only widget shown after the fragment's content. The fragment still needs Markdown text of its own. */
  widget?: Widget
  /** Entity IDs this content was generated from. They become derivedFrom relations of the section. */
  derivedFrom?: readonly string[]
}

export type SemanticContent = (
  | ReturnType<typeof import("@docs-sdk-dev/reader").include>
  | ReturnType<typeof import("@docs-sdk-dev/reader").reference>
) & { source?: string }
export type Content = (
  | import("./bound-tabs.js").CallbackContent
  | Fragment
  | { file: string }
  | SemanticContent
  | (import("./content-schema.js").ContentTree & {
      source?: string
      derivedFrom?: readonly string[]
    })
) & {
  contextScope?: ContentScope
  access?: AccessRule
  /** How this specific content was produced, independent of other facts in its source file. */
  evidence?: Provenance["evidence"]
}
export type Contents = Content | readonly Content[]
export interface SectionOverride {
  /** Insert a new section before or after a section declared by the template or inherited configuration. */
  position?: { before: string; after?: never } | { after: string; before?: never }
  access?: AccessRule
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
  ancestors?: readonly { id: string; source: string; revision?: string }[]
  contract?: TemplateContract
  motion?: NonNullable<Document["presentation"]>["motion"]
  /** Default presentation items for the template's pages. Directories and documents override them by item ID. */
  presentation?: { items?: import("@docs-sdk-dev/reader").PresentationItems }
  sections: readonly {
    id: string
    title?: string | ((input: { data: Data; source: string }) => string)
    required?: boolean
    when?: import("@docs-sdk-dev/reader").Condition
    access?: AccessRule
    inheritedAccess?: AccessRules
    /** `source` is where the entry was declared, for provenance of text that comes from entry data. */
    build: (context: {
      data: Data
      source: string
      context?: Readonly<Record<string, string>>
      meta?: Readonly<NonNullable<Document["meta"]>>
    }) =>
      | Contents
      | null
      | import("./generation.js").PreparedSection
      | Promise<Contents | null | import("./generation.js").PreparedSection>
  }[]
  /** Validates entry input and supplies the normalized data to every section. */
  schema?: StandardSchemaV1<unknown, Data> &
    Partial<
      Pick<import("./schema.js").PortableSchema<unknown, Data>, "jsonSchema" | "outputJsonSchema">
    >
}
interface EntryMetadata {
  draft?: boolean
  availability?: Record<string, string>
  when?: import("@docs-sdk-dev/reader").Condition
  access?: AccessRule
  editionAccess?: AccessRule
  inheritedAccess?: AccessRules
  contextScope?: ContentScope
  navigationHidden?: boolean
  outline?: import("@docs-sdk-dev/reader").OutlineSetting
  scopedComponents?: readonly string[]
  metadataSchema?: string
  defaultOrigins?: readonly import("./folder-defaults.js").ScopedDefaultOrigin[]
  meta?: Record<string, unknown>
  showMetadata?: readonly string[]
  references?: Document["references"]
  accessOrigins?: readonly AccessOrigin[]
  sectionAccess?: Readonly<Record<string, AccessRule>>
  id: string
  title: string
  /** One or two sentences for search results, link previews and the HTML description. */
  description?: string
  metadata?: import("./metadata.js").MetadataInput
  derivedFrom?: import("./content-derivation.js").ContentDerivation
  /** A producer's field overlay that records the review of this generated edition. */
  derivationOverlay?: import("./content-derivation.js").DerivationOverlay
  slug?: string
  dimensions?: Record<string, string>
  dimensionDefinitions?: import("@docs-sdk-dev/reader").DimensionDefinitions
  source?: string
  /** Captured secondary sources used to assemble this entry, including field-specific enrichment. */
  provenance?: readonly Provenance[]
  /** Typed entities a provider extracted for this entry, such as a component and its props. */
  entities?: readonly EntityInput[]
}
export type Entry<Data> = EntryMetadata &
  (
    | {
        data: Data
        order?: readonly string[]
        sections?: Record<string, SectionOverride>
        replace?: never
      }
    | { replace: Content; data?: never; order?: never; sections?: never }
  )
export interface Collection<Data> {
  access?: AccessRule
  id: string
  scope: string
  template: Template<Data>
  templateConfig?: string
  /** Structured changes allowed on the registered configuration. An empty list makes it inspect-only. */
  templateOperations?: readonly "section.move"[]
  /** Where entries are declared. Entry provenance falls back to it before the template source. */
  source?: string
}

export type { RenderKind, RenderElement, RenderSegment } from "./render-plan.js"

export interface Artifact {
  access?: AccessRules
  blockId?: string
  dependencyContexts?: Readonly<Record<string, readonly Context[]>>
  valueReads?: readonly import("./values.js").ValueObservation[]
  renderPlan?: readonly import("./render-plan.js").RenderSegment[]
  renderKinds?: readonly import("./render-plan.js").RenderKind[]

  outline?: readonly import("@docs-sdk-dev/reader").OutlineContribution[]
  outlineRanges?: readonly (readonly [
    anchor: string,
    range: readonly [start: number, end: number],
  ])[]
  externalReferences?: readonly import("./semantic.js").ExternalReference[]
  markdown: string
  html: string
  provenance: Provenance[]
  losses?: ProjectionLoss[]
  /** Site-absolute links and images, checked against the published routes when the site is written. */
  links?: { url: string; line?: number; image?: true; media?: true }[]
  /** Headings inside the artifact, in order, with the anchor IDs they render with. Sections are anchored by their own ID. */
  headings?: { id: string; text: string; depth: number }[]
  /**
   * Headings inside document State branches that start hidden. Only the Web outline includes them. `index` counts the
   * `headings` that precede each one.
   */
  conditionalHeadings?: { id: string; text: string; depth: number; index: number }[]
  headingIndexes?: MarkdownHeadingIndexes
  /** Additional fragment targets emitted in the web projection. */
  anchors?: string[]
  example?: Fragment["example"]
  /** Project components the web mounts in place of their projection: the component name and its project-relative module. */
  embeddedExamples?: NonNullable<Fragment["example"]>[]
  islands?: {
    name: string
    module: string
    packageModule?: true
    export?: string
    framework?: "react" | "vue" | "svelte"
    offset?: number
    activation?: import("./components.js").IslandActivation
    preload?: import("./source-reference.js").IslandPreload
  }[]
  derivedFrom?: readonly string[]
  /**
   * Types for the artifact's `twoslash` code blocks, keyed by the offset of each block's `<pre>` in `html`. A Web
   * publication adds them when its host annotates code, so renderers show types without running a compiler.
   */
  codeAnnotations?: Readonly<Record<number, import("./code-annotations.js").CodeAnnotations>>
  /**
   * What a verifier recorded for each example the artifact shows, keyed by example ID. A Web publication adds it, so
   * hosts that render compiled documents show a theme's ExampleStatus without reading the semantic index.
   */
  exampleVerifications?: Readonly<Record<string, readonly ExampleVerificationSummary[]>>
}
export interface Section {
  access?: AccessRules
  generation?: import("./generation.js").GenerationPlan
  id: string
  title?: string
  artifacts: Artifact[]
}
/** A trusted producer-side module. Native hosts compile it with their own JSX and server/client rules. */
export interface NativePageView {
  module: string
  layout?: "docs" | "full" | "custom" | false
  interactive?: boolean
  /** A body is the canonical portable content and must agree with its rendered headings. */
  semantic?: boolean
  /** Replace the body while keeping the document's normal header and surrounding layout. */
  bodyOnly?: boolean
}

export interface Document {
  contextDefaults?: Record<string, string>
  contextVariants?: { context: Record<string, string>; document: Document }[]
  availability?: Record<string, string>
  when?: import("@docs-sdk-dev/reader").Condition
  /** Authored folder when it differs from the document's semantic scope. Used during navigation compilation. */
  navigationDirectory?: string
  outlineView?: import("@docs-sdk-dev/reader").OutlineView | null
  outlineName?: string
  defaultOrigins?: readonly import("./folder-defaults.js").ScopedDefaultOrigin[]
  access?: AccessRules
  contextScope?: ContentScope
  navigationHidden?: boolean
  outline?: import("@docs-sdk-dev/reader").OutlineSetting
  accessOrigins?: readonly AccessOrigin[]
  nativeView?: NativePageView
  dimensionDeclarations?: readonly import("@docs-sdk-dev/reader").DimensionDeclaration[]
  placementRoute?: string
  /** Stable values of the authored dynamic path, independent of URL aliases. */
  routeParameters?: Readonly<Record<string, string>>
  legacyIndex?: true
  identity: Identity & { dimensions: Record<string, string> }
  key: string
  route: string
  title: string
  description?: string
  /** Build-side SEO input, resolved against the public publication before delivery. */
  metadata?: import("./metadata.js").MetadataInput
  metadataSource?: string
  /** Authoring declaration; kept out of presentation and resolved against the compiled edition graph. */
  derivedFrom?: import("./content-derivation.js").ContentDerivation
  /** Field-level review record of a generated edition, kept out of presentation. */
  derivationOverlay?: import("./content-derivation.js").DerivationOverlay
  /** Applicable revision policies captured by the project compiler for this identity. */
  derivationDimensions?: readonly Pick<
    import("@docs-sdk-dev/reader").RegisteredDimension,
    "name" | "values" | "default" | "derivation"
  >[]
  /** Validated user-defined metadata for themes, plugins and Reader queries. */
  meta?: import("@docs-sdk-dev/reader").Manifest["documents"][number]["meta"]
  /** Author-selected custom metadata fields for the article header. */
  showMetadata?: readonly string[]
  presentation?: import("@docs-sdk-dev/reader").Manifest["documents"][number]["presentation"]
  /** Entities the page describes, pinned to the entity revision it was written against. */
  references?: readonly PageReference[]
  origin?: import("@docs-sdk-dev/reader").Manifest["documents"][number]["origin"]
  mode: "template" | "replacement" | "markdown"
  binding?: string
  /** The Source record selected for this authored projection. */
  sourceBinding?: { source: string; record: string }
  template?: { id: string; revision: string }
  customOrder?: boolean
  sections: Section[]
  omitted: { id: string; provenance: Provenance[] }[]
  provenance: Provenance[]
  entities?: readonly EntityInput[]
}
export interface ReadSource {
  readonly signal?: AbortSignal
  /** Read a host-authorized, pinned external snapshot. */
  external?(name: string): ReturnType<ReadSource>
  /** Byte-capable hosts can also expose an independent copy of the original input on demand. */
  (
    path: string,
  ): Promise<{ text: string; revision: string; bytes?: () => Uint8Array; git?: Provenance["git"] }>
}
