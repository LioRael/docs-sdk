# Extensions

## Exports

Import from `@docs-sdk-dev/core/extensions`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Extension

```typescript
export interface Extension {
    id: string;
    version: string;
    /** A stable local name when the same extension is enabled more than once. */
    instance?: string;
    /** Supported versions of @docs-sdk-dev/core. Use an npm peer dependency as well. */
    sdk?: string;
    skill?: ExtensionSkill | false;
    extends?: readonly Extension[];
    requires?: Readonly<Record<string, string>>;
    optionalRequires?: Readonly<Record<string, string>>;
    views?: readonly ProjectViewDefinition[];
    outlines?: readonly (import("@docs-sdk-dev/reader").OutlineDefinition & {
        id: string;
    })[];
    contexts?: readonly PublishedContext[];
    /** Runtime adapters for hosts using this registry directly. */
    persistenceAdapters?: readonly PersistenceAdapter[];
    persistenceMigrations?: Readonly<Record<string, PersistenceMigration>>;
    /** Root-relative or package entry modules loaded by the standalone Site host. */
    persistenceModules?: readonly string[];
    /** Language packs for the default Web theme, keyed by a BCP 47 locale. */
    siteThemes?: readonly SiteThemeLayer[];
    themeLabels?: readonly {
        locale: string;
        labels: Readonly<Record<string, string>>;
    }[];
    metadata?: readonly import("./metadata-authoring.js").MetadataDefinition[];
    ogTemplates?: readonly import("./og.js").OgTemplateDefinition[];
    ogRenderers?: readonly import("./og.js").OgRendererDefinition[];
    connections?: readonly Connection[];
    examples?: readonly import("./source-reference.js").DefinedExample[];
    pages?: readonly import("./template.js").PageInput[];
    redirects?: readonly import("./outputs.js").Redirect[];
    dimensions?: ExtensionDimensions;
    operations?: readonly Operation<any, any, any>[];
    /** Event subscriptions installed explicitly by the applicable host. */
    events?: DocumentationEventHandlers;
    contentTypes?: readonly ContentType[];
    entityTypes?: readonly EntityDefinition[];
    relations?: readonly RelationDefinition[];
    components?: readonly ComponentDefinition<any>[];
    navigation?: {
        views?: Readonly<Record<string, readonly import("./navigation-builder.js").NavigationDefinition[]>>;
        transform?: import("./navigation-builder.js").NavigationTransform;
    };
    sources?: readonly SourceInstance<any>[];
    collections?: readonly (DocumentCollection | SourceCollectionDefinition<any>)[];
    templates?: readonly TemplateDefinition<any>[];
    contracts?: readonly Contract[];
}
```

### ExtensionActivation

Configure how this activation contributes resources to the project.

### ExtensionSkill

Optional, version-matched authoring guidance from an installed package.

### RelationDefinition

### SiteThemeLayer

### configureExtension

### content

### createContent

### createRegistry

Resolve trusted producer definitions without installing anything or importing a UI/runtime adapter.

