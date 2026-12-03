# TypeScript references

## Exports

Import from `@docs-sdk-dev/typescript`.

### components

```typescript
export declare function components(options: ComponentOptions): ((context: SourceContext) => Promise<{
    id: string;
    title: string;
    description: string | undefined;
    source: string;
    data: {
        component: ExtractedComponent;
        ids: import("./index.js").ComponentEntityIds;
    };
    entities: import("@docs-sdk-dev/core").EntityInput<unknown>[];
}[]>) & {
    sourceId: string;
    cache: {
        version: string;
        inputs: "context";
        options: ComponentOptions;
    };
};
```

### componentLibrary

```typescript
export declare function componentLibrary({ scope, ...options }: ComponentOptions & {
    scope?: string;
}): {
    readonly id: string;
    readonly version: "1";
    readonly collections: readonly [
        import("@docs-sdk-dev/core/authoring").SourceCollection<{
            component: import("./index.js").ExtractedComponent;
            ids: ReturnType<typeof import("./index.js").componentEntities>["ids"];
        }> & {
            template: import("@docs-sdk-dev/core/authoring").Template<{
                component: import("./index.js").ExtractedComponent;
                ids: ReturnType<typeof import("./index.js").componentEntities>["ids"];
            }>;
        }
    ];
};
```

### sdkReference

Generate public declarations from a project entry or from installed package exports.

```typescript
/** Generate public declarations from a project entry or from installed package exports. */
export declare function sdkReference(options: SdkEntryReferenceOptions | SdkModuleReferenceOptions): {
    readonly id: string;
    readonly version: "1";
    readonly collections: readonly [
        import("@docs-sdk-dev/core/authoring").SourceCollection<import("./module-reference.js").SdkReferenceModuleData> & {
            template: import("@docs-sdk-dev/core/authoring").Template<import("./module-reference.js").SdkReferenceModuleData>;
        }
    ];
} | {
    readonly id: string;
    readonly version: "1";
    readonly collections: readonly [
        import("@docs-sdk-dev/core/authoring").SourceCollection<{
            symbol: string;
            value: SdkExport;
        }> & {
            template: import("@docs-sdk-dev/core/authoring").Template<{
                symbol: string;
                value: SdkExport;
            }>;
        }
    ];
};
```

### extractSdkExports

Capture the public declarations from the same Program an SDK consumer uses. Implementation files require declaration emit.

```typescript
/** Capture the public declarations from the same Program an SDK consumer uses. Implementation files require declaration emit. */
export declare function extractSdkExports(program: ts.Program, options: SdkExportOptions, locate: (file: ts.SourceFile) => SourceLocation): EntityInput<SdkExport>[];
```
