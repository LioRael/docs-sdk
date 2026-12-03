# Dimension Picker

## 交互预览

The selector switches the example between Solid and React.

## 用法和源码

| 宿主       | 导入路径                                   |
| -------- | -------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/dimension-picker` |
| React 19 | `@docs-sdk-dev/react/content/client`   |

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

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 如果读者在 JavaScript 加载前就需要路由，通过服务端渲染导航或 `DimensionSwitcher` 提供版本链接。

## API 参考

[React 维度 API 声明](../../../reference/api/react-dimension-picker.md)。[维度行为](../../behaviors/navigation.md#createdimensionbehavior)。
