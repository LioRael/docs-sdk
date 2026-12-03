# Reading Progress

## 交互预览

Scroll the sample article to measure reading progress from 0 to 100.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/reading`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Reading } from "@docs-sdk-dev/solid/reading"

export function Progress(props: { article: HTMLElement; viewport: HTMLElement }) {
  return <Reading.Progress label="Article reading progress" article={props.article} viewport={props.viewport} />
}
```

## 部件结构

`Reading.Progress` 接受可访问的 `label`、可选的显式 `value`，以及可选的 `article` 和 `viewport` 元素。底层使用 UI SDK Progress，未提供自定义子元素时渲染默认指示。

## 状态、样式和可访问性

滚动内层面板可观察变化。在测量模式中，会随滚动区域和正文尺寸变化重新计算。有限的受控数值会约束到 0–100，`null` 表示进度不确定。给控件加上易理解的标签。

## 渲染与投影

受控值可在服务端渲染，元素观察在浏览器接管滚动区域后开始。在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。

## API 参考

[阅读 API 声明](../../../reference/api/react-reading.md)。
