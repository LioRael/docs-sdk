# Portable Reader

## Exports

Import from `@docs-sdk-dev/reader`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ArtifactInventory

The SHA-256 of the exact published bytes of every file except the inventory itself.

### CodeSearchPolicy

### ContentView

### Context

### ContextController

### ContextDefinition

### ContextKey

### ContextPersistenceBinding

### ContextPolicy

### ContextRead

### ContextScope

### ContextScopeIdentity

### ContextScopeKind

### ContextScopeOptions

### ContextStorage

### ContextStoreOptions

### DerivedContextKey

### DiagnosticFix

### Dimension

### DimensionDeclaration

### DimensionDefinitions

### DimensionInspection

### DimensionOwner

### DimensionPublication

### DimensionReason

### DimensionRequest

### DimensionSelection

Author-side selection with completion for the names and literal values in defineDimensions.

### DimensionStatus

### DocsError

### DocumentExport

A stable public name maps to an identity across editions, optionally restricted to one section.

### DocumentModule

### DocumentTarget

### EntityInput

An entity variant contributed by a provider or preset. Identical contributions merge; differing data conflicts.

### EntityType

Entity types with first-party meaning. Providers may contribute other lowercase types.

### EntityVariant

### Evidence

### ExternalReference

A reference to one independently verified publication, with an explicit target edition request.

### Identity

### LegacyHeadingRanges

### LocalizedText

Text for every language, or one text per locale such as `{ "en": "Guides", "fr": "Guides pratiques" }`.

### Manifest

### MarkdownHeadingIndexes

The authored Markdown heading count and the zero-based positions of rendered anchors in that sequence.

### ModuleImport

### NavigableDocument

The document fields navigation needs. Both compiled documents and manifest entries satisfy it.

### NavigationGroup

### NavigationItem

### NavigationNode

A scope in the navigation tree: its own pages, then the scopes nested in it (`reference/pets` sits under
`reference`). `active` marks the scopes on the current page's path. A scope with no pages of its own still appears
when scopes nest under it.

### NavigationPlacement

### OpenDocumentModule

### OutlineBranch

### OutlineContribution

Describe a rendered anchor using the domain vocabulary of its producer.

### OutlineDefinition

An authoring definition. Discovery supplies the name when omitted.

### OutlineDocument

### OutlineEntry

### OutlineProjection

Additional organization for an in-memory view. Callbacks receive canonical entries.

```typescript
/** Additional organization for an in-memory view. Callbacks receive canonical entries. */
export interface OutlineProjection extends OutlineDefinition {
    filter?: (entry: Readonly<OutlineEntry>) => boolean;
    group?: (entry: Readonly<OutlineEntry>) => string | undefined;
    compare?: (left: Readonly<OutlineEntry>, right: Readonly<OutlineEntry>) => number;
}
```

### OutlineSetting

null clears inherited policies and restores the host's default view.

### OutlineView

Serializable policy for a selected view.

```typescript
/** Serializable policy for a selected view. */
export interface OutlineView {
    mode?: "compact" | "full";
    include?: readonly string[];
    exclude?: readonly string[];
    depth?: readonly [
        number,
        number
    ];
    groupBy?: "kind" | "section";
    sort?: "document" | "title";
}
```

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

### PersistenceSlot

### PersistenceSnapshot

Serialized, validated preference records for the initial server and client render.

### ProjectedOutline

### ProjectionLoss

Something a projection target cannot express. `warning` means readers of that target lose content; `info` means a
deliberate reduction, such as an interactive example shown as text in Markdown.

### Provenance

### ProviderDeclaration

### ProviderDiagnostic

### ProviderOutputKind

### ProviderReceipt

### PublicationHost

### PublicationProjection

### PublicationProjectionCatalog

### PublishedDimensionPolicy

### PublishedNavigation

### PublishedPersistencePolicy

### ReadDocumentExport

### ReadingPreferences

### RegisteredDimension

### Relation

### RelationContribution

A source-owned edge contributed separately from either endpoint. The source edition is exact.

### RelationInput

### RelationQuery

### RelationType

### Resolution

