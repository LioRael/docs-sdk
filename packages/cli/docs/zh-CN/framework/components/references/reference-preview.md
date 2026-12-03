# Reference Preview

## 交互预览

The excerpt comes from the published Code Block reader artifact.

## 用法和源码

| 宿主       | 导入路径                                      |
| -------- | ----------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/interactive` |
| React 19 | `@docs-sdk-dev/react/content/client`      |

```tsx
import { ReferencePreview } from "@docs-sdk-dev/solid/content/interactive"
import { Reference } from "@docs-sdk-dev/solid/content"

export function RelatedReference() {
  return <>
    <ReferencePreview.Root>
      <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
      <ReferencePreview.Content>
        <p>Use Code Block for named code, exact-text copy and line selection.</p>
        <ReferencePreview.Close>Close preview</ReferencePreview.Close>
      </ReferencePreview.Content>
    </ReferencePreview.Root>
    <Reference.Link href="/framework/components/code/code-block/">Open Code Block</Reference.Link>
  </>
}
```

真实的解析器可用 [createReferenceBehavior](../../behaviors/content.md#createreferencebehavior) 按需加载文字。上面的交互示例通过发布 Reader 读取摘录。

## 部件结构

`Root`、`Trigger`、`Content` 和 `Close` 都是 UI SDK Popover 部件。React 客户端入口还提供 `ReferencePreview.Inline` 和用于可取消加载器的 `useReferencePreview`。

## 状态、样式和可访问性

打开后在结果附近展示加载、无结果或失败提示。通过键盘聚焦时，预览应保持可读，按 Escape 可以关闭，同时保留到被引用页面的入口。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 Markdown 保留链接和编写的说明。只有请求时才由浏览器获取摘录。

## API 参考

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)
