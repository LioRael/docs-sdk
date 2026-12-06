# Solid 文档部件

## 导出 [#exports]

从 `@docs-sdk-dev/solid/document` 导入。完整签名见已安装入口的 TypeScript 声明。

### Document

```typescript
export declare const Document: {
    Outline: typeof DocumentOutline;
    Root: typeof Root;
    Title: typeof Title;
    Description: typeof Description;
    Content: typeof Content;
    Section: typeof DocumentSection;
    Metadata: typeof Metadata;
    Source: typeof Source;
    LastUpdated: typeof LastUpdated;
    EditLink: typeof EditLink;
};
```

### DocumentContentProps

### DocumentRootProps

### PublishedDocument

### useCurrentDocument

```typescript
export declare function useCurrentDocument(): Accessor<SelectedDocument>;
```