Exact means every dimension the variant declares equals the request. Extra requested dimensions are ignored, so a
locale-independent entity resolves under any locale. No partial match is ever returned as a fallback.

### SemanticDiagnostic

### SemanticEntity

### SemanticIndex

### SemanticPointer

Manifest pointer to a sharded semantic index. Shards are keyed by subject; see `shardKey`.

### SemanticShard

One subject's entities and every relation that starts or ends at them. Provenance records are stored once per shard
and referenced by position; variant and relation IDs are derived on load.

### SourceRole

### TraceOptions

### TraceStep

### availableContextValues

Choices consistent with selections on the other axes. Never enumerate a product of dimensions.

### canonicalJson

Stable, ordering-independent JSON used for revisions.

### classifyLink

Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection.

### compareDocumentExports

Report removals and narrowing that can break an existing name. Internal identity moves are compatible.

### contextKey

### contextualSearch

Filter ranked sections by the Reader's choice for their logical document.

### createContextStore

### createDimensionInspector

Read-only context inspection also serves pinned hosts that do not own any mutable selection state.

### createDimensionRegistry

### createDimensionRuntime

### createDirectoryNavigation

Index directory order and edition variants once, then select the closest routes for a page.

### createPersistenceRuntime

### createPublicationProjectionCatalog

Delivery contracts for the standard static publisher.

### createReader

