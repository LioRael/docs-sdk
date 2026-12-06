# Next.js App Router

## Exports

Import from `@docs-sdk-dev/next/server`. Inspect the installed entry’s TypeScript declarations for full signatures.

### DocsDevRefresh

Refresh open pages in place after `devNext` rebuilds the publication. Render it once in the root layout. It renders
nothing in production or outside `devNext`, and production builds leave its client code out.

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
    basePath?: string;
    /** Resolve an application-owned, verified preference namespace for one request. */
    persistenceForRequest?(request: Request): Awaitable<DocsRequestPreferences | undefined>;
}): {
    forRequest: (request: Request) => Promise<{
        manifest: Manifest;
        /** A runtime over the same filtered Reader and resource indexes as the page. */
        runtime: import("@docs-sdk-dev/web/runtime").DocsRuntime<undefined>;
        signal: AbortSignal;
        dispose: () => void;
        reader: {
            lookup: (identity: import("@docs-sdk-dev/core").Identity) => null | {
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            projection: (identity: import("@docs-sdk-dev/core").Identity, requested?: Context) => null | {
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            resolveCompatible: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/core").Resolution<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            resolveEdition: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/core").Resolution<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                    availability?: Context;
                    navigationHidden?: boolean;
                    outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                    description?: string;
                    meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                    provenance: import("@docs-sdk-dev/core").Provenance[];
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
                            provenance: import("@docs-sdk-dev/core").Provenance[];
                            outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                    }[];
                    sections: {
                        id: string;
                        title?: string;
                        documentOffset?: number;
                        markdown: string;
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }>, "effective" | "reasons" | "requested" | "resolved" | "status">;
            };
            resolve: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/core").Resolution<Manifest["documents"][number]>;
            context(identity: import("@docs-sdk-dev/core").Identity, request?: import("@docs-sdk-dev/reader").DimensionRequest): import("@docs-sdk-dev/reader").DimensionInspection<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            navigation(identity: import("@docs-sdk-dev/core").Identity, view?: string, placement?: string, requested?: Context): null | undefined | {
                current: import("@docs-sdk-dev/reader").NavigationPlacement | undefined;
                breadcrumbs: import("@docs-sdk-dev/reader").NavigationPlacement[];
                previous: import("@docs-sdk-dev/reader").NavigationPlacement | undefined;
                next: import("@docs-sdk-dev/reader").NavigationPlacement | undefined;
                view: import("@docs-sdk-dev/reader").PublishedNavigation;
            };
            outline(identity: import("@docs-sdk-dev/core").Identity, view?: import("@docs-sdk-dev/reader").OutlineProjection | string, requested?: Context): import("@docs-sdk-dev/reader").OutlineEntry[] | null;
            route(pathname: string): {
                status: "redirect";
                to: string;
                document?: undefined;
            } | {
                to?: undefined;
                status: "document";
                document: {
                    key: string;
                    identity: import("@docs-sdk-dev/core").Identity & {
                        dimensions: Record<string, string>;
                    };
                    route: string;
                    title: string;
                    availability?: Context;
                    navigationHidden?: boolean;
                    outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                    description?: string;
                    meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                    provenance: import("@docs-sdk-dev/core").Provenance[];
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
                            provenance: import("@docs-sdk-dev/core").Provenance[];
                            outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                    }[];
                    sections: {
                        id: string;
                        title?: string;
                        documentOffset?: number;
                        markdown: string;
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            } | {
                to?: undefined;
                status: "not-found";
                document?: undefined;
            };
            read(identity: import("@docs-sdk-dev/core").Identity, sectionId?: string, headingId?: string, requested?: Context): Promise<import("@docs-sdk-dev/reader").PublishedMarkdownRead | null>;
        };
        getPage(slug: readonly string[]): Promise<PresentedPage | null>;
        getMetadata(slug: readonly string[]): Promise<Metadata>;
        getRedirect(slug: readonly string[]): string | undefined;
        getAgentContext(slug: readonly string[], section?: string): Promise<(import("@docs-sdk-dev/reader").PublishedMarkdownRead & {
            buildRevision: string;
        }) | null>;
        getMarkdown(slug: readonly string[], context?: Context): Promise<string | undefined>;
        resolveFact(id: string, context?: Context | undefined): Promise<import("@docs-sdk-dev/core").Resolution<import("@docs-sdk-dev/core").EntityVariant<unknown>>>;
        search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]): Promise<import("@docs-sdk-dev/reader/search").SearchResult[]>;
        getResourceAsset(path: readonly string[]): Promise<Response>;
        getAsset(path: string): Promise<Response>;
        mcp(): Promise<Response>;
        response: typeof privateResponse;
    }>;
    /** Use the incoming Next headers with a URL from the application's trusted origin. */
    forPage(url: URL): Promise<{
        manifest: Manifest;
        /** A runtime over the same filtered Reader and resource indexes as the page. */
        runtime: import("@docs-sdk-dev/web/runtime").DocsRuntime<undefined>;
        signal: AbortSignal;
        dispose: () => void;
        reader: {
            lookup: (identity: import("@docs-sdk-dev/core").Identity) => null | {
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            projection: (identity: import("@docs-sdk-dev/core").Identity, requested?: Context) => null | {
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            resolveCompatible: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/core").Resolution<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            resolveEdition: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/core").Resolution<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                    availability?: Context;
                    navigationHidden?: boolean;
                    outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                    description?: string;
                    meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                    provenance: import("@docs-sdk-dev/core").Provenance[];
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
                            provenance: import("@docs-sdk-dev/core").Provenance[];
                            outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                    }[];
                    sections: {
                        id: string;
                        title?: string;
                        documentOffset?: number;
                        markdown: string;
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }>, "effective" | "reasons" | "requested" | "resolved" | "status">;
            };
            resolve: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/core").Resolution<Manifest["documents"][number]>;
            context(identity: import("@docs-sdk-dev/core").Identity, request?: import("@docs-sdk-dev/reader").DimensionRequest): import("@docs-sdk-dev/reader").DimensionInspection<{
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: Context;
                navigationHidden?: boolean;
                outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                description?: string;
                meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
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
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                }[];
                sections: {
                    id: string;
                    title?: string;
                    documentOffset?: number;
                    markdown: string;
                    provenance: import("@docs-sdk-dev/core").Provenance[];
                    outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            navigation(identity: import("@docs-sdk-dev/core").Identity, view?: string, placement?: string, requested?: Context): null | undefined | {
                current: import("@docs-sdk-dev/reader").NavigationPlacement | undefined;
                breadcrumbs: import("@docs-sdk-dev/reader").NavigationPlacement[];
                previous: import("@docs-sdk-dev/reader").NavigationPlacement | undefined;
                next: import("@docs-sdk-dev/reader").NavigationPlacement | undefined;
                view: import("@docs-sdk-dev/reader").PublishedNavigation;
            };
            outline(identity: import("@docs-sdk-dev/core").Identity, view?: import("@docs-sdk-dev/reader").OutlineProjection | string, requested?: Context): import("@docs-sdk-dev/reader").OutlineEntry[] | null;
            route(pathname: string): {
                status: "redirect";
                to: string;
                document?: undefined;
            } | {
                to?: undefined;
                status: "document";
                document: {
                    key: string;
                    identity: import("@docs-sdk-dev/core").Identity & {
                        dimensions: Record<string, string>;
                    };
                    route: string;
                    title: string;
                    availability?: Context;
                    navigationHidden?: boolean;
                    outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
                    description?: string;
                    meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
                    provenance: import("@docs-sdk-dev/core").Provenance[];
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
                            provenance: import("@docs-sdk-dev/core").Provenance[];
                            outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
                    }[];
                    sections: {
                        id: string;
                        title?: string;
                        documentOffset?: number;
                        markdown: string;
                        provenance: import("@docs-sdk-dev/core").Provenance[];
                        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
            } | {
                to?: undefined;
                status: "not-found";
                document?: undefined;
            };
            read(identity: import("@docs-sdk-dev/core").Identity, sectionId?: string, headingId?: string, requested?: Context): Promise<import("@docs-sdk-dev/reader").PublishedMarkdownRead | null>;
        };
        getPage(slug: readonly string[]): Promise<PresentedPage | null>;
        getMetadata(slug: readonly string[]): Promise<Metadata>;
        getRedirect(slug: readonly string[]): string | undefined;
        getAgentContext(slug: readonly string[], section?: string): Promise<(import("@docs-sdk-dev/reader").PublishedMarkdownRead & {
            buildRevision: string;
        }) | null>;
        getMarkdown(slug: readonly string[], context?: Context): Promise<string | undefined>;
        resolveFact(id: string, context?: Context | undefined): Promise<import("@docs-sdk-dev/core").Resolution<import("@docs-sdk-dev/core").EntityVariant<unknown>>>;
        search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]): Promise<import("@docs-sdk-dev/reader/search").SearchResult[]>;
        getResourceAsset(path: readonly string[]): Promise<Response>;
        getAsset(path: string): Promise<Response>;
        mcp(): Promise<Response>;
        response: typeof privateResponse;
    }>;
    getPage(slug: readonly string[], routeView?: RouteView): Promise<PresentedPage | null>;
    /** Render a cookie-aware public page without placing its HTML in an ISR cache. */
    getPageForRequest(slug: readonly string[], request: Request, routeView?: RouteView): Promise<PresentedPage | null>;
    /** Select public metadata with the same request preferences as getPageForRequest. */
    getMetadataForRequest(slug: readonly string[], request: Request): Promise<Metadata>;
    /** Read a bounded, navigation-only plan from the public publication. Request views cannot produce this plan. */
    getIslandPreloadPlan(slug: readonly string[]): Promise<IslandResource | null>;
    /** The build revision of the public publication this render reads. */
    getBuildRevision(): Promise<string>;
    getMetadata(slug: readonly string[]): Promise<Metadata>;
    generateStaticParams({ excludeNative }?: {
        excludeNative?: boolean;
    }): Promise<{
        slug: string[];
    }[]>;
    getResourceAsset(path: readonly string[], request?: Request): Promise<Response>;
    getDiscoveryAsset(path: string, request?: Request): Promise<Response>;
    getRedirect(slug: readonly string[]): Promise<string | undefined>;
    getAgentContext(slug: readonly string[], section?: string, context?: Context): Promise<({
        id: string;
        title?: string;
        documentOffset?: number;
        markdown: string;
        provenance: import("@docs-sdk-dev/core").Provenance[];
        outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
    } & {
        buildRevision: string;
    }) | ({
        key: string;
        identity: import("@docs-sdk-dev/core").Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: Context;
        navigationHidden?: boolean;
        outlineView?: import("@docs-sdk-dev/reader").OutlineView | null;
        description?: string;
        meta?: Record<string, import("@docs-sdk-dev/reader/content-schema").JsonValue>;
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
        provenance: import("@docs-sdk-dev/core").Provenance[];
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
                provenance: import("@docs-sdk-dev/core").Provenance[];
                outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
        }[];
        sections: {
            id: string;
            title?: string;
            documentOffset?: number;
            markdown: string;
            provenance: import("@docs-sdk-dev/core").Provenance[];
            outline?: import("@docs-sdk-dev/reader").OutlineContribution[];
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
    } & {
        buildRevision: string;
    }) | null>;
    resolveFact(id: string, context?: Context | undefined): Promise<import("@docs-sdk-dev/core").Resolution<import("@docs-sdk-dev/core").EntityVariant<unknown>>>;
    search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]): Promise<import("@docs-sdk-dev/reader/search").SearchResult[]>;
    getMarkdown(slug: readonly string[], context?: Context): Promise<string | undefined>;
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
