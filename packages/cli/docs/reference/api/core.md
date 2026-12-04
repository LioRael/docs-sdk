# @docs-sdk-dev/core

## Exports

Import from `@docs-sdk-dev/core`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AccessDefinition

### AccessOrigin

### AccessResource

### AccessRule

### AccessView

### AccessViewPlan

### Artifact

### ArtifactInventory

The SHA-256 of the exact published bytes of every file except the inventory itself.

### AuditRecord

### AuthorDimensionDefinitions

### AuthoredPageData

### BrokenLink

### CallbackRead

### CodeAnnotation

A range of the shown code with a message, such as a type or an error. Offsets are UTF-16 code units.

### CodeAnnotationInput

A fenced code block a code annotator may annotate. `meta` is the rest of the fence's info string.

### CodeAnnotations

Type information for one code block. Offsets index into `code`, the code readers see.

### CodeAnnotator

Annotate a code block at build time, or return undefined to leave it as it is.

### CodeSearchPolicy

### Collection

### ComponentDefinition

A component MDX pages can use. Its portable projection supplies published Markdown, search, agents and the Site's
first paint. `web` optionally names a Solid module whose default export the Site mounts in its place.

### ComponentFramework

### ComponentProp

### ComponentProps

The props a projection receives: required ones always, the others when the page gives them.

### ComponentRegistry

### ComponentValue

A JSON value, the only kind of prop a page can pass: pages never run code.

### Content

### ContentCallbackHost

### ContentProvider

### ContentScope

### Contents

### Context

### ContextController

### ContextDeclaration

### ContextDefinition

### ContextKey

### ContextPersistenceBinding

### ContextRead

### ContextScope

### ContextScopeIdentity

### ContextScopeOptions

### ContextStorage

### ContextStoreOptions

### Contract

A verifiable promise about documentation. `check` returns a message when the variant breaks the promise, or null.
Rules must be deterministic facts about the semantic model, not taste.

### ContractConfig

Per-project settings. An exception names an entity ID (all variants) or a variant ID, with a reason.

### ContractFinding

### ContractReport

### ContractSeverity

### ContractView

What a contract check may read: the in-memory semantic reader satisfies it.

### CoveragePage

### DefinedExample

### DerivedContextKey

### DerivedDimensionValues

A declarative reference to a build-time semantic resource.

### Diagnostic

### Dimension

### DimensionDefinitions

### DimensionRole

### DimensionSelection

Author-side selection uses literal values where declared and strings for derived choices.

### DimensionValueResources

The resource projections available within one publication or authorized view.

### DiscoveredPage

Pages from files use one identity and navigation contract for Markdown, structured content and author modules. The
folder path is its scope and its file name its ID (`guide/configuration.md` is `guide`, `configuration`). The title
is the page's first `# heading`, or `title` in YAML frontmatter, which may also set `description`, `order`, `id`,
`slug`, `scope`, `dimensionDefinitions`, `dimensions`, `translatedFrom` and `references`, and keeps any other field as the page's `meta`. A folder's `_meta.json` may give it a `title` and list its `pages` (file IDs and subfolder names) in order;
the rest follow by `order`, then title. `@name=value` folders give a page an edition, as in Lenso Docs:
`cli/@version=v2/@locale=fr/install.md` is the v2 French edition of `cli/install`. Nothing is registered by hand.

Frontmatter and the title heading are blanked rather than removed from the text the page compiles, so source
lines in diagnostics and provenance still point into the file.

### DocsError

### Document

### DocumentationClientEvents

### DocumentationDiagnostic

### DocumentationEvent

### DocumentationEventData

### DocumentationEventHandlers

### DocumentationEventName

### DocumentationEventPhase

### DocumentationEventSink

### DocumentationEventSubject

### DocumentationServerEvents

### EditionChoice

One value of a dimension: the edition that changes only this dimension, or no route when that edition does not exist.

### EditionLink

### EditionPart

One rendered element: what to render, its attributes and its text. Adapters spread `attrs` as they are.

### EditionPolicy

How a project publishes its editions, as Lenso Docs' `editions` setting does. Every field is optional.

- `defaultVersion` / `defaultLocale`: editions with these values also answer at a shorter URL without them, so
  `/cli/install/` opens the default edition of `cli/install`. The full URL stays canonical.
