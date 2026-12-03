# Sources and authoring

## Exports

Import from `@docs-sdk-dev/core/authoring`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Collection

### CollectionDefinition

### ComposedView

### ComposedViewDefinition

### Connection

Shared configuration or credentials for trusted source adapters.

### DefinedExample

### DocumentExport

A stable public name maps to an identity across editions, optionally restricted to one section.

### Entry

### ExampleDefinition

A versioned example remains ordinary template content with a portable first paint.

### ExampleGroupDefinition

### ExampleProjection

### ExampleProjectionInput

### ExampleVariantDefinition

### ExampleVerification

Requested producer checks. A declaration carries no verifier result.

### FileSource

### IslandPreload

### LegacyPage

### MetadataDefinition

### MetadataInput

### ModuleDefinition

### ModuleMount

### ModuleSource

### PackageModuleSource

### PackageSource

### PageView

Render an existing authored document with a trusted native module.

### ProjectView

### ProjectViewDefinition

### SecretReference

### SourceAdapterContext

### SourceCachePolicy

The adapter promises deterministic records using only its options and tracked SourceContext inputs.

### SourceCollection

```typescript
export interface SourceCollection<Data> {
    access?: AccessRule;
    id: string;
    scope?: string;
    source?: string;
    templateConfig?: string;
    /** Structured changes allowed on the registered configuration. An empty list makes it inspect-only. */
    templateOperations?: readonly "section.move"[];
    template?: Template<Data>;
    from: SourceInstance<Data> | readonly SourceInstance<Data>[];
    where?: (Data extends object ? Partial<Data> : never) | ((data: Data) => boolean);
    sortBy?: keyof Data & string;
}
```

### SourceCollectionDefinition

A convention can supply the ID and resolve a referenced template's origin.

### SourceContext

### SourceInstance

### SourceRecord

### SourceReference

### SourceView

Producer-side placement of captured records or a named source collection.

### SourceViewDefinition

A query can reference a collection whose origin will be supplied by project discovery.

### Template

### TemplateDefinition

### ViewModule

### contentScope

### defineClaim

Check literal, type-sensitive expectations against the public fields of a semantic fact.

### defineCollection

```typescript
export declare function defineCollection<Data, From extends SourceCollection<NoInfer<Data>>["from"] = SourceCollection<Data>["from"]>(collection: Omit<SourceCollection<NoInfer<Data>>, "template" | "from"> & {
    from: From;
    template: Template<Data>;
}): Omit<SourceCollection<Data>, "from"> & {
    from: From;
    template: Template<Data>;
};
export declare function defineCollection<Data>(collection: SourceCollection<Data>): SourceCollection<Data>;
export declare function defineCollection<Data>(collection: Collection<Data>): Collection<Data>;
export declare function defineCollection<Data, From extends SourceCollection<NoInfer<Data>>["from"] = SourceCollection<Data>["from"]>(collection: Omit<SourceCollectionDefinition<NoInfer<Data>>, "template" | "from"> & {
    from: From;
    template: TemplateDefinition<Data>;
}): Omit<SourceCollectionDefinition<Data>, "from"> & {
    from: From;
    template: TemplateDefinition<Data>;
};
export declare function defineCollection<Data>(collection: SourceCollectionDefinition<Data>): SourceCollectionDefinition<Data>;
export declare function defineCollection<Data>(collection: CollectionDefinition<Data>): CollectionDefinition<Data>;
```

### defineConnection

### defineContext

### defineContextKey

### defineDerivedSection

### defineDocument

### defineExample

### defineMetadata

Declare SEO defaults with optional publication context and document selectors.

```typescript
/** Declare SEO defaults with optional publication context and document selectors. */
export declare function defineMetadata(value: MetadataInput, match?: Omit<MetadataDefinition, "kind" | "value">): MetadataDefinition;
```

### defineModule

```typescript
export declare function defineModule<const Definition extends ModuleDefinition>(definition: Definition): Definition;
```

### defineOgRenderer

```typescript
export declare const defineOgRenderer: (renderer: OgRendererDefinition) => OgRendererDefinition;
```

