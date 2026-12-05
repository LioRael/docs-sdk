# @docs-sdk-dev/core/sources

## 导出 [#exports]

从 `@docs-sdk-dev/core/sources` 导入。完整签名见已安装入口的 TypeScript 声明。

### ConfigurationFact

### ExampleCandidate

### ExampleDiscovery

### HostedPage

### RegistryEntry

### RegistryFact

### RegistryItem

### SecretReference

### SourceAdapterContext

### SourceAsset

### SourceCachePolicy

适配器承诺仅使用选项和追踪的 SourceContext 输入产生确定性记录。

### SourceContext

### SourceDeclaration

### SourceDiagnostic

### SourceInstance

A configured producer. Hosts provide the capture and authority at execution.

```typescript
/** A configured producer. Hosts provide the capture and authority at execution. */
export interface SourceInstance<Data> extends SourceOptions {
    readonly kind: "docs-source";
    load(context: SourceContext): Promise<SourceOutput<Data>>;
}
```

### SourceOutput

### SourceReceipt

Producer-side evidence, excluding raw record values and credential values.

```typescript
/** Producer-side evidence, excluding raw record values and credential values. */
export interface SourceReceipt {
    adapter: string;
    implementationRevision?: string;
    declaration?: SourceDeclaration;
    scope: string;
    consumers: string[];
    reads: {
        path: string;
        revision: string;
        git?: Provenance["git"];
    }[];
    missing: string[];
    globs: {
        pattern: string;
        exclude: readonly string[];
        members: readonly string[];
    }[];
    selectionRevision?: string;
    appliedSelection?: readonly "where"[];
    accessRevision?: string;
    upstream?: {
        source: string;
        revision: string;
    }[];
    fileInventoryRevision?: string;
    facts?: {
        variant: string;
        revision: string;
    }[];
    assets?: {
        path: string;
        bytes: number;
        revision: string;
    }[];
    diagnostics?: readonly SourceDiagnostic[];
    records: {
        id: string;
        context: Record<string, string>;
        revision: string;
    }[];
}
```

### SourceRecord

### StorybookEntry

### TokenFact

### cmsTemplate

保持所选记录可查询，并将生成的章节链接到上游事实。

### configuration

从捕获的 JSON Schema 读取声明的选项，保留各属性的完整 schema，包括本地引用。

### contentfulEntries

### dataRecords

读取捕获的一张记录表。CSV 单元格是字符串，可用记录 schema 归一化。

### defineSource

Define one configured loader or configure an adapter with validated options.

```typescript
/** Define one configured loader or configure an adapter with validated options. */
export declare function defineSource<Input, Item extends Seed, Options, Data>(adapter: ConfiguredDiscovery<Item, Options, Data> & {
    options: StandardSchemaV1<Input, Options>;
}): (options: Input) => SourceInstance<Data>;
export declare function defineSource<Input, Options, Data>(adapter: Loader<Options, Data> & {
    options: StandardSchemaV1<Input, Options>;
}): (options: Input) => SourceInstance<Data>;
export declare function defineSource<Item extends Seed, Data>(adapter: Discovery<Item, Data>): SourceInstance<Data>;
export declare function defineSource<Data>(adapter: DirectSource<Data>): SourceInstance<Data>;
```

### designTokenCatalog

### designTokens

提取设计令牌，解析别名并将各引用保留为带类型的关联。

### discover

### enrichSource

在同一版本中，按来源标识或显式键连接数据，各连接字段保留自身出处。

### env

描述生产端输入，而无需在发现阶段读取宿主环境。

### examples

从一次获准的来源快照发现目录中的可运行变体。

### githubReleases

消费捕获的 GitHub REST 发布数组。来源宿主提供其字节和修订版。

### hostedPages

Read hosted source files for evidence and publish their independent portable representation.

### inlineSource

Use already available records or resolve them through the same captured Source host.

```typescript
/** Use already available records or resolve them through the same captured Source host. */
export declare function inlineSource<Data>(entries: ((context: SourceContext) => Promise<readonly SourceRecord<Data>[]> | readonly SourceRecord<Data>[]) | readonly SourceRecord<Data>[]): SourceInstance<Data>;
```

### isConventionExample

### isRegistryEntry

来源检查与 CLI 来源安装器共用的可移植资源描述符。

### isSource

### notionBlocks

### notionDocs

从一份扩展启用配置渲染固定的 Notion 内容块快照。

### readDimensionData

Read private build inputs through Source so additions and edits invalidate its cache.

### readRegistryCatalog

将原始模板映射和来源描述符整理为一个经过冲突检查的目录。

### registry

### sanityDocuments

### sourceDocumentAccess

生产方读取整个源文档时，继承各部分的限制。

### storybook

捕获 Storybook 索引元数据，无需加载 Story 或运行预览。

### storybookCatalog
