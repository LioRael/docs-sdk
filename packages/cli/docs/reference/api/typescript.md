# TypeScript references

## Exports

Import from `@docs-sdk-dev/typescript`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ComponentEntityIds

### DocumentedExport

### ExtractedComponent

### LineRange

### PackageEntry

### PropFact

`default` comes from a `@default` (or `@defaultValue`) JSDoc tag. `deprecated` is present when the prop has a
`@deprecated` tag and holds its message, which may be empty. Both are absent otherwise.

### SdkEntryReferenceOptions

### SdkExport

### SdkExportOptions

### SdkModuleReferenceOptions

### SdkReferenceModule

### SdkReferenceModuleData

### componentEntities

Turn an extraction into entities: the source symbol, the component derived from it, and one prop entity per
prop in declaration order. `id` names the component entity, such as `component:components/button`.

### componentLibrary

```typescript
export declare function componentLibrary({ scope, ...options }: ComponentOptions & {
    scope?: string;
}): {
    readonly id: string;
    readonly version: "1";
    readonly collections: readonly [
        Omit<import("@docs-sdk-dev/core/authoring").SourceCollection<{
            component: import("./index.js").ExtractedComponent;
            ids: ReturnType<typeof import("./index.js").componentEntities>["ids"];
        }>, "from"> & {
            from: ((context: import("@docs-sdk-dev/core/authoring").SourceContext) => Promise<{
                id: string;
                title: string;
                description: string | undefined;
                source: string;
                data: {
                    component: import("./index.js").ExtractedComponent;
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
            template: import("@docs-sdk-dev/core/authoring").Template<{
                component: import("./index.js").ExtractedComponent;
                ids: ReturnType<typeof import("./index.js").componentEntities>["ids"];
            }>;
        }
    ];
};
```

### componentTemplate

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

### exampleProps

The props an example passes to its component, when the example is exactly one element of that component with
literal props: `<Disclosure title="Advanced options" defaultOpen>Text</Disclosure>` gives
`{ title: "Advanced options", defaultOpen: true, children: "Text" }`. A playground starts from these values, so it
opens as the example does. Anything else (other elements, expressions, spreads) is not a plain example: undefined.

### extractComponent

Read one exported component and its local props type. The component is `export function X(props: P)`, or
`export const X = (props: P) => …` (an arrow or function expression), or `const X: Component<P> = …` where the props
type is the annotation's first type argument; it may also be exported later with `export { X }`. The props type is a
local `interface` (with props from the local interfaces it extends first; bases from other modules are not read) or a
local `type P = { … }`. Props keep
declaration order and their 1-based line ranges. Other shapes are reported as DOCS_COMPONENT_PROPS rather than guessed.

### extractProgramComponent

Extract from a host-owned, type-checked Program. The host maps each contributing source file to
a stable source identity and the revision of those exact bytes, including imported declarations.

### extractSdkExports

Capture the public declarations from the same Program an SDK consumer uses. Implementation files require declaration emit.

```typescript
/** Capture the public declarations from the same Program an SDK consumer uses. Implementation files require declaration emit. */
export declare function extractSdkExports(program: ts.Program, options: SdkExportOptions, locate: (file: ts.SourceFile) => SourceLocation): EntityInput<SdkExport>[];
```

### extractor

### packageExportCoverage

Compare public names, including aliases and type-only exports, independently for each entry.

### resolvePackageEntries

Resolve the same public module names a TypeScript consumer can import under its compiler options.

### sdkReference

Generate public declarations from a project entry or from installed package exports.

```typescript
/** Generate public declarations from a project entry or from installed package exports. */
export declare function sdkReference(options: SdkEntryReferenceOptions | SdkModuleReferenceOptions): {
    readonly id: string;
    readonly version: "1";
    readonly collections: readonly [
        Omit<import("@docs-sdk-dev/core/authoring").SourceCollection<import("./module-reference.js").SdkReferenceModuleData>, "from"> & {
            from: ((context: import("@docs-sdk-dev/core/authoring").SourceContext) => Promise<{
                dimensions?: {
                    locale: string;
                } | undefined;
                id: string;
                title: string;
                description: string;
                source: string;
                data: {
                    specifier: string;
                    facts: import("@docs-sdk-dev/core").EntityInput<SdkExport>[];
                };
                entities: import("@docs-sdk-dev/core").EntityInput<SdkExport>[];
            }[]>) & {
                cache: {
                    version: string;
                    inputs: "context";
                    options: {
                        declarations: [
                            string,
                            import("./module-reference.js").SdkReferenceModule
                        ][];
                        symbolScope: string;
                        locale: string | undefined;
                        localizations: Readonly<Record<string, import("./module-reference.js").SdkReferenceModuleText>> | undefined;
                        includeMembers: boolean;
                    };
                };
            };
            template: import("@docs-sdk-dev/core/authoring").Template<import("./module-reference.js").SdkReferenceModuleData>;
        }
    ];
} | {
    readonly id: string;
    readonly version: "1";
    readonly collections: readonly [
        Omit<import("@docs-sdk-dev/core/authoring").SourceCollection<{
            symbol: string;
            value: SdkExport;
        }>, "from"> & {
            from: (context: import("@docs-sdk-dev/core/authoring").SourceContext) => Promise<{
                id: string;
                title: string;
                source: string;
                data: {
                    symbol: string;
                    value: SdkExport;
                };
                entities: import("@docs-sdk-dev/core").EntityInput<SdkExport>[];
            }[]>;
            template: import("@docs-sdk-dev/core/authoring").Template<{
                symbol: string;
                value: SdkExport;
            }>;
        }
    ];
};
```

### typescriptDeclarations

Adapt named public symbols from a single installed declaration file, without loading its imports.
