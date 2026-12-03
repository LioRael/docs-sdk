# Outline

## 交互预览

The outline link points to the Publication manifest heading.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/outline`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Outline } from "@docs-sdk-dev/solid/outline"

export function Contents() {
  const entry = { anchor: "manifest", text: "Publication manifest", level: 2 }
  return <Outline.Root aria-label="Guide contents"><Outline.List>
    <Outline.Item><Outline.Label entry={entry} /></Outline.Item>
  </Outline.List></Outline.Root>
}
```

## 部件结构

`Root` 是导航区域。`List` 和 `Item` 将条目分组。`Label` 接受 `entry` 和可选的独立 `target`。`Indicator` 标记活动状态，无需另加可访问标签。

## 状态、样式和可访问性

仅在当前目录标签设置 `current`，即可输出 `aria-current="location"`。使用实际文档目标作为 href，保留有意义的条目文本。正文滚动时，滚动跟踪绑定可更新当前项。

## 渲染与投影

静态目录链接在水合前可用。在浏览器挂载[目录行为](../../behaviors/navigation.md#createoutlinebehavior)，可跟踪位置并揭示目标。在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。

## API 参考

[Solid 目录 API 声明](../../../reference/api/solid-outline.md)。[React 目录 API 声明](../../../reference/api/react-outline.md)。