```typescript
/** Resolve trusted producer definitions without installing anything or importing a UI/runtime adapter. */
export declare function createRegistry<const E extends readonly Extension[]>({ extensions, origins, sdkVersion, }: {
    extensions: E;
    origins?: ReadonlyMap<Extension, string>;
    sdkVersion?: string;
}): {
    descriptor: {
        id: string;
        version: string;
        instance?: string | undefined;
        sdk?: string | undefined;
        optionalRequires?: Readonly<Record<string, string>> | undefined;
        dependencies: string[];
        requires?: Readonly<Record<string, string>> | undefined;
        hooks?: string[] | undefined;
        navigationViews?: string[] | undefined;
        events?: string[] | undefined;
        components: string[];
        contentTypes: {
            schema: boolean | import("@docs-sdk-dev/reader/content-schema").JsonValue[] | {
                [key: string]: import("@docs-sdk-dev/reader/content-schema").JsonValue;
            };
            outputSchema?: boolean | import("@docs-sdk-dev/reader/content-schema").JsonValue[] | undefined | {
                [key: string]: import("@docs-sdk-dev/reader/content-schema").JsonValue;
            };
            id: string;
            name: string;
            version: number;
            kind: "block" | "container" | "inline";
            mdx?: string | undefined;
        }[];
        entityTypes: {
            schema: boolean | import("@docs-sdk-dev/reader/content-schema").JsonValue[] | {
                [key: string]: import("@docs-sdk-dev/reader/content-schema").JsonValue;
            };
            outputSchema?: boolean | import("@docs-sdk-dev/reader/content-schema").JsonValue[] | undefined | {
                [key: string]: import("@docs-sdk-dev/reader/content-schema").JsonValue;
            };
            name: string;
            version: number;
        }[];
        relations: {
            name: `${string}/${string}`;
            from: string;
            to: string;
            context: "compatible" | "explicit";
            impact: "dependants" | "none";
            cardinality: "many" | "one" | undefined;
            ordered: boolean | undefined;
        }[];
        dimensions: Readonly<Record<string, Dimension & {
            kind: "preference";
            values: readonly DimensionValue[];
        }>> | undefined;
        operations: {
            id: string;
            version: number;
            summary: string;
            effect: import("./operations.js").OperationEffect;
            changes: readonly import("./operations.js").OperationState[];
            reads?: readonly ("upstream" | import("./operations.js").OperationState)[];
            projectCode?: "none" | "required";
            idempotent: boolean;
            input: import("./schema.js").JsonSchema;
            output: import("./schema.js").JsonSchema;
        }[];
        collections: string[];
        templates: string[];
        contracts: string[];
        outlines?: string[] | undefined;
        views?: string[] | undefined;
        connections?: string[] | undefined;
        contexts?: string[] | undefined;
        metadata?: number | undefined;
        persistenceAdapters?: string[] | undefined;
        persistenceMigrations?: string[] | undefined;
        ogTemplates?: string[] | undefined;
        ogRenderers?: string[] | undefined;
    }[];
    persistence: {
        adapters: Extract<Registered<E[number], "persistenceAdapters">, PersistenceAdapter>[];
        migrations: Record<string, PersistenceMigration>;
    };
    content: import("./content-registry.js").ContentBuilders<Extract<Declarations<Dependencies<E[number]>, "contentTypes">, ContentType>[]>;
    projections: {
        blocks: Map<string, import("@docs-sdk-dev/reader/composition").BlockProjection>;
        annotations: Map<string, import("@docs-sdk-dev/reader/composition").AnnotationProjection>;
    };
    components: ComponentDefinition<any, import("./components.js").ComponentProps<any>>[];
    ordered: Extension[];
    origins: Map<Extension, string>;
    entities: Map<string, EntityDefinition<string, DataSchema<any, any>>>;
    relations: Map<string, RelationDefinition>;
    relation: <Name extends Extract<Declarations<Dependencies<E[number]>, "relations">, RelationDefinition>["name"]>(name: Name, from: {
        entity: `${Extract<Extract<Declarations<Dependencies<E[number]>, "relations">, RelationDefinition>, {
            name: Name;
        }>["from"]}:${string}`;
    }, to: {
        entity: `${Extract<Extract<Declarations<Dependencies<E[number]>, "relations">, RelationDefinition>, {
            name: Name;
        }>["to"]}:${string}`;
    }, options: Pick<import("@docs-sdk-dev/reader").RelationContribution, "order" | "provenance" | "sourceContext" | "targetContext">) => typeof options & {
        type: Name;
        source: typeof from.entity;
        target: typeof to.entity;
    };
    dimensions: RegisteredDimensions<Dimensions<Dependencies<E[number]>>>;
    context(request?: ContextChoices<RegisteredDimensions<Dimensions<Dependencies<E[number]>>>>): ContextChoices<RegisteredDimensions<Dimensions<Dependencies<E[number]>>>>;
    operations: Extract<Registered<E[number], "operations">, Operation<any, any, any>>[];
    entity: EntityBuilders<Extract<Declarations<Dependencies<E[number]>, "entityTypes">, EntityDefinition<string, DataSchema<any, any>>>>;
    read<const Id extends `${Extract<Declarations<Dependencies<E[number]>, "entityTypes">, EntityDefinition<string, DataSchema<any, any>>>["name"]}:${string}`>(reader: {
        resolve: Resolve;
    }, ref: {
        entity: Id;
    }, context?: Context): Promise<Resolution<EntityVariant<DataOfRef<Extract<Declarations<Dependencies<E[number]>, "entityTypes">, EntityDefinition<string, DataSchema<any, any>>>, Id>>>>;
};
```

### defineContentType

```typescript
export declare function defineContentType<const N extends string, S extends DataSchema, K extends "block" | "container">(type: BlockType<N, S> & {
    kind: K;
}): BlockType<N, S> & {
    kind: K;
};
export declare function defineContentType<const N extends string, S extends DataSchema>(type: InlineType<N, S>): InlineType<N, S>;
```

### defineEntityType

```typescript
export declare function defineEntityType<const N extends string, S extends DataSchema>(definition: EntityDefinition<N, S>): EntityDefinition<N, S>;
```

### defineExtension

```typescript
export declare function defineExtension<const E extends Extension>(extension: E): E;
```

### defineRelationType

```typescript
export declare function defineRelationType<const R extends RelationDefinition>(relation: R): R;
```

### extensionIdentity

### selectExtension

Select optional capabilities explicitly while retaining identity and dependency declarations.