- `locales`: the languages the site offers; the language switcher lists each, even for a page that lacks one.
- `fallbackToDefaultLocale`: a missing translation links to the same version's original in `defaultLocale`
  instead of being listed as unavailable.
- `entry`: the page ID that serves as a version's home (default `index`); when a page is missing from another
  version, the version switcher links there instead.

### EditionResolution

The edition a reader gets for a context: `exact` when one matches, `fallback` for the original of a missing
translation, `entry` for the home page of a version the document is missing from, or `unavailable` with the
editions that exist.

### EditionSwitcher

The choices for one dimension of the current document.

### EditionText

The words edition parts show; `englishEditionText` is the default, and the site passes its locale's labels.

### Editions

### EditionsOptions

### EditionsState

### EntityInput

### EntityType

Entity types with first-party meaning. Providers may contribute other lowercase types.

### EntityVariant

### Entry

### EvaluationAnswers

### Evidence

### ExampleAsset

### ExampleControl

One prop a reader can change in an example's playground, and the value it starts with.

### ExampleControls

A playground for an example: the component module it renders, and the props readers can change.

### ExampleDefinition

A versioned example remains ordinary template content with a portable first paint.

### ExampleGroupDefinition

### ExampleModule

### ExampleProjection

### ExampleProjectionInput

### ExampleVariant

### ExampleVariantDefinition

### ExampleVerification

Requested producer checks. A declaration carries no verifier result.

### ExampleVerificationSummary

What a verifier recorded for one context variant of an example: its overall status, each check's outcome and the
exact software versions it ran with. A Site passes these to a theme that shows them.

### ExternalReference

A reference to one independently verified publication, with an explicit target edition request.

### ExtractionSession

### FileChange

### FileSource

### FolderDefaults

### FolderMetadata

### Fragment

### FrontmatterSchema

### FrontmatterTarget

The page a schema is chosen for, so a project can give each section its own fields.

### GeneratedImage

### GeneratedImageInput

### GenerationPlan

### GenerationRevision

### Identity

### ImpactReport

### ImpactSemantics

Minimal read interface. Both createSemanticReader and createSemanticLoader satisfy it.

### IndexTextCache

Cache for derived build text. Use a separate namespace for each builder and compiler version.

### IslandActivation

### IslandPreload

### IslandResource

### IslandResourceFile

### JsonSchema

The JSON Schema subset operation contracts use. Validation covers exactly these keywords; anything else in a
schema is documentation only.

### LocalizedText

Text for every language, or one text per locale such as `{ "en": "Guides", "fr": "Guides pratiques" }`.

### Manifest

### MarkdownHeadingIndexes

The authored Markdown heading count and the zero-based positions of rendered anchors in that sequence.

### MdxConstruct

### MetadataDefinition

### MetadataDiagnostic

### MetadataInput

### MetadataLayer

### MetadataSelector

### ModuleSource

### NativePageView

A trusted producer-side module. Native hosts compile it with their own JSX and server/client rules.

### NavigableDocument

The document fields navigation needs. Both compiled documents and manifest entries satisfy it.

### Navigation

### NavigationDefinition

### NavigationGroup

### NavigationItem

### NavigationNode

A scope in the navigation tree: its own pages, then the scopes nested in it (`reference/pets` sits under
`reference`). `active` marks the scopes on the current page's path. A scope with no pages of its own still appears
when scopes nest under it.

### NavigationOptions

Group the documents once, then compute each page's navigation from the groups. A site renders navigation for every
page, so regrouping per page made a build quadratic in the number of documents.

### NavigationPlacement

### NavigationTransform

### NavigationViewDefinition

### OgCardInput

### OgImageInput

### OgNode

### OgRenderAsset

### OgRenderInput

### OgRendererDefinition

### OgTemplateDefinition

### Operation

### OperationEffect

`read` never changes project sources or published output. `write` may, and must be allowed explicitly.

### OperationRequest

### OperationResponse

The stable envelope every entry point (SDK, CLI, Agent tool) returns. Domain outcomes live in `result`.

### OperationState

What state an operation changes. Host state is private bookkeeping such as saved plans.

### OutlineBranch

### OutlineContribution

Describe a rendered anchor using the domain vocabulary of its producer.

### OutlineDefinition

An authoring definition. Discovery supplies the name when omitted.

