# @docs-sdk-dev/core/reader

## Exports

Import from `@docs-sdk-dev/core/reader`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ArtifactInventory

The SHA-256 of the exact published bytes of every file except the inventory itself.

### CodeSearchPolicy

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

### EditionChoice

One value of a dimension: the edition that changes only this dimension, or no route when that edition does not exist.

### EditionLink

### EditionPart

One rendered element: what to render, its attributes and its text. Adapters spread `attrs` as they are.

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

### EvaluationAnswers

### ExternalReference

A reference to one independently verified publication, with an explicit target edition request.

### FileChange

### ImpactReport

### ImpactSemantics

Minimal read interface. Both createSemanticReader and createSemanticLoader satisfy it.

### LocalizedText

Text for every language, or one text per locale such as `{ "en": "Guides", "fr": "Guides pratiques" }`.

### Manifest

### NavigableDocument

The document fields navigation needs. Both compiled documents and manifest entries satisfy it.

### Navigation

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

### PublicationHost

### PublicationProjection

### PublicationProjectionCatalog

### PublishedNavigation

### ReadingPreferences

### RegisteredDimension

### RelationQuery

### Resolution

Exact means every dimension the variant declares equals the request. Extra requested dimensions are ignored, so a
locale-independent entity resolves under any locale. No partial match is ever returned as a fallback.

### RetrievalDataset

### RetrievalQuestion

### ScopeBreadcrumb

### SearchEntry

One section edition in the search index. Terms are weighted counts; headings and titles count more than body text.

### SearchIndex

### SearchQueryOptions

### SearchRecord

A section edition's searchable text, for engines that tokenize and score text themselves, such as the site's static
search index. It is the same text `buildSearchIndex` counts: the page title, section heading, subheadings, the page
description on its first section, and the section's text without code blocks.

### SearchResult

### SemanticDiff

### SourceIndex

Source path → the entity variants whose own or outgoing relation evidence names it. Derived from the semantic index, never maintained by hand.

### SourceRole

### TraceOptions

### TraceStep

### VariantChange

### analyzeImpact

Explain which documents, sections and entities a set of file changes affects. Seeds are the variants whose
provenance names a changed file; impact then flows backwards along derivedFrom (a fact changed, so what was
generated from it changed) and contains (a part changed, so its whole changed), matching edition contexts so a
French fragment does not mark the English page. The report is explainable: every document lists its causes.

### auditReferenceCoverage

Audit the host-selected pages and independent source inventory in one edition. Also check references to removed facts.

### buildNavigation

Navigation lists each document entity once, in first-appearance order within its scope. The link targets the
edition sharing the most dimension values with the current document, so moving between pages keeps the reader's
locale and version where one exists. This is a navigation preference, not fact resolution: Readers still
resolve exact contexts. `editions` lists every edition of the current document when there is more than one.

### buildSearchIndex

### buildSourceIndex

### builtInContracts

### checkContracts

Check contracts against a semantic index. `only` limits the check to the given variant IDs, for changed-only runs.
Stale exception diagnostics are scoped to changed targets. When an exception spans editions, its status also
considers matching violations in editions outside the selected set.
Configuration errors throw.

### classifyLink

Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection.

### closestSubheading

The subheading of a result that shares the most words with a query, as search results point at it: whole words
count fully, and indexed words starting with a query word of four or more letters count half. None if nothing is shared.

### createDimensionInspector

Read-only context inspection also serves pinned hosts that do not own any mutable selection state.

### createEditions

### createNavigation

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

### createSemanticLoader

Read Runtime over a sharded build. It loads only the shards that hold the requested entities and, for trace, the
shards of the entities it reaches. Each shard holds a subject's entities and every relation touching them.

### createSemanticReader

Read Runtime over a complete in-memory semantic index. It needs no build toolchain, file system or DOM.

### decodeArtifactInventory

Decode the v1 inventory used by both complete-directory verification and on-demand reads.

