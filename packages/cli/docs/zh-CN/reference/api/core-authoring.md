# 来源与编写

## 导出 [#exports]

从 `@docs-sdk-dev/core/authoring` 导入。完整签名见已安装入口的 TypeScript 声明。

### Collection

### CollectionDefinition

### ComposedView

### ComposedViewDefinition

### Connection

可信来源适配器共用的配置或凭据。

### DefinedExample

### DocumentExport

稳定公开名称映射到跨版本的标识，也可限定到一个章节。

### Entry

### ExampleDefinition

带版本的示例仍是普通模板内容，首屏可以使用可移植投影。

### ExampleGroupDefinition

### ExampleProjection

### ExampleProjectionInput

### ExampleVariantDefinition

### ExampleVerification

请求生产端检查的声明，本身不包含验证器结果。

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

用受信任的原生模块渲染已有手写文档。

### ProjectView

### ProjectViewDefinition

### SecretReference

### SourceAdapterContext

### SourceCachePolicy

适配器承诺仅使用选项和追踪的 SourceContext 输入产生确定性记录。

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

约定可提供 ID 并解析被引用模板的来源。

### SourceContext

### SourceInstance

### SourceRecord

### SourceReference

### SourceView

在生产端编排捕获的记录或具名来源集合。

### SourceViewDefinition

查询可引用一个由项目发现流程确定来源的集合。

### Template

### TemplateDefinition

### ViewModule

### contentScope

### defineClaim

在语义事实的公开字段上检查区分类型的字面量预期。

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

声明 SEO 默认值，可选传入发布上下文和文档选择器。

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

发现并提取捕获的记录，或配置经 schema 验证、只处理数据的加载器。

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

具名声明章节，可使用静态内容、回调或完整章节契约。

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

在同一版本中，按来源标识或显式键连接数据，各连接字段保留自身出处。

### entity

### env

描述生产端输入，而无需在发现阶段读取宿主环境。

### exampleModuleKey

加载器键标识可执行模块，独立于示例在文档中的显示标识。

### extendTemplate

原位替换指定名称的章节并追加新章节，使用与模板配置相同的排序规则。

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

一次读取原始文档，模板也可使用标题、元数据及手写正文。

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

旧代码由原有渲染器执行。Docs SDK 消费声明好的、可以独立复核的投影。

### markdown

### mergeContentScope

### packageDoc

宿主选中的文档模块的公开导出。

### postTemplate

### projectExample

### reference

### source

### sourceDocumentAccess

生产方读取整个源文档时，继承各部分的限制。

### webExampleVariants

### workspace
