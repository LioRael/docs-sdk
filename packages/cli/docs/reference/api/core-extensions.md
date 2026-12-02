# Extensions

## Exports

Import from `@docs-sdk-dev/core/extensions`.

### defineExtension

```typescript
export declare function defineExtension<const E extends Extension>(extension: E): E;
```

### Extension

```typescript
export interface Extension {
    id: string;
    version: string;
    extends?: readonly Extension[];
    requires?: Readonly<Record<string, string>>;
    dimensions?: ReadingPreferences;
    operations?: readonly Operation<any, any, any>[];
    contentTypes?: readonly ContentType[];
    entityTypes?: readonly EntityDefinition[];
    relations?: readonly RelationDefinition[];
    components?: readonly ComponentDefinition<any>[];
    navigation?: {
        transform: import("./navigation-builder.js").NavigationTransform;
    };
    sources?: readonly (SourceInstance<any> | ContentProvider)[];
    providers?: readonly ContentProvider[];
    collections?: readonly (Collection<any> | SourceCollection<any>)[];
    templates?: readonly Template<any>[];
    contracts?: readonly Contract[];
}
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

### defineRelationType

```typescript
export declare function defineRelationType<const R extends RelationDefinition>(relation: R): R;
```

### createRegistry

Resolve trusted producer definitions without installing anything or importing a UI/runtime adapter.

```typescript
type CreateRegistryResult = ReturnType<typeof import("@docs-sdk-dev/core/extensions").createRegistry>
export declare function createRegistry<const E extends readonly Extension[]>({ extensions }: {
    extensions: E;
}): CreateRegistryResult
```
