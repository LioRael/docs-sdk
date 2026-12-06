# 依赖解析

## 导出 [#exports]

从 `@docs-sdk-dev/linker` 导入。完整签名见已安装入口的 TypeScript 声明。

### ImportGap

### ImportReceipt

### LinkedImports

### resolveModuleImports

从各软件安装位置解析具名导入。发布物内容不会作为代码执行。

```typescript
/** Link named imports from each importing software installation. Nothing in a publication runs as code. */
export declare function resolveModuleImports(root: InstalledModule, options?: ImportOptions): Promise<LinkedImports>;
```