### OutlineEntry

### OutlineItem

What a page's "On this page" list shows: each titled section, then the shallowest headings inside each section
(nested one level under a titled section). Deeper headings stay out so the list stays short.

### OutlineProjection

Additional organization for an in-memory view. Callbacks receive canonical entries.

### OutlineSetting

null clears inherited policies and restores the host's default view.

### OutlineView

Serializable policy for a selected view.

### PackageModuleSource

### PackageSource

### PageDiscovery

### PageDiscoveryInput

### PageInput

### PageReference

A page's pin on an entity, such as `api:reference/getComponent`, and the entity revision it was written against.

### PersistenceAdapter

### PersistenceAdapterContext

### PersistenceAdapterId

### PersistenceDiagnostic

### PersistenceLegacyKey

### PersistenceMigration

### PersistenceOptions

### PersistencePolicy

### PersistenceRuntime

### PersistenceRuntimeOptions

### PersistenceSnapshot

Serialized, validated preference records for the initial server and client render.

### PortableSchema

### ProjectContext

### ProjectionCache

### ProjectionLoss

Something a projection target cannot express. `warning` means readers of that target lose content; `info` means a
deliberate reduction, such as an interactive example shown as text in Markdown.

### Provenance

### ProviderAsset

### ProviderCache

Host-owned, in-memory cache. Holds at most one output per provider ID.

### ProviderCacheEntry

### ProviderCacheStore

A host may persist declared provider outputs. Core checks the key again before using a hit.

### ProviderDeclaration

### ProviderDiagnostic

### ProviderDiscovery

### ProviderOutput

### ProviderOutputKind

### ProviderReceipt

### PublicationHost

### PublicationProjection

### PublicationProjectionCatalog

### PublishedContext

Serializable contract explicitly published by a Site host for trusted, direct-DOM content.

### PublishedNavigation

### PublishedPersistencePolicy

### ReadSource

### ReadingPreferences

### Redirect

A URL the site used to serve, and where it now lives: a page route (optionally with a fragment) or an absolute URL.

### RegisteredDimension

### Relation

### RelationContribution

A source-owned edge contributed separately from either endpoint. The source edition is exact.

### RelationInput

### RelationQuery

### RelationType

### RenderElement

### RenderKind

A sanitized Web projection, retained only when a host has a server theme.

### RenderSegment

### Resolution

Exact means every dimension the variant declares equals the request. Extra requested dimensions are ignored, so a
locale-independent entity resolves under any locale. No partial match is ever returned as a fallback.

### ResolveDocumentInclude

### ResolveMdxFact

### ResolvePackageInclude

### ResolvedFolderDefaults

### ResolvedMetadata

### ResourcePreview

### RetrievalDataset

### RetrievalQuestion

### RouteStyle

How edition URLs spell an edition, resolved from the project's `dimensions`, `urls` and `editions` settings.

- `order`: the order dimensions appear in; defaults to version, then locale. Others follow alphabetically.
- `editions`: `"pairs"` (the default) names each dimension and value after the scope, `/cli/version/v2/locale/fr/install/`;
  `"values"` puts only the values first, `/v2/fr/cli/install/`.
- `omit`: dimension values canonical URLs leave out, such as `{ locale: "en" }` for `/v2/cli/install/`.

### SchemaInput

### SchemaIssue

### SchemaOutput

### ScopeBreadcrumb

### ScopedDefaultOrigin

### SearchEntry

One section edition in the search index. Terms are weighted counts; headings and titles count more than body text.

### SearchIndex

### SearchQueryOptions

### SearchRecord

A section edition's searchable text, for engines that tokenize and score text themselves, such as the site's static
search index. It is the same text `buildSearchIndex` counts: the page title, section heading, subheadings, the page
description on its first section, and the section's text without code blocks.

### SearchResult

### Section

### SectionOverride

### SemanticContent

### SemanticDiagnostic

### SemanticDiff

### SemanticEntity

### SemanticIndex

### SemanticPointer

Manifest pointer to a sharded semantic index. Shards are keyed by subject; see `shardKey`.

### SemanticShard

One subject's entities and every relation that starts or ends at them. Provenance records are stored once per shard
and referenced by position; variant and relation IDs are derived on load.

### SocialImage

### SourceIndex

