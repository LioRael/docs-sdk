# @docs-sdk-dev/core/sources

## Exports

Import from `@docs-sdk-dev/core/sources`. Inspect the installed entry’s TypeScript declarations for full signatures.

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

The adapter promises deterministic records using only its options and tracked SourceContext inputs.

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

Keep the selected record queryable and link the generated section to its upstream fact.

### configuration

Read declared options from a captured JSON Schema. Retain each complete property schema, including local references.

### contentfulEntries

### dataRecords

Read one captured table of records. CSV cells are strings; a record schema can normalize them.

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

Extract design tokens, resolving aliases and retaining each reference as a typed relation.

### discover

### enrichSource

Join by source-owned identity or an explicit key, within the same edition. Each joined field keeps its own provenance.

### env

Describe a producer input without reading the host environment during discovery.

### examples

Discover a directory of runnable variants from a single authorized source snapshot.

### githubReleases

Consume a captured GitHub REST releases array. The source host supplies its bytes and revision.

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

The portable resource descriptor shared by source inspection and the CLI source installer.

### isSource

### notionBlocks

### notionDocs

Render a pinned Notion block snapshot from one extension activation.

### readDimensionData

Read private build inputs through Source so additions and edits invalidate its cache.

### readRegistryCatalog

Normalize the original template map and source descriptors into a single, collision-checked catalog.

### registry

### sanityDocuments

### sourceDocumentAccess

Carry the restrictions of every part when a producer consumes the whole source document.

### storybook

Capture Storybook index metadata without loading the stories or running a preview.

### storybookCatalog