```typescript
export declare function createReader(manifest: Manifest, readText: (path: string) => Promise<string>, legacyHeadings?: LegacyHeadingRanges): {
    lookup: (identity: Identity) => {
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Frontmatter fields Docs SDK does not define, as the author wrote them. */
        meta?: Record<string, unknown>;
        origin?: {
            kind: "generated" | "overlay" | "authored";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "template" | "replacement" | "markdown";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        sections: {
            id: string;
            title?: string;
            /** UTF-16 offset of this section in the complete published Markdown. */
            documentOffset?: number;
            markdown: string;
            provenance: Provenance[];
            /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
            outline?: OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            /** Exact Markdown ranges for independent semantic outline anchors. */
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            /** A separately inventoried artifact for a short heading in a large section. */
            headingFiles?: Record<number, string>;
            /** Present when the Markdown heading order differs from the rendered anchors. */
            headingIndexes?: MarkdownHeadingIndexes;
        }[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    } | null;
    resolveCompatible: (identity: Identity) => Resolution<{
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Frontmatter fields Docs SDK does not define, as the author wrote them. */
        meta?: Record<string, unknown>;
        origin?: {
            kind: "generated" | "overlay" | "authored";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "template" | "replacement" | "markdown";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        sections: {
            id: string;
            title?: string;
            /** UTF-16 offset of this section in the complete published Markdown. */
            documentOffset?: number;
            markdown: string;
            provenance: Provenance[];
            /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
            outline?: OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            /** Exact Markdown ranges for independent semantic outline anchors. */
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            /** A separately inventoried artifact for a short heading in a large section. */
            headingFiles?: Record<number, string>;
            /** Present when the Markdown heading order differs from the rendered anchors. */
            headingIndexes?: MarkdownHeadingIndexes;
        }[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    }>;
    /** Read a published document using its declared policy. Older manifests keep strict compatible reads. */
    resolveEdition(identity: Identity): Resolution<{
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Frontmatter fields Docs SDK does not define, as the author wrote them. */
        meta?: Record<string, unknown>;
        origin?: {
            kind: "generated" | "overlay" | "authored";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "template" | "replacement" | "markdown";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        sections: {
            id: string;
            title?: string;
            /** UTF-16 offset of this section in the complete published Markdown. */
            documentOffset?: number;
            markdown: string;
            provenance: Provenance[];
            /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
            outline?: OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            /** Exact Markdown ranges for independent semantic outline anchors. */
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            /** A separately inventoried artifact for a short heading in a large section. */
            headingFiles?: Record<number, string>;
            /** Present when the Markdown heading order differs from the rendered anchors. */
            headingIndexes?: MarkdownHeadingIndexes;
        }[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    }> & {
        resolution?: Pick<DimensionInspection<{
            key: string;
            identity: Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: OutlineView | null;
            description?: string;
            /** Frontmatter fields Docs SDK does not define, as the author wrote them. */
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                /** UTF-16 offset of this section in the complete published Markdown. */
                documentOffset?: number;
                markdown: string;
                provenance: Provenance[];
                /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
                outline?: OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                /** Exact Markdown ranges for independent semantic outline anchors. */
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                /** A separately inventoried artifact for a short heading in a large section. */
                headingFiles?: Record<number, string>;
                /** Present when the Markdown heading order differs from the rendered anchors. */
                headingIndexes?: MarkdownHeadingIndexes;
            }[];
            /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
            losses?: (ProjectionLoss & {
                section: string;
            })[];
        }>, "requested" | "status" | "effective" | "resolved" | "reasons">;
    };
    context(identity: Identity, request?: DimensionRequest): DimensionInspection<{
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Frontmatter fields Docs SDK does not define, as the author wrote them. */
        meta?: Record<string, unknown>;
        origin?: {
            kind: "generated" | "overlay" | "authored";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "template" | "replacement" | "markdown";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        sections: {
            id: string;
            title?: string;
            /** UTF-16 offset of this section in the complete published Markdown. */
            documentOffset?: number;
            markdown: string;
            provenance: Provenance[];
            /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
            outline?: OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            /** Exact Markdown ranges for independent semantic outline anchors. */
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            /** A separately inventoried artifact for a short heading in a large section. */
            headingFiles?: Record<number, string>;
            /** Present when the Markdown heading order differs from the rendered anchors. */
            headingIndexes?: MarkdownHeadingIndexes;
        }[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    }>;
    navigation(identity: Identity, view?: string, placement?: string): {
        current: NavigationPlacement | undefined;
        breadcrumbs: NavigationPlacement[];
        previous: NavigationPlacement | undefined;
        next: NavigationPlacement | undefined;
        view: PublishedNavigation;
    } | null | undefined;
    outline(identity: Identity, view?: OutlineProjection | string): import("./outline.js").OutlineEntry[] | null;
    /** Resolve an HTTP pathname using the publication's canonical routes and declared aliases. */
    route(pathname: string): {
        status: "redirect";
        to: string;
        document?: undefined;
    } | {
        status: "not-found";
        to?: undefined;
        document?: undefined;
    } | {
        status: "document";
        document: {
            key: string;
            identity: Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: OutlineView | null;
            description?: string;
            /** Frontmatter fields Docs SDK does not define, as the author wrote them. */
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                /** UTF-16 offset of this section in the complete published Markdown. */
                documentOffset?: number;
                markdown: string;
                provenance: Provenance[];
                /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
                outline?: OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                /** Exact Markdown ranges for independent semantic outline anchors. */
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                /** A separately inventoried artifact for a short heading in a large section. */
                headingFiles?: Record<number, string>;
                /** Present when the Markdown heading order differs from the rendered anchors. */
                headingIndexes?: MarkdownHeadingIndexes;
            }[];
            /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
            losses?: (ProjectionLoss & {
                section: string;
            })[];
        };
        to?: undefined;
    };
    /** Like lookup, but explains a miss: the document does not exist, or exists only in other editions. */
    resolve(identity: Identity): Resolution<Manifest["documents"][number]>;
    /**
     * Read a document edition, section or rendered anchor. A heading reads its subsection and an independent
     * semantic anchor reads its projected block.
     */
    read(identity: Identity, sectionId?: string, headingId?: string): Promise<{
        markdown: string;
        id: string;
        title?: string;
        /** UTF-16 offset of this section in the complete published Markdown. */
        documentOffset?: number;
        provenance: Provenance[];
        /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
        outline?: OutlineContribution[];
        headings?: {
            id: string;
            text: string;
            depth: number;
        }[];
        /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
        headingRanges?: readonly (readonly [
            number,
            number
        ])[];
        /** Exact Markdown ranges for independent semantic outline anchors. */
        outlineRanges?: Record<string, readonly [
            number,
            number
        ]>;
        /** A separately inventoried artifact for a short heading in a large section. */
        headingFiles?: Record<number, string>;
        /** Present when the Markdown heading order differs from the rendered anchors. */
        headingIndexes?: MarkdownHeadingIndexes;
    } | {
        markdown: string;
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Frontmatter fields Docs SDK does not define, as the author wrote them. */
        meta?: Record<string, unknown>;
        origin?: {
            kind: "generated" | "overlay" | "authored";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "template" | "replacement" | "markdown";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        sections: {
            id: string;
            title?: string;
            /** UTF-16 offset of this section in the complete published Markdown. */
            documentOffset?: number;
            markdown: string;
            provenance: Provenance[];
            /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
            outline?: OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            /** Exact Markdown ranges for independent semantic outline anchors. */
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            /** A separately inventoried artifact for a short heading in a large section. */
            headingFiles?: Record<number, string>;
            /** Present when the Markdown heading order differs from the rendered anchors. */
            headingIndexes?: MarkdownHeadingIndexes;
        }[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    } | {
        heading: {
            id: string;
            text: string;
            depth: number;
        };
        markdown: string;
        id: string;
        title?: string;
        /** UTF-16 offset of this section in the complete published Markdown. */
        documentOffset?: number;
        provenance: Provenance[];
        /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
        outline?: OutlineContribution[];
        headings?: {
            id: string;
            text: string;
            depth: number;
        }[];
        /** Half-open UTF-16 offsets into this section’s published Markdown, in rendered-heading order. */
        headingRanges?: readonly (readonly [
            number,
            number
        ])[];
        /** Exact Markdown ranges for independent semantic outline anchors. */
        outlineRanges?: Record<string, readonly [
            number,
            number
        ]>;
        /** A separately inventoried artifact for a short heading in a large section. */
        headingFiles?: Record<number, string>;
        /** Present when the Markdown heading order differs from the rendered anchors. */
        headingIndexes?: MarkdownHeadingIndexes;
    } | null>;
};
```