Source path → the entity variants whose own or outgoing relation evidence names it. Derived from the semantic index, never maintained by hand.

### SourceNavigationView

### SourceReference

### SourceRole

### SourceViewLink

Only placed links and grouping labels cross from a source adapter to the edition-aware publisher.

### StandardSchemaV1

The Standard Schema interface (standardschema.dev) that Zod, Valibot, ArkType and others implement. Docs SDK depends
on the interface only, so a project brings the validation library it already uses.

### Template

### TemplateConfig

### TemplateContract

### TemplateDefinition

### TraceOptions

### TraceStep

### Translation

### TranslationReport

### TranslationRow

The state of one translation, as Lenso Docs' translation report gives it: for each original in the default locale,
each other locale the site offers is `missing`, `untracked` (it exists but names no revision it was made from),
`stale` (the original changed since) or `current`. `revision` is the original's current authored revision: the
value to record as `translatedFrom` once the translation has been reviewed.

### UrlPolicy

How a project spells edition URLs, the `urls` setting. Every field is optional and the default keeps the
pairs style.

- `editions`: `"pairs"` (the default) names each dimension and its value after the scope,
  `/cli/version/v2/locale/fr/install/`; `"values"` puts only the values first, in the project's `dimensions`
  order, `/v2/fr/cli/install/` (or `/fr/v2/cli/install/` with `dimensions: ["locale", "version"]`).
- `omitDefaults`: canonical URLs leave out `editions.defaultVersion` and `editions.defaultLocale`, so the default
  edition is `/cli/install/`; the full URL redirects there. Without it, the full URL is canonical and the shorter
  ones redirect.
- `redirectPairs`: with the values style, the pairs-style URLs a site published before switching (and their default
  short forms) redirect to the new URLs.

### ValueBinding

### ValueEnvironment

### ValueObservation

### ValueProvider

### ValueReference

### ValueResult

### VariantChange

### ViewPlacement

A location chosen by a consuming application. Embedded placements can omit a route.

### Widget

An interactive part of a page that only the web shows, such as an API request panel. The web projection ends with an
empty `<div data-docs-widget="name" data-docs-props="…">` that a Web host can mount; Markdown keeps the fragment's
text and records an `info` projection loss.

### analyzeImpact

Explain which documents, sections and entities a set of file changes affects. Seeds are the variants whose
provenance names a changed file; impact then flows backwards along derivedFrom (a fact changed, so what was
generated from it changed) and contains (a part changed, so its whole changed), matching edition contexts so a
French fragment does not mark the English page. The report is explainable: every document lists its causes.

### applyFolderDefaults

Apply directory metadata to a producer record entering the same document compiler as file-authored pages.

### auditReferenceCoverage

Audit the host-selected pages and independent source inventory in one edition. Also check references to removed facts.

### brokenLinks

Site-absolute links that point at nothing the build publishes. A page link (a path ending in `/` or without a file
extension) must be a page route or a redirect; a link into the published Markdown (`/content/...`) must name a
published file. With `files` (the static files the build publishes), an image must be one of them or a built asset
under `/assets/`. Pass the emitted asset paths after bundling to check those links exactly. Other files (downloads, `/robots.txt`) may belong to the host and are not checked. A fragment on a
link to a page (or on a same-page `#link`) must name one of its section or heading anchors; fragments through a
redirect are not checked, since the redirect may be to another site. Queries are ignored.

### buildNavigation

Navigation lists each document entity once, in first-appearance order within its scope. The link targets the
edition sharing the most dimension values with the current document, so moving between pages keeps the reader's
locale and version where one exists. This is a navigation preference, not fact resolution: Readers still
resolve exact contexts. `editions` lists every edition of the current document when there is more than one.

### buildSearchIndex

### buildSemanticIndex

### buildSourceIndex

### builtInContracts

### canonicalJson

Stable, ordering-independent JSON used for revisions.

### checkContracts

Check contracts against a semantic index. `only` limits the check to the given variant IDs, for changed-only runs.
Stale exception diagnostics are scoped to changed targets. When an exception spans editions, its status also
considers matching violations in editions outside the selected set.
Configuration errors throw.

### checkEditionRoutes

