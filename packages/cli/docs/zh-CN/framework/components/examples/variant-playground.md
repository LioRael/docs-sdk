# Variant Playground

## 交互预览

The preview links to the framework host guide. Change its label or choose a runtime variant.

## 用法和源码

| 宿主       | 导入路径                                     |
| -------- | ---------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/playground` |
| React 19 | `@docs-sdk-dev/react/content/client`     |

```ts
import { defineExample, source } from "@docs-sdk-dev/core"

export const linkExample = defineExample({
  id: "link-preview",
  markdown: "The preview links to the framework guide.",
  preload: "intent",
  variants: [
    { when: { framework: "solid" }, source: source.module("examples/link.solid.tsx", { export: "ExampleLink" }), execution: { framework: "solid" } },
    { when: { framework: "react" }, source: source.module("examples/link.react.tsx", { export: "ExampleLink" }), execution: { framework: "react" } },
  ],
})
```

用 `<Example ref="link-preview" />` 放置示例。Code Block 和 Tabs 页面包含与本站框架偏好绑定的实时变体。

## 部件结构

`VariantPlayground` 是 React 的现成组件。条目包含 `id`、`context`、`controls`、`load`，以及可选的 `preload` 和资源提示。在 Solid Site 中，分组注册的 `defineExample` 通过现有宿主渲染匹配的变体。

## 状态、样式和可访问性

所有变体维度都必须匹配。上下文不可用时保留后备内容，匹配有歧义时需要收窄变体声明。切换到另一个匹配项会替换上一个实例及其局部控件状态。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 Next.js 示例变体用 React 客户端模块提供交互，由 Next.js 管理宿主边界。

## API 参考

[示例行为](../../behaviors/resources.md#createplaygroundstore)。