### createReferenceReader

### createSemanticLoader

Read Runtime over a sharded build. It loads only the shards that hold the requested entities and, for trace, the
shards of the entities it reaches. Each shard holds a subject's entities and every relation touching them.

### createSemanticReader

Read Runtime over a complete in-memory semantic index. It needs no build toolchain, file system or DOM.

### decodeArtifactInventory

Decode the v1 inventory used by both complete-directory verification and on-demand reads.

### decodeDocumentModule

### decodeSemanticShard

Expand a serialized shard into entities and relations, restoring the IDs and provenance it stores compactly.

### defineContext

Declare reading choices separately from edition identities and routes.

### defineContextKey

### defineDerivedContext

### defineDimensions

### defineOutline

```typescript
export declare function defineOutline(view: OutlineDefinition & {
    id: string;
}): OutlineDefinition & {
    id: string;
};
export declare function defineOutline(view?: OutlineProjection): OutlineProjection;
```

### definePersistenceAdapter

### diffArtifacts

Stable paths, including assets only one publication contains.

### dimensionDeclarationsFor

Lift legacy project preferences into the same scoped registry used by new declarations.

### dimensionPersistenceBinding

Address a Context key explicitly bound to this Dimension's semantic selection.

### doc

```typescript
export declare function doc(path: string, options?: {
    section?: string;
}): {
    section?: string;
    scope: string;
    id: string;
};
```

### documentEntityId

### documentKey

### entity

### include

### isDocsError

Project modules loaded in a separate module namespace can use another copy of this class.

### isEntityId

### isPublicationPath

Raw publication filenames are relative to one host-owned directory. URL hosts encode the individual segments.

### isSoftwarePackageName

### localizedText

The text for a locale: its exact locale, then its language (`fr-CA` reads `fr`), then `fallback` (the project's
default locale), then the first one given. Plain text reads the same in every locale.

### localizedTitles

Section and folder titles resolved for one locale.

### navigationPath

The first placement of a document is its default. A host retaining a placement may select its other path.

### openDocs