In the values style an edition URL starts with dimension values, so they must not read as anything else: a value
may not be a top-level scope, a reserved site directory (pass them as `reserved`), or a value of another dimension.
Fails with `DOCS_PROJECT_INVALID` at the first page that uses a conflicting value.

### classifyLink

Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection.

### cloneCompiledDocument

Clone an assembly for an independent caller while retaining evidence from parsing its exact Markdown.

### closestSubheading

The subheading of a result that shares the most words with a query, as search results point at it: whole words
count fully, and indexed words starting with a query word of four or more letters count half. None if nothing is shared.

### compileNavigationViews

Expand trusted project definitions once per published edition context. Only data crosses the publication boundary.

### componentFrameworks

### componentModules

The files each framework's `web` module may be, checked when the project loads and again by the Site.

### componentProps

An element's props from literal attributes: strings, bare attributes (true) and JSON in braces. Anything that would
need to run code is refused with its line, and props are checked against the declaration.

### componentRegistry

Check declarations once, when the project loads: names, props and modules.

### contentPageFields

### contentScope

### contextBinding

Shared Svelte-readable and React external-store binding. The originating controller enforces all writes.

### contextKey

### contractDiagnostic

### createAccessSession

A request owns its session and must create a fresh one after authorization changes.

### createCompiler

### createContextStore

### createDimensionInspector

Read-only context inspection also serves pinned hosts that do not own any mutable selection state.

### createDocumentationEvents

Each host owns its subscriptions. Event data is limited to facts approved for that scope.

### createEditions

### createExtractionSession

One captured project and authority. Record adapters and legacy fact providers use this same extraction queue.

### createGenerationCache

Coalesce work without making one caller's cancellation abort another caller's result.

### createManifest

### createManifestBuilder

Retain parses for only the last successful manifest. Anchors and section titles are remapped on every build.

### createNavigation

### createOperationClient

### createPersistenceRuntime

### createProjectionCache

Reuse Markdown projections across compilations in one host, retaining the most recently used entries.

### createPublicationProjectionCatalog

Delivery contracts for the standard static publisher.

### createReader

### createReferenceReader

### createSearch

BM25 ranking over section editions (k1 1.2, b 0.75), filtered to editions compatible with the context. A query
ranks with its `queryTerms`, so function words of its locale's language do not count. Prefix matches stand in for
stemming. Ties break by section ID so results are stable.

### createSearchRecordBuilder

Reuse Markdown text extraction for one previous build. Record metadata always comes from the current documents.

### createSemanticIndexBuilder

Cache compiled entities together with their outgoing edges. The current graph owns membership
and target validation, so dropping a producer cannot retain entities or relations.

### createSemanticLoader

Read Runtime over a sharded build. It loads only the shards that hold the requested entities and, for trace, the
shards of the entities it reaches. Each shard holds a subject's entities and every relation touching them.

### createSemanticReader

Read Runtime over a complete in-memory semantic index. It needs no build toolchain, file system or DOM.

### createSemanticShardEncoder

Keep one generation of encoded shards. Compare complete inputs, including incoming relations and evidence order.

### decodeArtifactInventory

Decode the v1 inventory used by both complete-directory verification and on-demand reads.

### decodeSemanticShard

Expand a serialized shard into entities and relations, restoring the IDs and provenance it stores compactly.

### defaultDimensions

The dimensions an edition's URL names first, in this order, as Lenso Docs does; others follow alphabetically.

### defaultEditionRedirects

The other URLs default editions answer at: each edition whose version or locale is the default also answers
without that dimension in its URL, as a redirect (with `omit`, that short URL is the page's own and the full URL
redirects instead). With `pairs`, a values-style project also redirects every pairs-style URL. A URL a page already
owns stays the page's; so does one a declared redirect uses (pass their `from` routes as `taken`).

### defineAccess

Define server policies alongside the host's session resolver. Context is inferred from the resolver.

### defineClaim

Check literal, type-sensitive expectations against the public fields of a semantic fact.

### defineCollection

### defineComponent

### defineContext

### defineContextKey

### defineDerivedContext

### defineDerivedSection

### defineDimensions

Declare project dimensions. Resource references are resolved and validated during project loading.

### defineDocument

### defineExample

### defineMeta

### defineMetadata

Declare SEO defaults with optional publication context and document selectors.

### defineNavigation

### defineOgRenderer

### defineOgTemplate

### defineOperation

