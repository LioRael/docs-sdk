# 可移植 Reader

## 导出 [#exports]

从 `@docs-sdk-dev/reader` 导入。完整签名见已安装入口的 TypeScript 声明。

### ArtifactInventory

各已发布文件确切字节的 SHA-256，清单自身除外。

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

编写侧的选择定义，为 `defineDimensions` 声明的名称和字面量值提供补全。

### DimensionStatus

### DimensionValue

### DimensionValueId

### DocsError

### DocumentExport

稳定公开名称映射到跨版本的标识，也可限定到一个章节。

### DocumentModule

### DocumentTarget

### EntityInput

提供方或预设贡献的实体变体。相同贡献合并，数据不同则产生冲突。

### EntityRevisionDomain

### EntityRevisionPin

### EntityType

具有内置语义的实体类型。提供方还可贡献其他小写类型。

### EntityVariant

### Evidence

### ExternalReference

指向独立核验发布物的引用，含显式指定的目标版本请求。

### Identity

### LocalizedText

所有语言共用的文本，或各语言使用自己的文本，例如 `{ "en": "Guides", "fr": "Guides pratiques" }`。

### Manifest

### MarkdownHeadingIndexes

手写 Markdown 的标题数，以及本序列中已渲染锚点的零基位置。

### ModuleImport

### NavigableDocument

导航所需的文档字段，编译文档和清单条目均符合该结构。

### NavigationGroup

### NavigationItem

### NavigationNode

导航树中的作用域，依次包含自己的页面和嵌套作用域，例如 `reference/pets` 归 `reference`。`active` 标记当前页面路径上的作用域。自身没有页面但有下级作用域时，仍会显示。

### NavigationPlacement

### OpenDocumentModule

### OutlineBranch

### OutlineContribution

用生产方所属领域的术语描述渲染锚点。

### OutlineDefinition

编写定义。省略名称时由发现流程提供。

### OutlineDocument

### OutlineEntry

### OutlineProjection

用于进一步组织内存视图。回调接收规范条目。

```typescript
/** Additional organization for an in-memory view. Callbacks receive canonical entries. */
export interface OutlineProjection extends OutlineDefinition {
    filter?: (entry: Readonly<OutlineEntry>) => boolean;
    group?: (entry: Readonly<OutlineEntry>) => string | undefined;
    compare?: (left: Readonly<OutlineEntry>, right: Readonly<OutlineEntry>) => number;
}
```

### OutlineSetting

`null` 清除继承策略并恢复宿主的默认视图。

### OutlineView

选定视图的可序列化策略。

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

首次服务端和客户端渲染使用的已序列化且经过验证的偏好记录。

### PreferenceChoices

### ProjectedOutline

### ProjectionLoss

某个投影目标无法表达的信息。`warning` 表示该目标会丢失读者需要的内容。`info` 表示有意简化，例如将交互示例以文字投影到 Markdown。

### Provenance

### PublicationHost

### PublicationProjection

### PublicationProjectionCatalog

### PublishedDimensionPolicy

### PublishedMarkdownRead

已发布条目或章节的元数据、解析得到的 Markdown，以及可选的标题摘录。

### PublishedNavigation

### PublishedPersistencePolicy

### ReadDocumentExport

### RegisteredDimension

### Relation

### RelationContribution

来源单独提供的关联边，不依附于任一端点；来源版本为确切版本。

### RelationInput

### RelationQuery

### RelationType

### Resolution

确切匹配要求变体声明的每个维度都等于请求值。请求中多余维度会忽略，因此不依赖语言的实体在任意语言请求下都能解析。部分匹配不会作为回退返回。

### RevisionPin

### SemanticDiagnostic

### SemanticEntity

### SemanticIndex

### SemanticPointer

清单中指向分片式语义索引的指针。分片按主题编号，见 `shardKey`。

### SemanticShard

同一主题的实体及以这些实体为起点或终点的关联。出处每个分片只存一份，由位置引用，加载时派生变体和关联 ID。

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

返回与其他轴的选择相容的选项，无需求取维度的笛卡尔积。