```typescript
export declare function openDocs({ revision, host, packages, }: {
    revision: string;
    host: PublicationHost;
    packages?: readonly OpenDocumentModule[];
}): Promise<{
    revision: string;
    read: (ref: string | ReturnType<typeof doc>, options?: {
        section?: string;
        fallback?: Context;
    }) => Promise<({
        status: "ambiguous";
        candidates: Context[];
    } & {
        resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        }>, "requested" | "status" | "effective" | "resolved" | "reasons">;
    }) | {
        status: "unavailable";
        available: Context[];
    } | {
        status: "missing";
        available?: undefined;
    } | {
        resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        }>, "requested" | "status" | "effective" | "resolved" | "reasons"> | undefined;
        status: "exact" | "fallback";
        value: {
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("./model.js").Provenance[];
            outline?: import("./outline.js").OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            headingFiles?: Record<number, string>;
            headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
        } | {
            markdown: string;
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        } | {
            heading: {
                id: string;
                text: string;
                depth: number;
            };
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("./model.js").Provenance[];
            outline?: import("./outline.js").OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            headingFiles?: Record<number, string>;
            headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
        };
        identity: import("./model.js").Identity & {
            dimensions: Record<string, string>;
        };
        revision: string;
        available?: undefined;
    }>;
    readPackage: (ref: PackageRef) => Promise<{
        status: "ambiguous";
        candidates: Context[];
    } | {
        route: string;
        losses: (import("./model.js").ProjectionLoss & {
            section: string;
        })[];
        contentSha256: string;
        identity: import("./model.js").Identity & {
            dimensions: Record<string, string>;
        };
        value: {
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("./model.js").Provenance[];
            outline?: import("./outline.js").OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            headingFiles?: Record<number, string>;
            headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
        } | {
            markdown: string;
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        } | {
            heading: {
                id: string;
                text: string;
                depth: number;
            };
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("./model.js").Provenance[];
            outline?: import("./outline.js").OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            headingFiles?: Record<number, string>;
            headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
        };
        resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        }>, "requested" | "status" | "effective" | "resolved" | "reasons"> | undefined;
        entity: string;
        adaptation?: {
            provider: string;
            source: {
                path: string;
                sha256: string;
                kind: "markdown" | "declaration";
            };
        } | undefined;
        status: "exact";
        kind: "markdown";
        software: {
            name: string;
            version: string;
        };
        inventoryRevision: string;
        export: string;
    } | {
        status: "missing";
        ref: {
            package: string;
            export: string;
        };
        available?: undefined;
    } | {
        status: "unavailable";
        available: Context[];
        ref: {
            package: string;
            export: string;
        };
    }>;
    compose: {
        (refs: readonly LocalRef[]): Promise<Awaited<ReturnType<(ref: string | ReturnType<typeof doc>, options?: {
            section?: string;
            fallback?: Context;
        }) => Promise<({
            status: "ambiguous";
            candidates: Context[];
        } & {
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            }>, "requested" | "status" | "effective" | "resolved" | "reasons">;
        }) | {
            status: "unavailable";
            available: Context[];
        } | {
            status: "missing";
            available?: undefined;
        } | {
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            }>, "requested" | "status" | "effective" | "resolved" | "reasons"> | undefined;
            status: "exact" | "fallback";
            value: {
                markdown: string;
                id: string;
                title?: string;
                documentOffset?: number;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            } | {
                markdown: string;
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            } | {
                heading: {
                    id: string;
                    text: string;
                    depth: number;
                };
                markdown: string;
                id: string;
                title?: string;
                documentOffset?: number;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            };
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            revision: string;
            available?: undefined;
        }>>>[]>;
        (refs: readonly (LocalRef | PackageRef)[] | ContentView): Promise<(Awaited<ReturnType<(ref: string | ReturnType<typeof doc>, options?: {
            section?: string;
            fallback?: Context;
        }) => Promise<({
            status: "ambiguous";
            candidates: Context[];
        } & {
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            }>, "requested" | "status" | "effective" | "resolved" | "reasons">;
        }) | {
            status: "unavailable";
            available: Context[];
        } | {
            status: "missing";
            available?: undefined;
        } | {
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            }>, "requested" | "status" | "effective" | "resolved" | "reasons"> | undefined;
            status: "exact" | "fallback";
            value: {
                markdown: string;
                id: string;
                title?: string;
                documentOffset?: number;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            } | {
                markdown: string;
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            } | {
                heading: {
                    id: string;
                    text: string;
                    depth: number;
                };
                markdown: string;
                id: string;
                title?: string;
                documentOffset?: number;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            };
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            revision: string;
            available?: undefined;
        }>>> | Awaited<ReturnType<(ref: PackageRef) => Promise<{
            status: "ambiguous";
            candidates: Context[];
        } | {
            route: string;
            losses: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
            contentSha256: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            value: {
                markdown: string;
                id: string;
                title?: string;
                documentOffset?: number;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            } | {
                markdown: string;
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            } | {
                heading: {
                    id: string;
                    text: string;
                    depth: number;
                };
                markdown: string;
                id: string;
                title?: string;
                documentOffset?: number;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            };
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            }>, "requested" | "status" | "effective" | "resolved" | "reasons"> | undefined;
            entity: string;
            adaptation?: {
                provider: string;
                source: {
                    path: string;
                    sha256: string;
                    kind: "markdown" | "declaration";
                };
            } | undefined;
            status: "exact";
            kind: "markdown";
            software: {
                name: string;
                version: string;
            };
            inventoryRevision: string;
            export: string;
        } | {
            status: "missing";
            ref: {
                package: string;
                export: string;
            };
            available?: undefined;
        } | {
            status: "unavailable";
            available: Context[];
            ref: {
                package: string;
                export: string;
            };
        }>>>)[]>;
    };
    manifest: import("./document-reader.js").Manifest;
    readText: (path: string) => Promise<string>;
    reader: {
        lookup: (identity: import("./model.js").Identity) => {
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        } | null;
        resolveCompatible: (identity: import("./model.js").Identity) => import("./semantic.js").Resolution<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        }>;
        resolveEdition(identity: import("./model.js").Identity): import("./semantic.js").Resolution<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        }> & {
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            }>, "requested" | "status" | "effective" | "resolved" | "reasons">;
        };
        context(identity: import("./model.js").Identity, request?: import("./dimension-runtime.js").DimensionRequest): import("./dimension-runtime.js").DimensionInspection<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        }>;
        navigation(identity: import("./model.js").Identity, view?: string, placement?: string): {
            current: import("./navigation-view.js").NavigationPlacement | undefined;
            breadcrumbs: import("./navigation-view.js").NavigationPlacement[];
            previous: import("./navigation-view.js").NavigationPlacement | undefined;
            next: import("./navigation-view.js").NavigationPlacement | undefined;
            view: import("./navigation-view.js").PublishedNavigation;
        } | null | undefined;
        outline(identity: import("./model.js").Identity, view?: import("./outline.js").OutlineProjection | string): import("./outline.js").OutlineEntry[] | null;
        route(pathname: string): {
            status: "redirect";
            to: string;
            document?: undefined;
        } | {
            status: "not-found";
            to?: undefined;
            document?: undefined;
        } | {
            status: "document";
            document: {
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, unknown>;
                origin?: {
                    kind: "generated" | "overlay" | "authored";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "template" | "replacement" | "markdown";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("./model.js").Provenance[];
                    outline?: import("./outline.js").OutlineContribution[];
                    headings?: {
                        id: string;
                        text: string;
                        depth: number;
                    }[];
                    headingRanges?: readonly (readonly [
                        number,
                        number
                    ])[];
                    outlineRanges?: Record<string, readonly [
                        number,
                        number
                    ]>;
                    headingFiles?: Record<number, string>;
                    headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
                }[];
                losses?: (import("./model.js").ProjectionLoss & {
                    section: string;
                })[];
            };
            to?: undefined;
        };
        resolve(identity: import("./model.js").Identity): import("./semantic.js").Resolution<import("./document-reader.js").Manifest["documents"][number]>;
        read(identity: import("./model.js").Identity, sectionId?: string, headingId?: string): Promise<{
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("./model.js").Provenance[];
            outline?: import("./outline.js").OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            headingFiles?: Record<number, string>;
            headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
        } | {
            markdown: string;
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, unknown>;
            origin?: {
                kind: "generated" | "overlay" | "authored";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "template" | "replacement" | "markdown";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("./model.js").Provenance[];
                outline?: import("./outline.js").OutlineContribution[];
                headings?: {
                    id: string;
                    text: string;
                    depth: number;
                }[];
                headingRanges?: readonly (readonly [
                    number,
                    number
                ])[];
                outlineRanges?: Record<string, readonly [
                    number,
                    number
                ]>;
                headingFiles?: Record<number, string>;
                headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
            }[];
            losses?: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
        } | {
            heading: {
                id: string;
                text: string;
                depth: number;
            };
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("./model.js").Provenance[];
            outline?: import("./outline.js").OutlineContribution[];
            headings?: {
                id: string;
                text: string;
                depth: number;
            }[];
            headingRanges?: readonly (readonly [
                number,
                number
            ])[];
            outlineRanges?: Record<string, readonly [
                number,
                number
            ]>;
            headingFiles?: Record<number, string>;
            headingIndexes?: import("./model.js").MarkdownHeadingIndexes;
        } | null>;
    };
    resolve(id: string, dimensions?: Context): Promise<{
        status: "not-found";
    } | {
        status: "unsupported-context";
        available: Context[];
    } | {
        status: "ambiguous";
        candidates: Context[];
    } | {
        status: "exact";
        value: import("./semantic.js").EntityVariant<unknown>;
    } | {
        status: "not-found";
    }>;
    withContext(dimensions: Context): any;
    /** Resolve only the members declared by a published facts collection, in its recorded order. */
    collection<Value>(name: string, project: (data: unknown, id: string) => Value, options?: {
        type?: EntityType;
    }): Promise<CollectionRecord<Value>[]>;
    entities<Value>(type: EntityType, project: (data: unknown, id: string) => Value, subjectPrefix?: string): Promise<CollectionRecord<Value>[]>;
    search(query: string): Promise<import("./search.js").SearchResult[]>;
}>;
```

