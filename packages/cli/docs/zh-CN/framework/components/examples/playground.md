# Playground

## 交互预览

Edit the link label or switch its destination between Hosts and Components.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/content`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```ts
import { createPlaygroundBehavior } from "@docs-sdk-dev/solid/content"

export function labelControls() {
  return createPlaygroundBehavior(() => ({
    source: "examples/link.tsx",
    export: "ExampleLink",
    props: [{ name: "label", kind: "string", value: "Read the guide" }],
  }))
}
```

将字段值绑定到 `behavior.values().label`，通过 `behavior.set("label", value)` 写入变更。重置按钮调用 `behavior.reset`，让预览和读者看到的源码使用同一个值。

## 部件结构

Solid 提供 `Preview`、`Control`、`Label`、`Input`、`Source`、`Reset` 以及 `createPlaygroundBehavior`。React 还提供接收受信任加载器和控件 schema 的完整 `Playground.Root`。

## 状态、样式和可访问性

支持字符串、文本、数字、布尔和选择控件。选择值必须来自声明的选项，数字必须是有限值。为字段命名，分开预览并提供明确的重置操作，方便查看输入产生的变化。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 注册可运行模块时一起提供可移植后备内容，网页可在激活后增强。

## API 参考

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)
