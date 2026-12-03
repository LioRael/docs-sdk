# @docs-sdk-dev/next/client

## 导出 [#exports]

从 `@docs-sdk-dev/next/client` 导入。完整签名见已安装入口的 TypeScript 声明。

### IslandNavigationLink

原生 App Router 链接，可以在检测到用户意图后预热下一页的公开资源图。

### PersistenceProvider

```typescript
export declare function PersistenceProvider({ adapters, migrations, onError, children, }: PersistenceRegistration & {
    children: ReactNode;
}): import("react").FunctionComponentElement<import("react").ProviderProps<PersistenceRegistration | undefined>>;
```
