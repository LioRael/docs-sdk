# Next.js App Router

## Exports

Import from `@docs-sdk-dev/next/server`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DocsMetadata

Render JSON-LD and social fields that require exact output from an App Router page.

### DocsPublication

### NativeViews

### createDocs

```typescript
export declare function createDocs(settings: {
    publicPublication(): Awaitable<DocsPublication>;
    /** Open a filtered publication for a verified host request and the current public revision. */
    accessPublication?(request: Request, publicRevision: string): Awaitable<DocsPublication>;
    /** Authorize the current request and return a publication containing only the pages the caller can see. */
    authorizePrivate?(): Awaitable<DocsPublication | null>;
    basePath?: string;
    /** Resolve an application-owned, verified preference namespace for one request. */
    persistenceForRequest?(request: Request): Awaitable<Pick<RequestPreferences, "namespace" | "account" | "adapters" | "migrations"> | undefined>;
}): {
    forRequest: (request: Request) => Promise<{
        manifest: Manifest;
        /** A runtime over the same filtered Reader and resource indexes as the page. */
        readonly runtime: DocsRuntime | undefined;
        reader: {
            lookup: (identity: import("@docs-sdk-dev/core").Identity) => {
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            } | null;
            resolveCompatible: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/core").Resolution<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            }>;
            resolveEdition(identity: import("@docs-sdk-dev/core").Identity): import("@docs-sdk-dev/core").Resolution<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            }> & {
                resolution?: Pick<import("@docs-sdk-dev/reader").DimensionInspection<{
                    key: string;
                    identity: import("@docs-sdk-dev/core").Identity & {
                        dimensions: Record<string, string>;
                    };
                    route: string;
                    title: string;
                    navigationHidden?: boolean;
                    outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    markdown: string;
                    sections: {
                        id: string;
                        title?: string;
                        documentOffset?: number;
                        markdown: string;
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                        headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                    }[];
                    losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                        section: string;
                    })[];
                }>, "requested" | "status" | "effective" | "resolved" | "reasons">;
            };
            context(identity: import("@docs-sdk-dev/core").Identity, request?: import("@docs-sdk-dev/reader").DimensionRequest): import("@docs-sdk-dev/reader").DimensionInspection<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            }>;
            navigation(identity: import("@docs-sdk-dev/core").Identity, view?: string, placement?: string): {
                current: import("@docs-sdk-dev/core").NavigationPlacement | undefined;
                breadcrumbs: import("@docs-sdk-dev/core").NavigationPlacement[];
                previous: import("@docs-sdk-dev/core").NavigationPlacement | undefined;
                next: import("@docs-sdk-dev/core").NavigationPlacement | undefined;
                view: import("@docs-sdk-dev/core").PublishedNavigation;
            } | null | undefined;
            outline(identity: import("@docs-sdk-dev/core").Identity, view?: import("@docs-sdk-dev/core").OutlineProjection | string): import("@docs-sdk-dev/core").OutlineEntry[] | null;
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
                    identity: import("@docs-sdk-dev/core").Identity & {
                        dimensions: Record<string, string>;
                    };
                    route: string;
                    title: string;
                    navigationHidden?: boolean;
                    outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    markdown: string;
                    sections: {
                        id: string;
                        title?: string;
                        documentOffset?: number;
                        markdown: string;
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                        headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                    }[];
                    losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                        section: string;
                    })[];
                };
                to?: undefined;
            };
            resolve(identity: import("@docs-sdk-dev/core").Identity): import("@docs-sdk-dev/core").Resolution<Manifest["documents"][number]>;
            read(identity: import("@docs-sdk-dev/core").Identity, sectionId?: string, headingId?: string): Promise<{
                markdown: string;
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            } | {
                markdown: string;
                id: string;
                title?: string;
                documentOffset?: number;
                provenance: import("@docs-sdk-dev/core").Provenance[];
                outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
            } | null>;
        } | undefined;
        getPage(slug: readonly string[]): Promise<PresentedPage | null>;
        getMetadata(slug: readonly string[]): Metadata;
        getRedirect(slug: readonly string[]): string | undefined;
        getAgentContext(slug: readonly string[], section?: string): Promise<{
            buildRevision: string;
            markdown: string;
            key: string;
            identity: import("@docs-sdk-dev/core").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
            provenance: import("@docs-sdk-dev/core").Provenance[];
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("@docs-sdk-dev/core").Provenance[];
                outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
            }[];
            losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                section: string;
            })[];
        } | {
            buildRevision: string;
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("@docs-sdk-dev/core").Provenance[];
            outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
            headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
        } | {
            buildRevision: string;
            heading: {
                id: string;
                text: string;
                depth: number;
            };
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("@docs-sdk-dev/core").Provenance[];
            outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
            headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
        } | null>;
        getMarkdown(slug: readonly string[]): Promise<string | undefined>;
        resolveFact(id: string, context?: import("@docs-sdk-dev/core").Context | undefined): Promise<import("@docs-sdk-dev/core").Resolution<import("@docs-sdk-dev/core").EntityVariant<unknown>>>;
        search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]): Promise<readonly SearchResult[]>;
        getResourceAsset(path: readonly string[]): Promise<Response>;
        getAsset(path: string): Promise<Response>;
        mcp(): Promise<Response>;
        response: typeof privateResponse;
    }>;
    /** Use the incoming Next headers with a URL from the application's trusted origin. */
    forPage(url: URL): Promise<{
        manifest: Manifest;
        /** A runtime over the same filtered Reader and resource indexes as the page. */
        readonly runtime: DocsRuntime | undefined;
        reader: {
            lookup: (identity: import("@docs-sdk-dev/core").Identity) => {
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            } | null;
            resolveCompatible: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/core").Resolution<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            }>;
            resolveEdition(identity: import("@docs-sdk-dev/core").Identity): import("@docs-sdk-dev/core").Resolution<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            }> & {
                resolution?: Pick<import("@docs-sdk-dev/reader").DimensionInspection<{
                    key: string;
                    identity: import("@docs-sdk-dev/core").Identity & {
                        dimensions: Record<string, string>;
                    };
                    route: string;
                    title: string;
                    navigationHidden?: boolean;
                    outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    markdown: string;
                    sections: {
                        id: string;
                        title?: string;
                        documentOffset?: number;
                        markdown: string;
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                        headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                    }[];
                    losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                        section: string;
                    })[];
                }>, "requested" | "status" | "effective" | "resolved" | "reasons">;
            };
            context(identity: import("@docs-sdk-dev/core").Identity, request?: import("@docs-sdk-dev/reader").DimensionRequest): import("@docs-sdk-dev/reader").DimensionInspection<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                markdown: string;
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            }>;
            navigation(identity: import("@docs-sdk-dev/core").Identity, view?: string, placement?: string): {
                current: import("@docs-sdk-dev/core").NavigationPlacement | undefined;
                breadcrumbs: import("@docs-sdk-dev/core").NavigationPlacement[];
                previous: import("@docs-sdk-dev/core").NavigationPlacement | undefined;
                next: import("@docs-sdk-dev/core").NavigationPlacement | undefined;
                view: import("@docs-sdk-dev/core").PublishedNavigation;
            } | null | undefined;
            outline(identity: import("@docs-sdk-dev/core").Identity, view?: import("@docs-sdk-dev/core").OutlineProjection | string): import("@docs-sdk-dev/core").OutlineEntry[] | null;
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
                    identity: import("@docs-sdk-dev/core").Identity & {
                        dimensions: Record<string, string>;
                    };
                    route: string;
                    title: string;
                    navigationHidden?: boolean;
                    outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    markdown: string;
                    sections: {
                        id: string;
                        title?: string;
                        documentOffset?: number;
                        markdown: string;
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                        headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                    }[];
                    losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                        section: string;
                    })[];
                };
                to?: undefined;
            };
            resolve(identity: import("@docs-sdk-dev/core").Identity): import("@docs-sdk-dev/core").Resolution<Manifest["documents"][number]>;
            read(identity: import("@docs-sdk-dev/core").Identity, sectionId?: string, headingId?: string): Promise<{
                markdown: string;
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                    headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
                }[];
                losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                    section: string;
                })[];
            } | {
                markdown: string;
                id: string;
                title?: string;
                documentOffset?: number;
                provenance: import("@docs-sdk-dev/core").Provenance[];
                outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
            } | null>;
        } | undefined;
        getPage(slug: readonly string[]): Promise<PresentedPage | null>;
        getMetadata(slug: readonly string[]): Metadata;
        getRedirect(slug: readonly string[]): string | undefined;
        getAgentContext(slug: readonly string[], section?: string): Promise<{
            buildRevision: string;
            markdown: string;
            key: string;
            identity: import("@docs-sdk-dev/core").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            navigationHidden?: boolean;
            outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
            provenance: import("@docs-sdk-dev/core").Provenance[];
            sections: {
                id: string;
                title?: string;
                documentOffset?: number;
                markdown: string;
                provenance: import("@docs-sdk-dev/core").Provenance[];
                outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
                headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
            }[];
            losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
                section: string;
            })[];
        } | {
            buildRevision: string;
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("@docs-sdk-dev/core").Provenance[];
            outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
            headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
        } | {
            buildRevision: string;
            heading: {
                id: string;
                text: string;
                depth: number;
            };
            markdown: string;
            id: string;
            title?: string;
            documentOffset?: number;
            provenance: import("@docs-sdk-dev/core").Provenance[];
            outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
            headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
        } | null>;
        getMarkdown(slug: readonly string[]): Promise<string | undefined>;
        resolveFact(id: string, context?: import("@docs-sdk-dev/core").Context | undefined): Promise<import("@docs-sdk-dev/core").Resolution<import("@docs-sdk-dev/core").EntityVariant<unknown>>>;
        search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]): Promise<readonly SearchResult[]>;
        getResourceAsset(path: readonly string[]): Promise<Response>;
        getAsset(path: string): Promise<Response>;
        mcp(): Promise<Response>;
        response: typeof privateResponse;
    }>;
    getPage(slug: readonly string[], routeView?: RouteView): Promise<PresentedPage | null>;
    /** Render a cookie-aware public page without placing its HTML in an ISR cache. */
    getPageForRequest(slug: readonly string[], request: Request, routeView?: RouteView): Promise<PresentedPage | null>;
    /** Read a bounded, navigation-only plan from the public publication. Request views cannot produce this plan. */
    getIslandPreloadPlan(slug: readonly string[]): Promise<IslandResource | null>;
    getMetadata(slug: readonly string[]): Promise<Metadata>;
    generateStaticParams({ excludeNative }?: {
        excludeNative?: boolean;
    }): Promise<{
        slug: string[];
    }[]>;
    getPrivatePage(slug: readonly string[]): Promise<PresentedPage | null>;
    getResourceAsset(path: readonly string[], request?: Request): Promise<Response>;
    getDiscoveryAsset(path: string, request?: Request): Promise<Response>;
    getRedirect(slug: readonly string[]): Promise<string | undefined>;
    getAgentContext(slug: readonly string[], section?: string): Promise<{
        buildRevision: string;
        markdown: string;
        key: string;
        identity: import("@docs-sdk-dev/core").Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        navigationHidden?: boolean;
        outlineView?: import("@docs-sdk-dev/core").OutlineView | null;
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
        provenance: import("@docs-sdk-dev/core").Provenance[];
        sections: {
            id: string;
            title?: string;
            documentOffset?: number;
            markdown: string;
            provenance: import("@docs-sdk-dev/core").Provenance[];
            outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
            headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
        }[];
        losses?: (import("@docs-sdk-dev/core").ProjectionLoss & {
            section: string;
        })[];
    } | {
        buildRevision: string;
        markdown: string;
        id: string;
        title?: string;
        documentOffset?: number;
        provenance: import("@docs-sdk-dev/core").Provenance[];
        outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
        headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
    } | {
        buildRevision: string;
        heading: {
            id: string;
            text: string;
            depth: number;
        };
        markdown: string;
        id: string;
        title?: string;
        documentOffset?: number;
        provenance: import("@docs-sdk-dev/core").Provenance[];
        outline?: import("@docs-sdk-dev/core").OutlineContribution[];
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
        headingIndexes?: import("@docs-sdk-dev/core").MarkdownHeadingIndexes;
    } | null>;
    resolveFact(id: string, context?: import("@docs-sdk-dev/core").Context | undefined): Promise<import("@docs-sdk-dev/core").Resolution<import("@docs-sdk-dev/core").EntityVariant<unknown>>>;
    search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]): Promise<readonly SearchResult[]>;
    getMarkdown(slug: readonly string[]): Promise<string | undefined>;
};
```

### openAccessPublication

```typescript
export declare function openAccessPublication(file: string, access: AccessDefinition, nativeViews?: NativeViews): (request: Request, publicRevision: string) => Promise<DocsPublication>;
```

### openPublication

### publicPublication

Reuse only an application-designated public release. Request-authorized loaders can open an independent publication.

```typescript
/** Reuse only an application-designated public release. Request-authorized loaders can open an independent publication. */
export declare function publicPublication(file: string, nativeViews?: NativeViews): () => Promise<DocsPublication>;
```

### toNextMetadata
