# Playground

## 交互预览

Edit the link label or switch its destination between Hosts and Components.

在 Site 的预览右上角切换 **属性** 和 **Trace**，再次点击当前选项即可关闭面板。Trace 保留当前示例最近 40 条属性编辑、重置和 UI SDK 状态变更。记录仅保留在当前挂载的预览中。作者可设置 `controls.trace: true` 启用 Trace。

## 用法和源码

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

预览和源码都应读取当前已解析示例的控件值。

## 部件结构

Solid 提供 `Preview`、`Control`、`Label`、`Input`、`Source`、`Reset` 以及 `createPlaygroundBehavior`。React 还提供接收受信任加载器和控件 schema 的完整 `Playground.Root`。

## 状态、样式和可访问性

支持字符串、文本、数字、布尔和选择控件。选择值必须来自声明的选项，数字必须是有限值。为字段命名，分开预览并提供明确的重置操作，方便查看输入产生的变化。

## 渲染与投影

注册可运行模块时一起提供可移植后备内容，网页可在激活后增强。

## API 参考

[`@docs-sdk-dev/solid/content`](../../../reference/api/solid-content.md)
