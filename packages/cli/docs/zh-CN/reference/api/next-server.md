# Next.js App Router

## 导出 [#exports]

从 `@docs-sdk-dev/next/server` 导入。完整签名见已安装入口的 TypeScript 声明。

### DocsDevRefresh

`devNext` 重新构建发布物后，原地刷新已打开的页面。在根布局中渲染一次。在生产环境或 `devNext` 之外不渲染任何内容，生产构建也不包含它的客户端代码。

### DocsMetadata

渲染 App Router 页面中需要精确输出的 JSON-LD 和社交元数据字段。

### DocsPublication

### NativeViews

### createDocs

### openAccessPublication

```typescript
export declare function openAccessPublication(file: string, access: AccessDefinition, nativeViews?: NativeViews): (request: Request, publicRevision: string) => Promise<DocsPublication>;
```

### openPublication

### publicPublication

仅复用应用指定的公开发布版本。按请求授权的加载器可打开独立发布物。

```typescript
/** Reuse only an application-designated public release. Request-authorized loaders can open an independent publication. */
export declare function publicPublication(file: string, nativeViews?: NativeViews): () => Promise<DocsPublication>;
```

### toNextMetadata