### openDocumentModule

Open data supplied by the host. Browser, embedded, sidecar and HTTP readers use the same export and edition rules.

### openPinnedReader

Open a publication by its externally retained SHA-256, verifying only the files a caller reads.

### outlineTree

Group a selected outline by visible parent without needing the document or inspecting the DOM.

```typescript
/** Group a selected outline by visible parent without needing the document or inspecting the DOM. */
export declare function outlineTree(entries: readonly OutlineEntry[]): OutlineBranch[];
```

### outlineViews

```typescript
export declare const outlineViews: {
    readonly compact: {
        readonly mode: "compact";
        readonly exclude: readonly [
            "api-parameter",
            "api-response"
        ];
    };
    readonly full: {
        readonly mode: "full";
    };
};
```

### packageDoc

A public export of a host-selected documentation module.

```typescript
/** A public export of a host-selected documentation module. */
export declare function packageDoc(name: string, exported: string): {
    package: string;
    export: string;
};
```

### providerOutputKinds

### readPublicationArtifacts

Yield the manifest, the remaining verified files, then the exact inventory bytes as a receipt for the complete copy.

### readingContext

### reference

### relationId

Escape delimiters within endpoint IDs while retaining the common human-readable form.

### relationTypes

### resolveContext

### resolveDocumentContext

Select the most specific compatible published selector. Incomparable matches stay ambiguous.

### scopeLabel

### sectionEntityId

### selectNavigationView

### semanticOutline

Validate and select entries from the canonical outline. A hidden parent promotes its children.

```typescript
/** Validate and select entries from the canonical outline. A hidden parent promotes its children. */
export declare function semanticOutline(document: OutlineDocument, view?: OutlineProjection): OutlineEntry[];
```

### shardKey

The subject an entity belongs to: its ID without the type prefix and `#` fragment. A document, its sections, a
component and its props share a subject, so one shard answers most questions about one page or component.

### sharedPageContext

Canonical route dimensions own the edition. The public pm preference selects installation examples on other pages.

### validPersistenceId

Project IDs may also use an installed package's scoped npm name.

### validPersistencePolicy

### validateContext

### validateDocumentExports

Validate the public contract for every published edition.

### validateOutlineSetting

### variantId
