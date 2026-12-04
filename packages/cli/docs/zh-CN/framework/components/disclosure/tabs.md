# Tabs

## 交互预览

Reader and Author select different documentation instructions. The status shows the selected value.

## 用法和源码

```tsx
import { ContentTabs } from "@docs-sdk-dev/solid/content/choices"

export function Instructions() {
  return (
    <ContentTabs.Root defaultValue="reader" activation="manual">
      <ContentTabs.List aria-label="Documentation role">
        <ContentTabs.Trigger value="reader">Reader</ContentTabs.Trigger>
        <ContentTabs.Trigger value="author">Author</ContentTabs.Trigger>
      </ContentTabs.List>
      <ContentTabs.Panel value="reader">Browse the published guide.</ContentTabs.Panel>
      <ContentTabs.Panel value="author">Edit a source page and rebuild.</ContentTabs.Panel>
    </ContentTabs.Root>
  )
}
```

## 部件结构

`ContentTabs.Root` 管理当前选择。`List` 为各 `Trigger` 部件及标签分组。`Panel` 与对应触发器共用 `value`。外部控制器可用 `createContentTabsBehavior`。

## 状态、样式和可访问性

用 `defaultValue` 设置初始选择，受控选择则传 `value` 和 `onValueChange(value, details)`。方向键移动焦点，手动激活模式下按 Enter 或空格选择。为列表提供可访问名称，并通过状态属性让选中项明显可辨。

## 渲染与投影

编写的 `<Tabs context="role">` 将获准控件绑定到同一阅读偏好。渲染器会在增强前保留可移植面板，并可揭示包含文章目标锚点的面板。原生部件遵循 UI SDK 的挂载和激活选项。

## API 参考

[`@docs-sdk-dev/solid/content/choices`](../../../reference/api/solid-content-choices.md)

。[选择行为](../../behaviors/content.md#createchoicebehavior)。