### canonicalJson

用于修订版的稳定 JSON，与键顺序无关。

### classifyLink

将解析后的链接分类以便渲染。URL 是否接受及如何清理由投影负责。

### compareDocumentExports

报告可能破坏现有名称的删除及范围收窄。内部标识移动仍兼容。

### conditionReferences

### contextKey

### contextualSearch

按 Reader 为各逻辑文档选中的版本筛选已排序章节。

### createContextStore

### createDimensionInspector

只读上下文检查也可供没有可变选择状态的固定宿主使用。

### createDimensionRegistry

### createDimensionRuntime

### createDirectoryNavigation

一次索引目录顺序和版本变体，再为每页选择最接近的路由。

### createDocumentSelector

Resolve editions and context projections without reading document bodies.

### createPersistenceRuntime

### createPublicationProjectionCatalog

标准静态发布器的交付契约。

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

基于分片构建产物的读取运行时。仅加载请求实体所在的分片，追踪时也读取沿途实体分片。各分片包含某个主题的实体及相关联的全部关系。

### createSemanticReader

在完整的内存语义索引上运行读取层，无需构建工具链、文件系统或 DOM。

### decodeArtifactInventory

解码供整目录验证和按需读取共用的 v1 产物清单。

### decodeDocumentModule

### decodeSemanticShard

将序列化分片展开成实体和关联，恢复其中压缩保存的 ID 与出处。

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

稳定路径，包括只有一个发布物包含的资源。

### dimensionPersistenceBinding

寻址显式绑定到本维度语义选择的上下文键。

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

从独立模块命名空间加载的项目模块可以使用此类的另一个副本。

### isEntityId

### isExactVariantId

### isPublicationPath

发布物中的原始文件名都相对于宿主管理的同一个目录。URL 宿主会分别编码各路径段。

### isSoftwarePackageName

### localeDimension

Find the edition dimension that carries locale semantics, including older publications.

### localizedText

按语言解析文本，依次匹配地区标签、语言（如 `fr-CA` 使用 `fr`）、`fallback`（项目默认语言）及第一个给定值。普通字符串在所有语言中相同。

### localizedTitles

为某种语言解析出的章节及目录标题。

### match

### matchesCondition

### matchesEntityPin

### navigationPath

文档的首次编排位置为默认位置。保留了位置的宿主也可选择其他路径。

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

打开宿主提供的数据。浏览器、内嵌、sidecar 和 HTTP Reader 使用相同的导出与版本规则。

### openPinnedReader

按独立保留的 SHA-256 打开发布物，只验证调用方实际读取的文件。

### outlineTree

按可见父项分组所选目录，无需文档本身或检查 DOM。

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

宿主选中的文档模块的公开导出。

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

依次产生发布清单、其余已验证文件和确切的产物清单字节，最后一项作为完整复制的回执。

### readingContext

### reference

### relationId

转义端点 ID 中的分隔符，保留常见的易读形式。

### relationTypes

### resolveContext

### resolveDocumentContext

选择兼容且最具体的发布选择器。无法比较的匹配仍为歧义。

### scopeLabel

### sectionEntityId

### selectContextProjection

A materialized projection records absent keys by omission across the candidate family.

### selectNavigationView

### semanticOutline

验证并选择规范目录中的条目。父项隐藏时将子项提升。

```typescript
/** Validate and select entries from the canonical outline. A hidden parent promotes its children. */
export declare function semanticOutline(document: OutlineDocument, view?: OutlineProjection): OutlineEntry[];
```

### shardKey

实体所属主题是去掉类型前缀和 `#` 片段后的 ID。文档与其章节、组件与其属性分别共用主题，这样大部分问题只需读取一个分片。

### sharedPageContext

规范路由维度决定文档版本。公开的 `pm` 偏好决定其他页面上的安装示例。

### sourceOutputKinds

### validPersistenceId

项目 ID 也可以使用已安装软件包带作用域的 npm 名称。

### validPersistencePolicy

### validateContext

### validateDocumentExports

对每个已发布版本验证公开契约。

### validateOutlineSetting

### variantId
