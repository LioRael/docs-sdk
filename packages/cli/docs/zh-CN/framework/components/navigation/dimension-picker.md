# Dimension Picker

## 交互预览

The selector switches the example between Solid and React.

## 用法和源码

```tsx
import { DimensionSelect, type DimensionSelectChoice } from "@docs-sdk-dev/solid/dimension-picker"

export function FrameworkSelect(props: {
  choices: DimensionSelectChoice[]
  select(value: string): void
}) {
  return <DimensionSelect label="Example framework" choices={props.choices} select={props.select} />
}
```

## 部件结构

`DimensionSelect` 接受可读标签、选项和 `select(value)`。`DimensionPicker` 适配版本切换，`DocumentDimensionPicker` 为特定文档解析版本。`ContextDimensionPicker` 使用上下文控制器及键。

## 状态、样式和可访问性

使用发布清单中当前文档的记录和维度名称调用 `DocumentDimensionPicker`。例如，`locale` 可使用目标版本的路由调用 `navigate`，阅读偏好则可保留当前路由。没有选项时，这个部件不会渲染。自行传递选项给 `DimensionSelect` 时，保留当前和禁用状态。

## 渲染与投影

如果读者在 JavaScript 加载前就需要路由，通过服务端渲染导航或 `DimensionSwitcher` 提供版本链接。

## API 参考

[`@docs-sdk-dev/solid/dimension-picker`](../../../reference/api/solid-dimension-picker.md)

[维度行为](../../behaviors/navigation.md#createdimensionbehavior)。
