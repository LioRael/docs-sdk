# Copy

## 交互预览

Copy writes <https://docs-sdk.dev/> and reports whether the write succeeded.

## 用法和源码

| 宿主       | 导入路径                               |
| -------- | ---------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/copy` |
| React 19 | `@docs-sdk-dev/react/copy`         |

```tsx
import { CopyButton } from "@docs-sdk-dev/solid/content/copy"

export function CopyDocsUrl() {
  return <CopyButton
    text="https://docs-sdk.dev/"
    copied="URL copied"
    failed="Copy failed"
  >Copy documentation URL</CopyButton>
}
```

## 部件结构

`CopyButton` 将一个 UI SDK 基础部件绑定到按钮。设置 `text`、`copied`、`failed` 和按钮子标签。也可用自定义 `write` 提供剪贴板传输。

## 状态、样式和可访问性

部件公开 `data-copy-status` 和渲染器可读取的状态。它会提示成功或失败，并在设定时长后重置。为视觉反馈配上明确的可访问标签，尤其是只有图标的按钮。通过 `feedbackMs` 调整提示持续时间。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 打印或 Markdown 输出应保留可见的原文。网页上的复制动作由读者按下按钮触发。

## API 参考

[复制基础部件](../../behaviors/content.md#copyprimitive)。
