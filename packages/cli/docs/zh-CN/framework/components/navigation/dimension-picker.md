# Dimension Picker

## 交互预览

The selector switches the example between Solid and React.

## 用法和源码

```tsx
import { DimensionSelect, type DimensionSelectChoice } from "@docs-sdk-dev/solid/dimension-picker"

export function FrameworkSelect(props: { choices: DimensionSelectChoice[]; select(value: string): void }) {
  return <DimensionSelect label="Example framework" choices={props.choices} select={props.select} />
}
```

## 部件结构

`DimensionSelect` 接受可读标签、选项和 `select(value)`。`DimensionPicker` 适配版本切换，`DocumentDimensionPicker` 为特定文档解析版本。`ContextDimensionPicker` 使用上下文控制器及键。

## 状态、样式和可访问性

在传入的选项记录里标明当前值。构建选项模型时继续保留禁用状态。切换版本会把解析后的路由传给宿主。修改偏好则更新阅读上下文，当前路由保持不变。

## 渲染与投影

如果读者在 JavaScript 加载前就需要路由，通过服务端渲染导航或 `DimensionSwitcher` 提供版本链接。

## API 参考

[`@docs-sdk-dev/solid/dimension-picker`](../../../reference/api/solid-dimension-picker.md)

。[维度行为](../../behaviors/navigation.md#createdimensionbehavior)。
