# Portable Reader

## Exports

Import from `@docs-sdk-dev/reader`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ArtifactInventory

The SHA-256 of the exact published bytes of every file except the inventory itself.

### CodeSearchPolicy

### Condition

### ConditionMatch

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

### DimensionRole

### DimensionSelection

Author-side selection with completion for the names and literal values in defineDimensions.

### DimensionStatus

### DimensionValue

### DimensionValueId

### DocsError

### DocumentExport

A stable public name maps to an identity across editions, optionally restricted to one section.

### DocumentModule

### DocumentTarget

### EntityInput

An entity variant contributed by a provider or preset. Identical contributions merge; differing data conflicts.

### EntityRevisionDomain

### EntityRevisionPin

### EntityType

Entity types with first-party meaning. Providers may contribute other lowercase types.

### EntityVariant

### Evidence

### ExternalReference

A reference to one independently verified publication, with an explicit target edition request.

### Identity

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

### PageReference

### PersistenceAdapter

### PersistenceAdapterContext

### PersistenceAdapterId

### PersistenceDiagnostic

### PersistenceMigration

### PersistenceOptions

### PersistencePolicy

### PersistenceRuntime

### PersistenceRuntimeOptions

### PersistenceSlot

### PersistenceSnapshot

Serialized, validated preference records for the initial server and client render.

### PreferenceChoices

### ProjectedOutline

### ProjectionLoss

Something a projection target cannot express. `warning` means readers of that target lose content; `info` means a
deliberate reduction, such as an interactive example shown as text in Markdown.

### Provenance

### PublicationHost

### PublicationProjection

### PublicationProjectionCatalog

### PublishedDimensionPolicy

### PublishedMarkdownRead

Published entry or section metadata with its resolved Markdown and optional heading excerpt.

### PublishedNavigation

### PublishedPersistencePolicy

### ReadDocumentExport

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

### RevisionPin

### SemanticDiagnostic

### SemanticEntity

### SemanticIndex

### SemanticPointer

Manifest pointer to a sharded semantic index. Shards are keyed by subject; see `shardKey`.

### SemanticShard

One subject's entities and every relation that starts or ends at them. Provenance records are stored once per shard
and referenced by position; variant and relation IDs are derived on load.

### SourceDeclaration

### SourceDiagnostic

### SourceReceipt

Producer-side evidence, excluding raw record values and credential values.

### SourceRole

### TraceOptions

### TraceStep

### all

### any

### availableContextValues

Choices consistent with selections on the other axes. Never enumerate a product of dimensions.

### canonicalJson

Stable, ordering-independent JSON used for revisions.

### classifyLink

Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection.

### compareDocumentExports

Report removals and narrowing that can break an existing name. Internal identity moves are compatible.

### conditionReferences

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

### createDocumentSelector

Resolve editions and context projections without reading document bodies.

### createPersistenceRuntime

### createPublicationProjectionCatalog

Delivery contracts for the standard static publisher.

### createReader