### defineOgTemplate

```typescript
export declare const defineOgTemplate: (template: OgTemplateDefinition) => OgTemplateDefinition;
```

### defineSource

Discover and extract captured records, or configure a schema-validated, data-only loader.

```typescript
/** Discover and extract captured records, or configure a schema-validated, data-only loader. */
export declare function defineSource<Input, Item extends Seed, Options, Data>(adapter: ConfiguredDiscovery<Item, Options, Data> & {
    options: StandardSchemaV1<Input, Options>;
}): (options: Input) => SourceInstance<Data>;
export declare function defineSource<Input, Options, Data>(adapter: Loader<Options, Data> & {
    options: StandardSchemaV1<Input, Options>;
}): (options: Input) => SourceInstance<Data>;
export declare function defineSource<Item extends Seed, Data>(adapter: Discovery<Item, Data>): SourceInstance<Data>;
```

### defineTemplate

Declare sections by name, with static content, a callback, or the full section contract.

```typescript
/** Declare sections by name, with static content, a callback, or the full section contract. */
export declare function defineTemplate<Data>(declaration: TemplateDeclaration<Data> & {
    id: string;
    source: TemplateSource;
    extends?: Template<Data>;
}): Template<Data>;
export declare function defineTemplate<Data>(declaration: TemplateDeclaration<Data>): TemplateDefinition<Data>;
```

### defineView

```typescript
export declare function defineView<const Definition extends {
    id?: string;
    route?: string;
    content: readonly unknown[];
}>(definition: Definition): Definition;
export declare function defineView<Value extends object>(definition: QueryDefinition<Value>): ReturnType<typeof queryView<Value, string, QueryDefinition<Value>>>;
export declare function defineView<From extends object>(definition: QueryDefinition<SourceData<From>, From>): ReturnType<typeof queryView<SourceData<From>, From, QueryDefinition<SourceData<From>, From>>>;
export declare function defineView<From extends object>(definition: InferredQueryDefinition<SourceData<From>, From>): ReturnType<typeof queryView<SourceData<From>, From, InferredQueryDefinition<SourceData<From>, From>>>;
```

### doc

### enrichSource

Join by source-owned identity or an explicit key, within the same edition. Each joined field keeps its own provenance.

### entity

### env

Describe a producer input without reading the host environment during discovery.

### exampleModuleKey

A loader key identifies the executable, independently of the example's document-local display identity.

### extendTemplate

Replace named sections in place and append new sections, with the same ordering rules as template configuration.

```typescript
/** Replace named sections in place and append new sections, with the same ordering rules as template configuration. */
export declare function extendTemplate<Data>(base: Template<Data>, extension: {
    id?: string;
    source: string;
    revision?: string;
    sections: Template<Data>["sections"];
    order?: readonly string[];
}): Template<Data>;
```

### files

Read original documents once; a template may also consume their title, metadata and authored body.

```typescript
/** Read original documents once; a template may also consume their title, metadata and authored body. */
export declare function files(pattern: string, options?: {
    exclude?: readonly string[];
}): ((context: SourceContext) => Promise<{
    id: string;
    title: string;
    description: string | undefined;
    dimensions: Record<string, string> | undefined;
    dimensionDefinitions: Readonly<Record<string, import("@docs-sdk-dev/reader").Dimension>> | undefined;
    slug: string | undefined;
    source: string;
    document: import("./pages.js").DiscoveredPage & {
        order: number;
    };
    data: {
        title: string;
        body: string;
        meta: Record<string, unknown> | undefined;
    };
}[]>) & {
    documentScope: string;
};
```

### groupExamples

### include

### isPackageModuleSpecifier

### islandPreloadPolicies

### legacyPages

Keep legacy execution in its original renderer. Docs SDK consumes a declared, independently reviewable projection.

### markdown

### mergeContentScope

### packageDoc

A public export of a host-selected documentation module.

### postTemplate

### projectExample

### reference

### source

### sourceDocumentAccess

Carry the restrictions of every part when a producer consumes the whole source document.

### webExampleVariants

### workspace
