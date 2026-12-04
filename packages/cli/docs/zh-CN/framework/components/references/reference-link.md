# Reference Link

## 交互预览

Open the Code Block guide at /framework/components/code/code-block/.

## 用法和源码

```tsx
import { Reference } from "@docs-sdk-dev/solid/content"

export function CodeExampleLink() {
  return (
    <Reference.Link href="/framework/components/code/code-block/">
      Compose a Code Block
    </Reference.Link>
  )
}
```

## 部件结构

`Reference.Link` 提供框架原生的链接元素。使用已解析的 `href` 和清楚的链接文字。宿主没有获准的 URL 时，可以显示不带链接的标签。

## 状态、样式和可访问性

链接保留浏览器导航和修饰键点击行为。即使提供了预览，也在旁边保留链接，尤其在预览获取失败时。

## 渲染与投影

需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 编写内容的目标按标识解析时，应使用语义引用，由发布物解析目的地。

## API 参考

[`@docs-sdk-dev/solid/content`](../../../reference/api/solid-content.md)

[引用行为](../../behaviors/content.md#createreferencebehavior)。