```typescript
export declare function createReader(manifest: Manifest, readText: (path: string) => Promise<string>): {
    lookup: (identity: Identity) => null | {
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: Context;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Validated user-defined metadata for structured consumers. */
        meta?: Record<string, JsonValue>;
        /** Author-selected custom metadata fields for the article header. */
        showMetadata?: readonly string[];
        /** Layout instructions consumed by Web hosts independently of custom metadata. */
        presentation?: {
            layout?: false | string;
            actions?: readonly {
                text: string;
                href: string;
            }[];
            rendererProfile?: string;
        };
        origin?: {
            kind: "authored" | "generated" | "overlay";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "markdown" | "replacement" | "template";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        contextDefaults?: Context;
        contextVariants?: {
            context: Context;
            markdown: string;
            sections: ManifestSection[];
        }[];
        sections: ManifestSection[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    };
    /** Select a portable projection for an explicit reading Context, or open an exact edition. */
    projection: (identity: Identity, requested?: Context) => null | {
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: Context;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Validated user-defined metadata for structured consumers. */
        meta?: Record<string, JsonValue>;
        /** Author-selected custom metadata fields for the article header. */
        showMetadata?: readonly string[];
        /** Layout instructions consumed by Web hosts independently of custom metadata. */
        presentation?: {
            layout?: false | string;
            actions?: readonly {
                text: string;
                href: string;
            }[];
            rendererProfile?: string;
        };
        origin?: {
            kind: "authored" | "generated" | "overlay";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "markdown" | "replacement" | "template";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        contextDefaults?: Context;
        contextVariants?: {
            context: Context;
            markdown: string;
            sections: ManifestSection[];
        }[];
        sections: ManifestSection[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    };
    resolveCompatible: (identity: Identity) => Resolution<{
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: Context;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Validated user-defined metadata for structured consumers. */
        meta?: Record<string, JsonValue>;
        /** Author-selected custom metadata fields for the article header. */
        showMetadata?: readonly string[];
        /** Layout instructions consumed by Web hosts independently of custom metadata. */
        presentation?: {
            layout?: false | string;
            actions?: readonly {
                text: string;
                href: string;
            }[];
            rendererProfile?: string;
        };
        origin?: {
            kind: "authored" | "generated" | "overlay";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "markdown" | "replacement" | "template";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        contextDefaults?: Context;
        contextVariants?: {
            context: Context;
            markdown: string;
            sections: ManifestSection[];
        }[];
        sections: ManifestSection[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    }>;
    resolveEdition: (identity: Identity) => Resolution<{
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: Context;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Validated user-defined metadata for structured consumers. */
        meta?: Record<string, JsonValue>;
        /** Author-selected custom metadata fields for the article header. */
        showMetadata?: readonly string[];
        /** Layout instructions consumed by Web hosts independently of custom metadata. */
        presentation?: {
            layout?: false | string;
            actions?: readonly {
                text: string;
                href: string;
            }[];
            rendererProfile?: string;
        };
        origin?: {
            kind: "authored" | "generated" | "overlay";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "markdown" | "replacement" | "template";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        contextDefaults?: Context;
        contextVariants?: {
            context: Context;
            markdown: string;
            sections: ManifestSection[];
        }[];
        sections: ManifestSection[];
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
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: OutlineView | null;
            description?: string;
            /** Validated user-defined metadata for structured consumers. */
            meta?: Record<string, JsonValue>;
            /** Author-selected custom metadata fields for the article header. */
            showMetadata?: readonly string[];
            /** Layout instructions consumed by Web hosts independently of custom metadata. */
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
                markdown: string;
                sections: ManifestSection[];
            }[];
            sections: ManifestSection[];
            /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
            losses?: (ProjectionLoss & {
                section: string;
            })[];
        }>, "effective" | "reasons" | "requested" | "resolved" | "status">;
    };
    resolve: (identity: Identity) => Resolution<Manifest["documents"][number]>;
    context(identity: Identity, request?: DimensionRequest): DimensionInspection<{
        key: string;
        identity: Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: Context;
        navigationHidden?: boolean;
        outlineView?: OutlineView | null;
        description?: string;
        /** Validated user-defined metadata for structured consumers. */
        meta?: Record<string, JsonValue>;
        /** Author-selected custom metadata fields for the article header. */
        showMetadata?: readonly string[];
        /** Layout instructions consumed by Web hosts independently of custom metadata. */
        presentation?: {
            layout?: false | string;
            actions?: readonly {
                text: string;
                href: string;
            }[];
            rendererProfile?: string;
        };
        origin?: {
            kind: "authored" | "generated" | "overlay";
            collection: string;
            source: string;
            upstreamRevision: string;
            authored?: string;
        };
        mode: "markdown" | "replacement" | "template";
        template?: {
            id: string;
            revision: string;
        };
        provenance: Provenance[];
        markdown: string;
        contextDefaults?: Context;
        contextVariants?: {
            context: Context;
            markdown: string;
            sections: ManifestSection[];
        }[];
        sections: ManifestSection[];
        /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
        losses?: (ProjectionLoss & {
            section: string;
        })[];
    }>;
    navigation(identity: Identity, view?: string, placement?: string, requested?: Context): null | undefined | {
        current: NavigationPlacement | undefined;
        breadcrumbs: NavigationPlacement[];
        previous: NavigationPlacement | undefined;
        next: NavigationPlacement | undefined;
        view: PublishedNavigation;
    };
    outline(identity: Identity, view?: OutlineProjection | string, requested?: Context): import("./outline.js").OutlineEntry[] | null;
    /** Resolve an HTTP pathname using the publication's canonical routes and declared aliases. */
    route(pathname: string): {
        status: "redirect";
        to: string;
        document?: undefined;
    } | {
        to?: undefined;
        status: "document";
        document: {
            key: string;
            identity: Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: OutlineView | null;
            description?: string;
            /** Validated user-defined metadata for structured consumers. */
            meta?: Record<string, JsonValue>;
            /** Author-selected custom metadata fields for the article header. */
            showMetadata?: readonly string[];
            /** Layout instructions consumed by Web hosts independently of custom metadata. */
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
                markdown: string;
                sections: ManifestSection[];
            }[];
            sections: ManifestSection[];
            /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
            losses?: (ProjectionLoss & {
                section: string;
            })[];
        };
    } | {
        to?: undefined;
        status: "not-found";
        document?: undefined;
    };
    /**
     * Read a document edition, section or rendered anchor. A heading reads its subsection and an independent
     * semantic anchor reads its projected block.
     */
    read(identity: Identity, sectionId?: string, headingId?: string, requested?: Context): Promise<PublishedMarkdownRead | null>;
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

### dimensionPersistenceBinding

Address a Context key explicitly bound to this Dimension's semantic selection.

### dimensionValueIds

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

### documentComponentPath

Filesystem-safe artifact key scoped to both the resolved edition and the export name.

### documentEntityId

### documentKey

### entity

### entityRevision

### entityRevisionDomains

### factContext

Use the applicable Dimension Context for a semantic entity request.

### filterNavigationView

Prune inapplicable destinations and groups that lose all their children.

### include

### isDocsError

Project modules loaded in a separate module namespace can use another copy of this class.

### isEntityId

### isExactVariantId

### isPublicationPath

Raw publication filenames are relative to one host-owned directory. URL hosts encode the individual segments.

### isSoftwarePackageName

### localeDimension

Find the edition dimension that carries locale semantics, including older publications.

### localizedText

The text for a locale: its exact locale, then its language (`fr-CA` reads `fr`), then `fallback` (the project's
default locale), then the first one given. Plain text reads the same in every locale.

### localizedTitles

Section and folder titles resolved for one locale.

### match

### matchesCondition

### matchesEntityPin

### navigationPath

The first placement of a document is its default. A host retaining a placement may select its other path.

### not

### openDocs

```typescript
export declare function openDocs({ revision, host, packages, publicSearch, }: {
    revision: string;
    host: PublicationHost;
    packages?: readonly OpenDocumentModule[];
    /** Opt in only for pinned public artifacts. The adapter receives search queries. */
    publicSearch?: SearchDefinition;
}): Promise<ContextBound<{
    revision: string;
    read: (ref: ReturnType<typeof doc> | string, options?: {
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
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, import("./content-schema.js").JsonValue>;
            showMetadata?: readonly string[];
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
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
            }[];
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
        }>, "effective" | "reasons" | "requested" | "resolved" | "status">;
    }) | {
        available?: undefined;
        status: "exact" | "fallback";
        value: import("./document-reader.js").PublishedMarkdownRead;
        identity: import("./model.js").Identity & {
            dimensions: Record<string, string>;
        };
        revision: string;
        resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, import("./content-schema.js").JsonValue>;
            showMetadata?: readonly string[];
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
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
            }[];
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
        }>, "effective" | "reasons" | "requested" | "resolved" | "status"> | undefined;
    } | {
        available?: undefined;
        status: "missing";
    } | {
        status: "unavailable";
        available: Context[];
    }>;
    readPackage: (ref: PackageRef) => Promise<{
        available?: undefined;
        status: "missing";
        ref: {
            package: string;
            export: string;
        };
    } | {
        status: "ambiguous";
        candidates: Context[];
    } | {
        status: "exact";
        kind: "markdown";
        software: {
            name: string;
            version: string;
        };
        inventoryRevision: string;
        export: string;
        adaptation?: undefined | {
            provider: string;
            source: {
                path: string;
                sha256: string;
                kind: "declaration" | "markdown";
            };
        };
        entity: string;
        resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, import("./content-schema.js").JsonValue>;
            showMetadata?: readonly string[];
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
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
            }[];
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
        }>, "effective" | "reasons" | "requested" | "resolved" | "status"> | undefined;
        route: string;
        losses: (import("./model.js").ProjectionLoss & {
            section: string;
        })[];
        contentSha256: string;
        identity: import("./model.js").Identity & {
            dimensions: Record<string, string>;
        };
        value: import("./document-reader.js").PublishedMarkdownRead;
    } | {
        status: "unavailable";
        available: Context[];
        ref: {
            package: string;
            export: string;
        };
    }>;
    compose: {
        (refs: readonly LocalRef[]): Promise<Awaited<ReturnType<(ref: ReturnType<typeof doc> | string, options?: {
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
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, import("./content-schema.js").JsonValue>;
                showMetadata?: readonly string[];
                presentation?: {
                    layout?: false | string;
                    actions?: readonly {
                        text: string;
                        href: string;
                    }[];
                    rendererProfile?: string;
                };
                origin?: {
                    kind: "authored" | "generated" | "overlay";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "markdown" | "replacement" | "template";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                contextDefaults?: Context;
                contextVariants?: {
                    context: Context;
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
                }[];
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
            }>, "effective" | "reasons" | "requested" | "resolved" | "status">;
        }) | {
            available?: undefined;
            status: "exact" | "fallback";
            value: import("./document-reader.js").PublishedMarkdownRead;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            revision: string;
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, import("./content-schema.js").JsonValue>;
                showMetadata?: readonly string[];
                presentation?: {
                    layout?: false | string;
                    actions?: readonly {
                        text: string;
                        href: string;
                    }[];
                    rendererProfile?: string;
                };
                origin?: {
                    kind: "authored" | "generated" | "overlay";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "markdown" | "replacement" | "template";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                contextDefaults?: Context;
                contextVariants?: {
                    context: Context;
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
                }[];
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
            }>, "effective" | "reasons" | "requested" | "resolved" | "status"> | undefined;
        } | {
            available?: undefined;
            status: "missing";
        } | {
            status: "unavailable";
            available: Context[];
        }>>>[]>;
        (refs: ContentView | readonly (LocalRef | PackageRef)[]): Promise<(Awaited<ReturnType<(ref: PackageRef) => Promise<{
            available?: undefined;
            status: "missing";
            ref: {
                package: string;
                export: string;
            };
        } | {
            status: "ambiguous";
            candidates: Context[];
        } | {
            status: "exact";
            kind: "markdown";
            software: {
                name: string;
                version: string;
            };
            inventoryRevision: string;
            export: string;
            adaptation?: undefined | {
                provider: string;
                source: {
                    path: string;
                    sha256: string;
                    kind: "declaration" | "markdown";
                };
            };
            entity: string;
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, import("./content-schema.js").JsonValue>;
                showMetadata?: readonly string[];
                presentation?: {
                    layout?: false | string;
                    actions?: readonly {
                        text: string;
                        href: string;
                    }[];
                    rendererProfile?: string;
                };
                origin?: {
                    kind: "authored" | "generated" | "overlay";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "markdown" | "replacement" | "template";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                contextDefaults?: Context;
                contextVariants?: {
                    context: Context;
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
                }[];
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
            }>, "effective" | "reasons" | "requested" | "resolved" | "status"> | undefined;
            route: string;
            losses: (import("./model.js").ProjectionLoss & {
                section: string;
            })[];
            contentSha256: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            value: import("./document-reader.js").PublishedMarkdownRead;
        } | {
            status: "unavailable";
            available: Context[];
            ref: {
                package: string;
                export: string;
            };
        }>>> | Awaited<ReturnType<(ref: ReturnType<typeof doc> | string, options?: {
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
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, import("./content-schema.js").JsonValue>;
                showMetadata?: readonly string[];
                presentation?: {
                    layout?: false | string;
                    actions?: readonly {
                        text: string;
                        href: string;
                    }[];
                    rendererProfile?: string;
                };
                origin?: {
                    kind: "authored" | "generated" | "overlay";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "markdown" | "replacement" | "template";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                contextDefaults?: Context;
                contextVariants?: {
                    context: Context;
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
                }[];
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
            }>, "effective" | "reasons" | "requested" | "resolved" | "status">;
        }) | {
            available?: undefined;
            status: "exact" | "fallback";
            value: import("./document-reader.js").PublishedMarkdownRead;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            revision: string;
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, import("./content-schema.js").JsonValue>;
                showMetadata?: readonly string[];
                presentation?: {
                    layout?: false | string;
                    actions?: readonly {
                        text: string;
                        href: string;
                    }[];
                    rendererProfile?: string;
                };
                origin?: {
                    kind: "authored" | "generated" | "overlay";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "markdown" | "replacement" | "template";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                contextDefaults?: Context;
                contextVariants?: {
                    context: Context;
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
                }[];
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
            }>, "effective" | "reasons" | "requested" | "resolved" | "status"> | undefined;
        } | {
            available?: undefined;
            status: "missing";
        } | {
            status: "unavailable";
            available: Context[];
        }>>>)[]>;
    };
    manifest: import("./document-reader.js").Manifest;
    readText: (path: string) => Promise<string>;
    reader: {
        lookup: (identity: import("./model.js").Identity) => null | {
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, import("./content-schema.js").JsonValue>;
            showMetadata?: readonly string[];
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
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
            }[];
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
        projection: (identity: import("./model.js").Identity, requested?: Context) => null | {
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, import("./content-schema.js").JsonValue>;
            showMetadata?: readonly string[];
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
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
            }[];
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
        resolveCompatible: (identity: import("./model.js").Identity) => import("./semantic.js").Resolution<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, import("./content-schema.js").JsonValue>;
            showMetadata?: readonly string[];
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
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
            }[];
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
        resolveEdition: (identity: import("./model.js").Identity) => import("./semantic.js").Resolution<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, import("./content-schema.js").JsonValue>;
            showMetadata?: readonly string[];
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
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
            }[];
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
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, import("./content-schema.js").JsonValue>;
                showMetadata?: readonly string[];
                presentation?: {
                    layout?: false | string;
                    actions?: readonly {
                        text: string;
                        href: string;
                    }[];
                    rendererProfile?: string;
                };
                origin?: {
                    kind: "authored" | "generated" | "overlay";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "markdown" | "replacement" | "template";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                contextDefaults?: Context;
                contextVariants?: {
                    context: Context;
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
                }[];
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
            }>, "effective" | "reasons" | "requested" | "resolved" | "status">;
        };
        resolve: (identity: import("./model.js").Identity) => import("./semantic.js").Resolution<import("./document-reader.js").Manifest["documents"][number]>;
        context(identity: import("./model.js").Identity, request?: import("./dimension-runtime.js").DimensionRequest): import("./dimension-runtime.js").DimensionInspection<{
            key: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: Context;
            navigationHidden?: boolean;
            outlineView?: import("./outline.js").OutlineView | null;
            description?: string;
            meta?: Record<string, import("./content-schema.js").JsonValue>;
            showMetadata?: readonly string[];
            presentation?: {
                layout?: false | string;
                actions?: readonly {
                    text: string;
                    href: string;
                }[];
                rendererProfile?: string;
            };
            origin?: {
                kind: "authored" | "generated" | "overlay";
                collection: string;
                source: string;
                upstreamRevision: string;
                authored?: string;
            };
            mode: "markdown" | "replacement" | "template";
            template?: {
                id: string;
                revision: string;
            };
            provenance: import("./model.js").Provenance[];
            markdown: string;
            contextDefaults?: Context;
            contextVariants?: {
                context: Context;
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
            }[];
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
        navigation(identity: import("./model.js").Identity, view?: string, placement?: string, requested?: Context): null | undefined | {
            current: import("./navigation-view.js").NavigationPlacement | undefined;
            breadcrumbs: import("./navigation-view.js").NavigationPlacement[];
            previous: import("./navigation-view.js").NavigationPlacement | undefined;
            next: import("./navigation-view.js").NavigationPlacement | undefined;
            view: import("./navigation-view.js").PublishedNavigation;
        };
        outline(identity: import("./model.js").Identity, view?: import("./outline.js").OutlineProjection | string, requested?: Context): import("./outline.js").OutlineEntry[] | null;
        route(pathname: string): {
            status: "redirect";
            to: string;
            document?: undefined;
        } | {
            to?: undefined;
            status: "document";
            document: {
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("./outline.js").OutlineView | null;
                description?: string;
                meta?: Record<string, import("./content-schema.js").JsonValue>;
                showMetadata?: readonly string[];
                presentation?: {
                    layout?: false | string;
                    actions?: readonly {
                        text: string;
                        href: string;
                    }[];
                    rendererProfile?: string;
                };
                origin?: {
                    kind: "authored" | "generated" | "overlay";
                    collection: string;
                    source: string;
                    upstreamRevision: string;
                    authored?: string;
                };
                mode: "markdown" | "replacement" | "template";
                template?: {
                    id: string;
                    revision: string;
                };
                provenance: import("./model.js").Provenance[];
                markdown: string;
                contextDefaults?: Context;
                contextVariants?: {
                    context: Context;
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
                }[];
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
        } | {
            to?: undefined;
            status: "not-found";
            document?: undefined;
        };
        read(identity: import("./model.js").Identity, sectionId?: string, headingId?: string, requested?: Context): Promise<import("./document-reader.js").PublishedMarkdownRead | null>;
    };
    resolve(id: string, dimensions?: Context): Promise<{
        status: "ambiguous";
        candidates: Context[];
    } | {
        status: "exact";
        value: import("./semantic.js").EntityVariant<unknown>;
    } | {
        status: "not-found";
    } | {
        status: "not-found";
    } | {
        status: "unsupported-context";
        available: Context[];
    }>;
    /** Resolve only the members declared by a published facts collection, in its recorded order. */
    collection<Value>(name: string, project: (data: unknown, id: string) => Value, options?: {
        type?: EntityType;
    }): Promise<CollectionRecord<Value>[]>;
    entities<Value>(type: EntityType, project: (data: unknown, id: string) => Value, subjectPrefix?: string): Promise<CollectionRecord<Value>[]>;
    retrieve: (query: string, options?: RetrievalQueryOptions) => Promise<import("./retrieval.js").RetrievalResponse>;
    search(query: string, options?: RetrievalQueryOptions): Promise<import("./search.js").SearchResult[]>;
}>>;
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

### pageReference

Normalize the portable citation used by page frontmatter and inherited folder defaults.

### projectReadingChoices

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

### selectContextProjection

A materialized projection records absent keys by omission across the candidate family.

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

### sourceOutputKinds

### validPersistenceId

Project IDs may also use an installed package's scoped npm name.

### validPersistencePolicy

### validateContext

### validateDocumentExports

Validate the public contract for every published edition.

### validateOutlineSetting

### variantId
