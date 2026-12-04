# React dimensions

## Exports

Import from `@docs-sdk-dev/react/dimension-picker`. Inspect the installed entry’s TypeScript declarations for full signatures.

### BoundDimensionPicker

### ContextDimensionPicker

### Dimension

```typescript
export declare const Dimension: {
    Picker: typeof DimensionPicker;
    Select: typeof DimensionSelect;
    DocumentPicker: typeof DocumentDimensionPicker;
    ContextPicker: typeof ContextDimensionPicker;
    BoundPicker: typeof BoundDimensionPicker;
    Switcher: typeof DimensionSwitcher;
    Parts: typeof DimensionSelectParts;
};
```

### DimensionPicker

```typescript
export declare function DimensionPicker({ dimension, label, text, navigate, }: {
    dimension: EditionSwitcher;
    label: string;
    text?: EditionText;
    navigate(route: string): void;
}): ReactNode;
```

### DimensionSelect

### DimensionSelectChoice

### DimensionSelectParts

### DimensionSwitcher

### DocumentDimensionPicker

### createDimensionBehavior

### createDimensionSelectModel

### editionSelectChoices

### navigateToEdition

### useDimensionBehavior

```typescript
export declare function useDimensionBehavior(manifest: Manifest): {
    runtime: {
        registry: {
            policyFor: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/reader").ContextPolicy;
            dependencies: Map<import("@docs-sdk-dev/reader").RegisteredDimension, readonly import("@docs-sdk-dev/reader").RegisteredDimension[]>;
            all: import("@docs-sdk-dev/reader").RegisteredDimension[];
            graph: import("@docs-sdk-dev/reader").RegisteredDimension[];
            localeKey: string;
            definitions: (identity: import("@docs-sdk-dev/core").Identity) => import("@docs-sdk-dev/reader").RegisteredDimension[];
            resolve: (identity: import("@docs-sdk-dev/core").Identity, requested: import("@docs-sdk-dev/core").Context, persisted?: import("@docs-sdk-dev/core").Context, fixed?: import("@docs-sdk-dev/core").Context, omitted?: ReadonlySet<string>) => {
                effective: import("@docs-sdk-dev/core").Context;
                available: Record<string, readonly string[]>;
                reasons: import("@docs-sdk-dev/reader").DimensionReason[];
            };
            editions: (identity: import("@docs-sdk-dev/core").Identity) => readonly {
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("@docs-sdk-dev/core").Context;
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
                contextDefaults?: import("@docs-sdk-dev/core").Context;
                contextVariants?: {
                    context: import("@docs-sdk-dev/core").Context;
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
            }[];
        };
        inspect: (identity: import("@docs-sdk-dev/core").Identity, input?: import("@docs-sdk-dev/reader").DimensionRequest) => {
            status: import("@docs-sdk-dev/reader").DimensionStatus;
            requested: import("@docs-sdk-dev/core").Context;
            effective: import("@docs-sdk-dev/core").Context;
            resolved: import("@docs-sdk-dev/core").Context;
            definitions: readonly import("@docs-sdk-dev/reader").RegisteredDimension[];
            active: readonly import("@docs-sdk-dev/reader").RegisteredDimension[];
            available: Readonly<Record<string, readonly string[]>>;
            availability: {
                route: string;
                dimensions: import("@docs-sdk-dev/core").Context;
                requires?: import("@docs-sdk-dev/core").Context;
            }[];
            document?: undefined | {
                key: string;
                identity: import("@docs-sdk-dev/core").Identity & {
                    dimensions: Record<string, string>;
                };
                route: string;
                title: string;
                availability?: import("@docs-sdk-dev/core").Context;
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
                contextDefaults?: import("@docs-sdk-dev/core").Context;
                contextVariants?: {
                    context: import("@docs-sdk-dev/core").Context;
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
            reasons: import("@docs-sdk-dev/reader").DimensionReason[];
            candidates?: readonly import("@docs-sdk-dev/core").Context[];
            persisted: import("@docs-sdk-dev/core").Context;
        };
        includesEdition: (page: {
            key: string;
            identity: import("@docs-sdk-dev/core").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: import("@docs-sdk-dev/core").Context;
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
            contextDefaults?: import("@docs-sdk-dev/core").Context;
            contextVariants?: {
                context: import("@docs-sdk-dev/core").Context;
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
        }, requested: import("@docs-sdk-dev/core").Context) => boolean;
        revision: () => number;
        dispose(): void;
        subscribe(listener: () => void): () => void;
        validateSelection: (identity: import("@docs-sdk-dev/core").Identity, name: string, value: string | undefined, input?: import("@docs-sdk-dev/reader").DimensionRequest) => import("@docs-sdk-dev/reader").RegisteredDimension;
        select(identity: import("@docs-sdk-dev/core").Identity, name: string, value: string | undefined, input?: import("@docs-sdk-dev/reader").DimensionRequest): void;
        choices(identity: import("@docs-sdk-dev/core").Identity, name: string, input?: import("@docs-sdk-dev/reader").DimensionRequest): {
            value: string;
            current: boolean;
            requested: boolean;
            available: boolean;
            route: string | undefined;
            reasons: import("@docs-sdk-dev/reader").DimensionReason[];
        }[];
    };
    inspect: (identity: import("@docs-sdk-dev/core").Identity, input?: import("@docs-sdk-dev/reader").DimensionRequest) => {
        status: import("@docs-sdk-dev/reader").DimensionStatus;
        requested: import("@docs-sdk-dev/core").Context;
        effective: import("@docs-sdk-dev/core").Context;
        resolved: import("@docs-sdk-dev/core").Context;
        definitions: readonly import("@docs-sdk-dev/reader").RegisteredDimension[];
        active: readonly import("@docs-sdk-dev/reader").RegisteredDimension[];
        available: Readonly<Record<string, readonly string[]>>;
        availability: {
            route: string;
            dimensions: import("@docs-sdk-dev/core").Context;
            requires?: import("@docs-sdk-dev/core").Context;
        }[];
        document?: undefined | {
            key: string;
            identity: import("@docs-sdk-dev/core").Identity & {
                dimensions: Record<string, string>;
            };
            route: string;
            title: string;
            availability?: import("@docs-sdk-dev/core").Context;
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
            contextDefaults?: import("@docs-sdk-dev/core").Context;
            contextVariants?: {
                context: import("@docs-sdk-dev/core").Context;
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
        reasons: import("@docs-sdk-dev/reader").DimensionReason[];
        candidates?: readonly import("@docs-sdk-dev/core").Context[];
        persisted: import("@docs-sdk-dev/core").Context;
    };
    choices: (identity: import("@docs-sdk-dev/core").Identity, name: string, input?: import("@docs-sdk-dev/reader").DimensionRequest) => {
        value: string;
        current: boolean;
        requested: boolean;
        available: boolean;
        route: string | undefined;
        reasons: import("@docs-sdk-dev/reader").DimensionReason[];
    }[];
    dispose: () => void;
    subscribe: (listener: () => void) => () => void;
    revision: () => number;
    state: (page: {
        key: string;
        identity: import("@docs-sdk-dev/core").Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: import("@docs-sdk-dev/core").Context;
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
        contextDefaults?: import("@docs-sdk-dev/core").Context;
        contextVariants?: {
            context: import("@docs-sdk-dev/core").Context;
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
    }, context?: import("@docs-sdk-dev/core").Context) => import("@docs-sdk-dev/core").EditionsState<{
        key: string;
        identity: import("@docs-sdk-dev/core").Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: import("@docs-sdk-dev/core").Context;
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
        contextDefaults?: import("@docs-sdk-dev/core").Context;
        contextVariants?: {
            context: import("@docs-sdk-dev/core").Context;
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
    parts(page: {
        key: string;
        identity: import("@docs-sdk-dev/core").Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: import("@docs-sdk-dev/core").Context;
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
        contextDefaults?: import("@docs-sdk-dev/core").Context;
        contextVariants?: {
            context: import("@docs-sdk-dev/core").Context;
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
    }, text?: EditionText): {
        root: Record<string, string>;
        dimensions: {
            label: string;
            attrs: Record<string, string>;
            choices: import("@docs-sdk-dev/core").EditionPart[];
        }[];
        list: undefined | {
            summary: string;
            attrs: Record<string, string>;
            items: import("@docs-sdk-dev/core").EditionPart[];
        };
    };
    pickerChoices(page: {
        key: string;
        identity: import("@docs-sdk-dev/core").Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: import("@docs-sdk-dev/core").Context;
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
        contextDefaults?: import("@docs-sdk-dev/core").Context;
        contextVariants?: {
            context: import("@docs-sdk-dev/core").Context;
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
    }, dimension: string, text?: EditionText): readonly DimensionSelectChoice[];
    select(page: {
        key: string;
        identity: import("@docs-sdk-dev/core").Identity & {
            dimensions: Record<string, string>;
        };
        route: string;
        title: string;
        availability?: import("@docs-sdk-dev/core").Context;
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
        contextDefaults?: import("@docs-sdk-dev/core").Context;
        contextVariants?: {
            context: import("@docs-sdk-dev/core").Context;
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
    }, dimension: string, value: string, navigate: (route: string) => void): import("@docs-sdk-dev/core").EditionChoice;
};
```
