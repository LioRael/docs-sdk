# TypeScript 参考

## 导出 [#exports]

从 `@docs-sdk-dev/typescript` 导入。完整签名见已安装入口的 TypeScript 声明。

### ComponentEntityIds

### DocumentedExport

### ExtractedComponent

### LineRange

### PackageEntry

### PropFact

`default` 源自 JSDoc 的 `@default` 或 `@defaultValue`。有 `@deprecated` 时才出现 `deprecated`，其消息可为空。没有对应标签时省略字段。

### SdkEntryReferenceOptions

### SdkExport

### SdkExportOptions

### SdkModuleReferenceOptions

### SdkReferenceModule

### SdkReferenceModuleData

### componentEntities

将提取结果转换为实体，包括源符号、由其派生的组件，以及按声明顺序生成的各属性实体。`id` 命名组件实体，例如 `component:components/button`。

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

示例恰好是组件的一个元素且属性为字面量时，读取传给组件的属性。例如 `<Disclosure title="Advanced options" defaultOpen>Text</Disclosure>` 得到 `{ title: "Advanced options", defaultOpen: true, children: "Text" }`。联机示例用这些值初始化，打开时便和原示例一致。包含其他元素、表达式或展开属性等情况时返回 `undefined`。

### extractComponent

读取一个导出组件及其本地 props 类型。组件可用 `export function X(props: P)`，或 `export const X = (props: P) => …`（箭头函数或函数表达式），或 `const X: Component<P> = …`（注解的首个类型参数为 props 类型）。也可以随后通过 `export { X }` 导出。Props 类型可为本地 `interface`（先读取它扩展的本地接口的属性，跳过其他模块里的基接口），或本地 `type P = { … }`。保留属性的声明顺序及从 1 开始的行范围。形态不受支持时报告 `DOCS_COMPONENT_PROPS`。

### extractProgramComponent

从宿主管理且已过类型检查的 Program 提取。宿主将每个源文件（含导入的声明）映射到稳定来源标识及相应字节的确切修订版。

### extractSdkExports

从 SDK 使用方实际使用的同一个 Program 捕获公开声明。实现文件需要生成声明。

```typescript
/** Capture the public declarations from the same Program an SDK consumer uses. Implementation files require declaration emit. */
export declare function extractSdkExports(program: ts.Program, options: SdkExportOptions, locate: (file: ts.SourceFile) => SourceLocation): EntityInput<SdkExport>[];
```

### extractor

### packageExportCoverage

对各入口独立比较公开名称，包括别名和仅类型导出。

### resolvePackageEntries

按 TypeScript 使用方的编译器选项解析它能够导入的公开模块名。

### sdkReference

从项目入口或已安装软件包导出生成公开声明。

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

从单个已安装声明文件适配具名公开符号，无需加载其中的导入。
