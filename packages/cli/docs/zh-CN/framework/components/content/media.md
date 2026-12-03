# Media

## 交互预览

The figure shows the Docs SDK app icon and its caption.

## 用法和源码

| 宿主       | 导入路径                          |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Media } from "@docs-sdk-dev/solid/content"

export function AppIcon() {
  return <Media.Root>
    <Media.Image src="/favicon.ico" alt="Docs SDK app icon" width={64} height={64} />
    <Media.Caption>The Docs SDK app icon.</Media.Caption>
  </Media.Root>
}
```

## 部件结构

`Root` 是 figure，`Caption` 是 figcaption。`Image`、`Audio`、`Video` 渲染对应的原生元素。

## 状态、样式和可访问性

用于传达信息的图片应配有表达关键信息的 `alt`。音频和视频应启用控件并提供可见的文字稿链接。有字幕时可添加字幕轨。

## 渲染与投影

React 组件或 Next.js 服务端组件可直接使用静态入口。需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 编写 `<Audio>` 和 `<Video>` 时，可以提供字面量媒体地址和文字稿地址，供 Markdown 消费者读取。

## API 参考

[React 内容 API 声明](../../../reference/api/react-content.md)