Raw JSON Schema uses the handler's types. Portable schemas infer both sides of each transform.

### defineOutline

### definePersistenceAdapter

### defineTemplate

Declare sections by name, with static content, a callback, or the full section contract.

### defineTypedOperation

Compatibility entry for callers that declare both schemas with Standard Schema.

### describeOperations

What an Agent or CLI needs to choose and call an operation, without its implementation.

### diffArtifacts

Stable paths, including assets only one publication contains.

### diffSemanticIndexes

Compare two semantic indexes variant by variant on their data, not their revisions: revisions include whole-file
source revisions, so any edit to a file would change every entity it defines. Data equality is the precise test of
whether a fact or a section's content changed. `changedFiles` explains causes: the changed files a variant's
provenance names, before or after. An empty cause list means the change came from code the index cannot attribute,
such as a helper the project definition imports.

### dimensionContext

A page exposes only the finite keys visible at its semantic identity. Existing host grants retain their authority.

### dimensionPersistenceBinding

Address a Context key explicitly bound to this Dimension's semantic selection.

### discoverPages

Discover the pages under `directory` (a project path such as `content/pages`) from the project's files, in navigation
order: each folder's `_meta.json` order first, then by `order` and title, folders after their listed position.

### doc

### documentDimensions

Retain author provenance when declarations from an entry, overlay or source record contribute to one document.

### documentEntityId

### documentKey

### documentMarkdown

### documentMarkdownTitle

### documentParts

### documentationDiagnostics

### duplicateAnchors

Anchors that appear more than once on a page, such as a heading whose slug equals a section ID. Links to them are ambiguous.

### dynamicContent

### editSource

The project file a person edits to change a page: its entry source, never a package template.

### editionChoiceText

### editionEntries

An edition's dimensions in URL order: the style's order first, the rest alphabetically.

### editionLabel

### editionParts

The parts of edition switching, without a framework, as UI SDK's primitives give their parts: each part says which
element it is, its attributes (ARIA, `data-slot` names and state attributes to style with) and its text. A Solid,
React or any other adapter renders them; links and plain text only, so they work without JavaScript.

- `root`: `data-slot="editions"`.
- `dimensions[]`: a `nav` labelled with the dimension's name (`data-slot="edition-dimension"`, `data-dimension`), and
  one choice per value: a link (`aria-current` on the page's own, `data-via` when it falls back or goes to an entry
  page) or, without an edition, plain text marked `data-unavailable`.
- `list`: every combination (`data-slot="edition-list"`), when the document has more than one edition.

### editionPolicy

Check the `editions` export; mistakes fail with `DOCS_PROJECT_INVALID` and the field.

### editionPrefix

The leading path of an edition in the values style, such as `/fr/v2` (empty for pairs, or with every value omitted).
Pages of that edition, its scope roots and its home sit below it.

### editionRoute

An edition's URL names each dimension and its value as path segments, in the project's dimension order:
`/cli/version/v2/locale/fr/install/`. A page without editions is `/<scope>/<slug>/`. With the values style the
values lead instead, `/v2/fr/cli/install/`, and `omit` leaves default values out.

### encodeSemanticShards

Split an index into subject shards with digest-verified paths and contents.

### englishEditionText

### evaluateAnswers

Evaluate explicit answer assertions independently of the retrieval score. No network or model execution.

### evaluateRetrieval

Deterministic retrieval evaluation: does search put an expected section in the top k, in the asked edition, and
does that section cite the expected source? No model judges anything.

### exampleModuleKey

A loader key identifies the executable, independently of the example's document-local display identity.

### executeOperation

Validate, authorize, run and record one operation. Failures become structured diagnostics in the envelope, never
thrown errors, so every caller handles one shape. Operations that change state are reported to `onAudit` however
the request ends.

### extendTemplate

Replace named sections in place and append new sections, with the same ordering rules as template configuration.

### factPayload

Canonical producer bytes shared by semantic variants and a provider’s output receipt.

### fromNavigation

Use the stable placement IDs of unconditional groups with the given role in a Navigation View.

### groupExamples

### hasPackageIslands

Project package entries used by a delivered document.

### hasValueToken

### hostRedirects

The `_redirects` file Netlify and Cloudflare Pages read, so those hosts answer old URLs with a real 301 instead of
the static redirect page. Each old URL is listed with and without its trailing slash. Other hosts serve it as an
ordinary file and keep using the static pages.

