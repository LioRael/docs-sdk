# Reading Progress

## 交互预览

Scroll the sample article to measure reading progress from 0 to 100.

## 用法和源码

```tsx
import { Reading } from "@docs-sdk-dev/solid/reading"

export function Progress(props: { article: HTMLElement; viewport: HTMLElement }) {
  return (
    <Reading.Progress
      label="Article reading progress"
      article={props.article}
      viewport={props.viewport}
    />
  )
}
```

## 部件结构

为 `Reading.Progress` 提供可访问的 `label`。测量嵌套滚动区域时，向 Solid 传入 `article` 和 `viewport` 元素，向 React 传入相应的 ref。省略时，组件从所属文档和滚动区域确定测量目标。未提供自定义子元素时，组件使用 UI SDK Progress 的值、轨道和指示部件。

## 状态、样式和可访问性

滚动内层面板可观察变化。在测量模式中，会随滚动区域和正文尺寸变化重新计算。有限的受控数值会约束到 0–100，`null` 表示进度不确定。给控件加上易理解的标签。

## 渲染与投影

受控值可在服务端渲染，元素观察在浏览器接管滚动区域后开始。

## API 参考

[`@docs-sdk-dev/solid/reading`](../../../reference/api/solid-reading.md)

。