### decodeSemanticShard

Expand a serialized shard into entities and relations, restoring the IDs and provenance it stores compactly.

### defineClaim

Check literal, type-sensitive expectations against the public fields of a semantic fact.

### defineOutline

### diffArtifacts

Stable paths, including assets only one publication contains.

### diffSemanticIndexes

Compare two semantic indexes variant by variant on their data, not their revisions: revisions include whole-file
source revisions, so any edit to a file would change every entity it defines. Data equality is the precise test of
whether a fact or a section's content changed. `changedFiles` explains causes: the changed files a variant's
provenance names, before or after. An empty cause list means the change came from code the index cannot attribute,
such as a helper the project definition imports.

### dimensionPersistenceBinding

Address a Context key explicitly bound to this Dimension's semantic selection.

### doc

### documentKey

### documentMarkdown

### documentMarkdownTitle

### documentParts

### editSource

The project file a person edits to change a page: its entry source, never a package template.

### editionChoiceText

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

### englishEditionText

### evaluateAnswers

Evaluate explicit answer assertions independently of the retrieval score. No network or model execution.

### evaluateRetrieval

Deterministic retrieval evaluation: does search put an expected section in the top k, in the asked edition, and
does that section cite the expected source? No model judges anything.

### indexSearchRecords

### isPublicationPath

Raw publication filenames are relative to one host-owned directory. URL hosts encode the individual segments.

### languageName

A language by its own name ("Français" for fr); anything else as written.

### localeAlternates

Language alternates for each page: the editions of the same document that differ from it only in `locale`. Pages
with one locale have none. Search engines use these (`hreflang`) to send readers to their language's edition.

### localeDimension

Find the edition dimension that carries locale semantics, including older publications.

### localizedText

The text for a locale: its exact locale, then its language (`fr-CA` reads `fr`), then `fallback` (the project's
default locale), then the first one given. Plain text reads the same in every locale.

### localizedTitles

Section and folder titles resolved for one locale.

### matchedRanges

Where a query's words appear in a displayed text, as sorted, non-overlapping `[start, end)` offsets, for highlighting
a result. Words match as ranking matches them: function words do not count, camelCase parts match on their own, and
a query word of four or more letters marks the start of a longer word it prefixes ("valid" in "validation").

### navigationPath

The first placement of a document is its default. A host retaining a placement may select its other path.

### openPinnedReader

### outlineTree

Group a selected outline by visible parent without needing the document or inspecting the DOM.

### outlineViews

### pageOutline

Works on compiled documents (headings on artifacts) and manifest entries (headings on sections).

### queryTerms

The words of a query that carry its meaning: its tokens without the function words of its language. The language
is the locale's (`fr-CA` uses `fr`); without a locale it is English, the interface's default, and a language
without a built-in list keeps every word. A query of only function words keeps them all, so it still finds something.

### readPublicationArtifacts

Yield the manifest, the remaining verified files, then the exact inventory bytes as a receipt for the complete copy.

### readingContext

### resolveContext

### resolveDocumentContext

Select the most specific compatible published selector. Incomparable matches stay ambiguous.

### scopeBreadcrumbs

Read the active scope path from outermost to innermost using the same labels and routes as navigation.

### scopeLabel

### searchRecords

### sectionMarkdown

### segmentSearchText

Insert word boundaries for CJK prose before either search engine builds or queries its index.

### selectNavigationView

### semanticOutline

Validate and select entries from the canonical outline. A hidden parent promotes its children.

### sharedPageContext

Canonical route dimensions own the edition. The public pm preference selects installation examples on other pages.

### splitSearchIndex

One index per locale for sites with two or more: a locale's index keeps its own entries and those without a locale,
which are exactly the entries a search in that locale can return. Empty for sites with fewer locales.

### tokenize

Lowercase words of letters and digits in any script. camelCase identifiers also yield their parts, so
`defaultOpen` matches both "defaultopen" and "open". Single CJK characters remain searchable.