### indexSearchRecords

### inlineCode

A Markdown code span that shows `text` exactly: the backtick run around it is longer than any run inside, and a
space pads text that starts or ends with a backtick (CommonMark strips one such space on each side).

### inspectMdx

List the MDX constructs in a document without compiling it, using the same rule as compilation (see `supported`). `lineOffset` accounts for lines a caller removed, such as
frontmatter, so lines point into the original file.

### interpolateValues

### isDocsError

Project modules loaded in a separate module namespace can use another copy of this class.

### isDocumentationEventName

### isEntityId

### isPackageModuleSpecifier

### isProviderAssetPath

### isPublicationPath

Raw publication filenames are relative to one host-owned directory. URL hosts encode the individual segments.

### islandPreloadPolicies

### languageName

A language by its own name ("Français" for fr); anything else as written.

### llmsFullText

The site's `llms-full.txt`: every page's published Markdown in one file, in manifest order, for an agent that reads a
whole site at once. Each page follows a `---` line and its URL, with its edition when it has one, so a reader can cite
the page and tell editions apart. `pages` holds each page's Markdown as published, links already mounted.

### llmsText

The site's `llms.txt` (llmstxt.org): one section per scope in manifest order, each page linked to its Markdown, with
its edition when it has one and its description when it has one, so an agent can choose what to read. `titles`
names scopes as the site's navigation does.

### localeAlternates

Language alternates for each page: the editions of the same document that differ from it only in `locale`. Pages
with one locale have none. Search engines use these (`hreflang`) to send readers to their language's edition.

### localeDimension

Find the edition dimension that carries locale semantics, including older publications.

### localized

Whether a value is text, or text per locale with locale tags as keys.

### localizedText

The text for a locale: its exact locale, then its language (`fr-CA` reads `fr`), then `fallback` (the project's
default locale), then the first one given. Plain text reads the same in every locale.

### localizedTitles

Section and folder titles resolved for one locale.

### markdown

### markdownAsMdx

Serialize the portable Markdown projection as literal MDX without turning prose into expressions.

### markdownDependencies

Discover graph reads using the same syntax tree as projection. Code is literal unless it opts into docs-values.

### markdownLinks

Links and link definitions in Markdown or MDX, from the syntax tree, so text inside code is never mistaken for a
link. Includes the destinations of semantic cards and media. Lines account for removed frontmatter.

### matchedRanges

Where a query's words appear in a displayed text, as sorted, non-overlapping `[start, end)` offsets, for highlighting
a result. Words match as ranking matches them: function words do not count, camelCase parts match on their own, and
a query word of four or more letters marks the start of a longer word it prefixes ("valid" in "validation").

### matchesMetadataSelector

### materializeFumadocsConditions

Materialize Fumadocs show blocks for a host-declared static route. Unknown expressions remain for migration diagnostics.

### mergeContentScope

### metadataDefinition

### metadataDocumentSourceStem

### metadataImageReferences

Authored image references use the same access dependencies as other publication assets.

### nav

### navigationChoiceIds

Placement IDs that have the declared role and a usable entry route in any visible edition.

### navigationPath

The first placement of a document is its default. A host retaining a placement may select its other path.

### nonPublicMetadata

### openPinnedReader

### operationDiagnostic

### outlineTree

Group a selected outline by visible parent without needing the document or inspecting the DOM.

### outlineViews

### pageAnchors

Every anchor a page has: its sections, headings and authored component anchors.

### pageBodyOffset

UTF-16 offset of the page body, preserving original CRLF and frontmatter bytes for source editors.

### pageFields

The frontmatter fields Docs SDK reads; any other field is kept as the page's `meta`.

### pageOutline

Works on compiled documents (headings on artifacts) and manifest entries (headings on sections).

### parsePageFrontmatter

YAML frontmatter between `---` lines, as Lenso Docs and Fumadocs read it: lists, nested objects and multi-line
values all work. Errors name the line in the file.

### parseValueReference

### planAccessView

Prepare the dependency boundary of an existing compiled publication. The plan belongs in trusted server storage.

### portableSchema

Attach a portable wire contract to an existing Standard Schema validator.

### prepareProviders

### projectExample

