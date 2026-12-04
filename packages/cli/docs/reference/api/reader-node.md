# Installed documentation

## Exports

Import from `@docs-sdk-dev/reader/node`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DiscoveryOptions

### DocumentExport

A stable public name maps to an identity across editions, optionally restricted to one section.

### DocumentModule

### InstallationRead

### ModuleImport

### OpenDocumentModule

### ReadDocumentExport

### compareDocumentExports

Report removals and narrowing that can break an existing name. Internal identity moves are compatible.

### createDocumentationResolver

A single operation sees each installed package declaration and opened publication exactly once.

```typescript
/** A single operation sees each installed package declaration and opened publication exactly once. */
export declare function createDocumentationResolver(fromDirectory: string, options?: DiscoveryOptions): {
    find: (name: string) => Promise<Location | undefined>;
    open(name: string): Promise<{
        documented?: undefined;
        status: "opened";
        software: {
            name: string;
            version: string;
        };
        inventoryRevision: string;
        exports: Record<string, import("./module.js").DocumentExport>;
        imports: Record<string, import("./module.js").ModuleImport> | undefined;
        adaptation?: undefined | {
            provider: string;
            sources: Record<string, {
                path: string;
                sha256: string;
                kind: "declaration" | "markdown";
            }>;
        };
        evidenceFor(name: string, dimensions?: Record<string, string>): Promise<{
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "published-content";
            entity: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            mode: "markdown" | "replacement" | "template";
            inventoryRevision: string;
            contentSha256: string;
            provenance: import("./model.js").Provenance[];
        } | {
            status: "ambiguous";
            candidates: import("./semantic.js").Context[];
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "exact";
            entity: string;
            variant: string;
            revision: string;
            sources: {
                git?: {
                    source: string;
                    commit: string;
                    path: string;
                    ownership: "upstream";
                };
                source: string;
                revision?: string;
                symbol?: string;
                layer?: "collection" | "entry" | "template";
                position?: "after" | "before" | "body";
                range?: {
                    start: number;
                    end: number;
                };
                extractor?: {
                    name: string;
                    version: string;
                };
                evidence?: import("./semantic.js").Evidence;
                origin: "authored" | "declared" | "extracted" | "inferred" | "unclassified";
            }[];
            checks: import("./evidence.js").FactCheckReceipt[];
            findings?: import("./evidence.js").FactFinding[] | undefined;
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "not-found";
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "unsupported-context";
            available: import("./semantic.js").Context[];
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
        }>;
        exportContexts(name: string): Promise<import("./semantic.js").Context[]>;
        consumersOf(name: string, dimensions?: Record<string, string>): Promise<{
            entity: string;
            relation: import("./semantic.js").RelationType;
            provenance: import("./model.js").Provenance[];
            expectedPin: import("./references.js").EntityRevisionPin | undefined;
        }[]>;
        readExport(name: string, dimensions?: Record<string, string>): Promise<{
            status: "ambiguous";
            candidates: import("./semantic.js").Context[];
        } | {
            status: "exact";
            kind: "entity";
            software: {
                name: string;
                version: string;
            };
            inventoryRevision: string;
            export: string;
            entity: string;
            value: import("./semantic.js").EntityVariant<unknown>;
            adaptation?: undefined | {
                provider: string;
                source: {
                    path: string;
                    sha256: string;
                    kind: "declaration" | "markdown";
                };
            };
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
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "not-found";
            export: string;
        } | {
            status: "not-found";
        } | {
            status: "unsupported-context";
            available: import("./semantic.js").Context[];
        }>;
        package?: undefined;
        base?: undefined;
        directory: string;
    } | {
        package?: undefined;
        base?: undefined;
        status: "publication-missing";
        software: {
            name: string;
            version: string;
        };
        inventoryRevision: string;
    } | {
        package?: undefined;
        base?: undefined;
        status: "sidecar-missing";
        software: {
            name: string;
            version: string;
        };
        inventoryRevision?: undefined;
    } | {
        package?: undefined;
        status: "declaration-missing";
        software: {
            name: string;
            version: string;
        };
        base?: undefined;
        inventoryRevision?: undefined;
    } | {
        package?: undefined;
        status: "remote-denied";
        software: {
            name: string;
            version: string;
        };
        base: string;
        inventoryRevision?: undefined;
    } | {
        status: "package-missing";
        package: string;
        base?: undefined;
        software?: undefined;
        inventoryRevision?: undefined;
    } | {
        status: "version-conflict";
        software: {
            name: string;
            version: string;
        };
        documented: {
            name: string;
            version: string;
        };
    }>;
};
```

### decodeDocumentModule

### discoverDocumentation

### findInstalledPackage

Resolve physical node_modules installs (including workspace symlinks) from the actual importing directory.

