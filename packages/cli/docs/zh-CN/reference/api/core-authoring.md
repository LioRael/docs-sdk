# 来源与编写

## 导出 [#exports]

从 `@docs-sdk-dev/core/authoring` 导入。完整签名见已安装入口的 TypeScript 声明。

### Collection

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

### MetadataDefinition

### MetadataInput

### ModuleDefinition

### ModuleMount

### ModuleSource

### PackageModuleSource

### PackageSource

### ProjectView

### ProjectViewDefinition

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
    where?: ((data: Data) => boolean) | (Data extends object ? Partial<Data> : never);
    sortBy?: keyof Data & string;
}
```

### SourceCollectionDefinition

约定可提供 ID 并解析被引用模板的来源。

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
export declare function defineCollection<Data, From extends SourceCollection<NoInfer<Data>>["from"] = SourceCollection<Data>["from"]>(collection: Omit<SourceCollection<NoInfer<Data>>, "from" | "template"> & {
    from: From;
    scope: string;
    template: Template<Data>;
}): Omit<SourceCollection<Data>, "from"> & {
    from: From;
    scope: string;
    template: Template<Data>;
};
export declare function defineCollection<Data>(collection: SourceCollection<Data>): SourceCollection<Data>;
export declare function defineCollection<Data, From extends SourceCollection<NoInfer<Data>>["from"] = SourceCollection<Data>["from"]>(collection: Omit<SourceCollectionDefinition<NoInfer<Data>>, "from" | "template"> & {
    from: From;
    template: TemplateDefinition<Data>;
}): Omit<SourceCollectionDefinition<Data>, "from"> & {
    from: From;
    template: TemplateDefinition<Data>;
};
export declare function defineCollection<Data>(collection: SourceCollectionDefinition<Data>): SourceCollectionDefinition<Data>;
```

### defineConnection

### defineDerivedSection

```typescript
export declare function defineDerivedSection<Data, Inputs extends JsonValue>(definition: {
    id: string;
    title?: string;
    required?: boolean;
    inputs(entry: TemplateInputs<Data>): Inputs;
    revision?: GenerationRevision;
    dependencies?(entry: TemplateInputs<Data>): GenerationPlan["inputs"];
    validate?(output: Contents | null, inputs: Inputs): Promise<void> | void;
    generate(inputs: Inputs): Contents | Promise<Contents | null> | null;
}): Template<Data>["sections"][number];
```

### defineDocument

```typescript
export declare const defineDocument: <const Page extends PageInput>(page: Page) => Page;
```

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
    from?: never;
    content: readonly unknown[];
}>(definition: Definition): Definition;
export declare function defineView<Value extends object>(definition: QueryDefinition<Value>): ReturnType<typeof queryView<Value, string, QueryDefinition<Value>>>;
export declare function defineView<From extends object>(definition: QueryDefinition<SourceData<From>, From>): ReturnType<typeof queryView<SourceData<From>, From, QueryDefinition<SourceData<From>, From>>>;
export declare function defineView<From extends object>(definition: InferredQueryDefinition<SourceData<From>, From>): ReturnType<typeof queryView<SourceData<From>, From, InferredQueryDefinition<SourceData<From>, From>>>;
```

### doc

### entity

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
}): SourceInstance<{
    title: string;
    body: string;
    meta: Record<string, unknown> | undefined;
}>;
```

### groupExamples

### include

### isPackageModuleSpecifier

### islandPreloadPolicies

### markdown

### mergeContentScope

### packageDoc

宿主选中的文档模块的公开导出。

### postTemplate

### projectExample

### reference

### source

### webExampleVariants

### workspace