### projectionDiagnostic

### publicAccessView

Derive the build-safe view without invoking a context resolver or a policy.

### publishedDimensionValueIds

Stable resource choices represented in a published view.

### queryTerms

The words of a query that carry its meaning: its tokens without the function words of its language. The language
is the locale's (`fr-CA` uses `fr`); without a locale it is English, the interface's default, and a language
without a built-in list keeps every word. A query of only function words keeps them all, so it still finds something.

### readFolderMetadata

### readPage

Read one page file. `path` is relative to the pages directory; `source` is its project path.

### readPublicationArtifacts

Yield the manifest, the remaining verified files, then the exact inventory bytes as a receipt for the complete copy.

### readingContext

### redirectHtml

A static redirect page: works on any static host, keeps a plain link for clients that ignore refresh, is not indexed.

### relationId

Escape delimiters within endpoint IDs while retaining the common human-readable form.

### relationTypes

### removedRoutes

URLs a previous build served, as a page or a redirect, that the next one serves as neither.

### requestAccessView

Resolve and apply authorization once for this request before constructing a Reader or any projection.

### resolveContext

### resolveDocumentContext

Select the most specific compatible published selector. Incomparable matches stay ambiguous.

### resolveMetadata

Compute a single public route/indexing view before deriving crawler and card metadata.

### resolveOrder

### resolveRedirects

Validate redirects against the routes a build publishes and normalize `from` to the trailing-slash form routes use.
A redirect may not shadow a page, repeat a `from`, or point at a route the build does not publish: each of those
would serve a page that does not exist or hide one that does.

### resolveTemplateDefinition

Supply the identity and provenance of a convention-discovered definition.

### resolveValue

### routeStyle

The route style the compiler, redirects and checks share, from the `dimensions`, `urls` and `editions` settings.

### runProviders

Run page-independent providers against one host source reader. Each source is captured once in this run.

### schema

### scopeBreadcrumbs

Read the active scope path from outermost to innermost using the same labels and routes as navigation.

### scopeLabel

### scopeRootRedirects

A scope's own URL, such as `/components/` or `/reference/api/`, opens its first page in navigation order, the page
its header tab and breadcrumb link to, in the default edition where one exists. In the values style each edition
prefix does the same, `/fr/components/` in French, and the prefix itself (`/fr/`) opens the edition's first section.
A URL a page or another redirect already owns (pass the redirects' `from` routes as `taken`) stays theirs.

### scopedContext

Apply a placement's preferences without granting any component a new read or write capability.

### searchRecords

### sectionEntityId

### sectionMarkdown

### segmentSearchText

Insert word boundaries for CJK prose before either search engine builds or queries its index.

### selectNavigationView

### selectSourceView

### semanticComponents

Built-in semantic components. Content may use them without imports.

### semanticOutline

Validate and select entries from the canonical outline. A hidden parent promotes its children.

### shardKey

The subject an entity belongs to: its ID without the type prefix and `#` fragment. A document, its sections, a
component and its props share a subject, so one shard answers most questions about one page or component.

### sharedPageContext

Canonical route dimensions own the edition. The public pm preference selects installation examples on other pages.

### sortDocumentationDiagnostics

### source

### splitSearchIndex

One index per locale for sites with two or more: a locale's index keeps its own entries and those without a locale,
which are exactly the entries a search in that locale can return. Empty for sites with fewer locales.

### tokenize

Lowercase words of letters and digits in any script. camelCase identifiers also yield their parts, so
`defaultOpen` matches both "defaultopen" and "open". Single CJK characters remain searchable.

### translationReport

Report every translation the project should have. Locales come from `policy.locales`, or else from the locales the
scope publishes. Filter with `scope` (and its nested scopes), `locale` and `version`.

### urlPolicy

Check the `urls` export against the edition policy; mistakes fail with `DOCS_PROJECT_INVALID` and the field.

### validateConfig

### validateFrontmatter

Validate a page's whole frontmatter and return its `meta`: the validated fields Docs SDK does not read itself, so
defaults and transforms apply. Fields Docs SDK reads (title, description, order, …) keep their own checks and values;
a schema may still require or constrain them. Issues fail with `DOCS_PAGE_INVALID`, naming the field and its line.

### validateSchema

### value

### valueToken

### variantId

### webExampleVariants