```typescript
/** Resolve physical node_modules installs (including workspace symlinks) from the actual importing directory. */
export declare function findInstalledPackage(fromDirectory: string, name: string, options?: {
    projectRoot?: string;
}): Promise<Location | undefined>;
```

### isSoftwarePackageName

### openDocumentModule

Open data supplied by the host. Browser, embedded, sidecar and HTTP readers use the same export and edition rules.

### openPackageDocs

Resolve documentation relative to an importing module, including nested installs.

```typescript
/** Resolve documentation relative to an importing module, including nested installs. */
export declare function openPackageDocs(name: string, { from, ...options }: DiscoveryOptions & {
    from: URL | string;
}): Promise<{
    package?: undefined;
    base?: undefined;
    status: "publication-missing";
    software: {
        name: string;
        version: string;
    };
    inventoryRevision: string;
} | {
    package?: undefined;
    base?: undefined;
    status: "sidecar-missing";
    software: {
        name: string;
        version: string;
    };
    inventoryRevision?: undefined;
} | {
    package?: undefined;
    status: "declaration-missing";
    software: {
        name: string;
        version: string;
    };
    base?: undefined;
    inventoryRevision?: undefined;
} | {
    package?: undefined;
    status: "remote-denied";
    software: {
        name: string;
        version: string;
    };
    base: string;
    inventoryRevision?: undefined;
} | {
    status: "opened";
    docs: {
        documented?: undefined;
        status: "opened";
        software: {
            name: string;
            version: string;
        };
        inventoryRevision: string;
        exports: Record<string, import("./module.js").DocumentExport>;
        imports: Record<string, import("./module.js").ModuleImport> | undefined;
        adaptation?: undefined | {
            provider: string;
            sources: Record<string, {
                path: string;
                sha256: string;
                kind: "declaration" | "markdown";
            }>;
        };
        evidenceFor(name: string, dimensions?: Record<string, string>): Promise<{
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "published-content";
            entity: string;
            identity: import("./model.js").Identity & {
                dimensions: Record<string, string>;
            };
            mode: "markdown" | "replacement" | "template";
            inventoryRevision: string;
            contentSha256: string;
            provenance: import("./model.js").Provenance[];
        } | {
            status: "ambiguous";
            candidates: import("./semantic.js").Context[];
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "exact";
            entity: string;
            variant: string;
            revision: string;
            sources: {
                git?: {
                    source: string;
                    commit: string;
                    path: string;
                    ownership: "upstream";
                };
                source: string;
                revision?: string;
                symbol?: string;
                layer?: "collection" | "entry" | "template";
                position?: "after" | "before" | "body";
                range?: {
                    start: number;
                    end: number;
                };
                extractor?: {
                    name: string;
                    version: string;
                };
                evidence?: import("./semantic.js").Evidence;
                origin: "authored" | "declared" | "extracted" | "inferred" | "unclassified";
            }[];
            checks: import("./evidence.js").FactCheckReceipt[];
            findings?: import("./evidence.js").FactFinding[] | undefined;
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "not-found";
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "unsupported-context";
            available: import("./semantic.js").Context[];
            resolution?: Pick<import("./dimension-runtime.js").DimensionInspection<{
                key: string;
                identity: import("./model.js").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
        }>;
        exportContexts(name: string): Promise<import("./semantic.js").Context[]>;
        consumersOf(name: string, dimensions?: Record<string, string>): Promise<{
            entity: string;
            relation: import("./semantic.js").RelationType;
            provenance: import("./model.js").Provenance[];
            expectedPin: import("./references.js").EntityRevisionPin | undefined;
        }[]>;
        readExport(name: string, dimensions?: Record<string, string>): Promise<{
            status: "ambiguous";
            candidates: import("./semantic.js").Context[];
        } | {
            status: "exact";
            kind: "entity";
            software: {
                name: string;
                version: string;
            };
            inventoryRevision: string;
            export: string;
            entity: string;
            value: import("./semantic.js").EntityVariant<unknown>;
            adaptation?: undefined | {
                provider: string;
                source: {
                    path: string;
                    sha256: string;
                    kind: "declaration" | "markdown";
                };
            };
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
                availability?: import("./semantic.js").Context;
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
                contextDefaults?: import("./semantic.js").Context;
                contextVariants?: {
                    context: import("./semantic.js").Context;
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
            status: "not-found";
            export: string;
        } | {
            status: "not-found";
        } | {
            status: "unsupported-context";
            available: import("./semantic.js").Context[];
        }>;
        package?: undefined;
        base?: undefined;
        directory: string;
    };
} | {
    status: "package-missing";
    package: string;
    base?: undefined;
    software?: undefined;
    inventoryRevision?: undefined;
} | {
    status: "version-conflict";
    software: {
        name: string;
        version: string;
    };
    documented: {
        name: string;
        version: string;
    };
}>;
```

### validateDocumentExports

Validate the public contract for every published edition.
