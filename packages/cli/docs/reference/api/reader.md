# Portable Reader

## Exports

Import from `@docs-sdk-dev/reader`.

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

### packageDoc

A public export of a host-selected documentation module.

```typescript
/** A public export of a host-selected documentation module. */
export declare function packageDoc(name: string, exported: string): {
    package: string;
    export: string;
};
```

### semanticOutline

Validate and select entries from the canonical outline. A hidden parent promotes its children.

```typescript
/** Validate and select entries from the canonical outline. A hidden parent promotes its children. */
export declare function semanticOutline(document: OutlineDocument, view?: OutlineProjection): OutlineEntry[];
```

### defineOutline

```typescript
export declare function defineOutline(view: OutlineDefinition & {
    id: string;
}): OutlineDefinition & {
    id: string;
};
export declare function defineOutline(view?: OutlineProjection): OutlineProjection;
```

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

### outlineTree

Group a selected outline by visible parent without needing the document or inspecting the DOM.

```typescript
/** Group a selected outline by visible parent without needing the document or inspecting the DOM. */
export declare function outlineTree(entries: readonly OutlineEntry[]): OutlineBranch[];
```
