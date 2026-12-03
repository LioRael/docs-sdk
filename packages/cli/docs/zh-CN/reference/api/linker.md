# 依赖解析

## 导出 [#exports]

从 `@docs-sdk-dev/linker` 导入。完整签名见已安装入口的 TypeScript 声明。

### DocumentationGap

### ImportGap

### ImportReceipt

### IntegrationLock

### IntegrationRecipe

### IntegrationResult

### LinkOptions

### LinkedImports

### compareIntegrationLocks

按内容比较经过 JSON 往返的锁定记录，忽略对象键顺序。

```typescript
/** Compare the JSON round-tripped lock by content, independent of object key order. */
export declare function compareIntegrationLocks(before: IntegrationLock, after: IntegrationLock): {
    changed: {
        before: Pin;
        after: Pin | undefined;
    }[];
    added: Pin[];
    contextChanged: boolean;
    recipeChanged: boolean;
};
```

### resolveIntegration

仅解析显式提供的提供方，发现、授权和持久化由调用方负责。

```typescript
/** Resolve only the supplied providers. The caller owns discovery, authorization and persistence. */
export declare function resolveIntegration(fromDirectory: string, intent: string, options: LinkOptions): Promise<IntegrationResult>;
```

### resolveModuleImports

从各软件安装位置解析具名导入。发布物内容不会作为代码执行。

```typescript
/** Link named imports from each importing software installation. Nothing in a publication runs as code. */
export declare function resolveModuleImports(root: InstalledModule, options?: ImportOptions): Promise<LinkedImports>;
```
