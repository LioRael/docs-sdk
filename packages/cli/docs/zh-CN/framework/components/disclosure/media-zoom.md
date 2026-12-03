# Media Zoom

## 交互预览

The labelled preview opens a larger view of the Docs SDK app icon.

## 用法和源码

| 宿主       | 导入路径                                      |
| -------- | ----------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/interactive` |
| React 19 | `@docs-sdk-dev/react/content/client`      |

```tsx
import { MediaZoom } from "@docs-sdk-dev/solid/content/interactive"

export function Zoom() {
  return <MediaZoom.Root>
    <MediaZoom.Trigger>Enlarge app icon</MediaZoom.Trigger>
    <MediaZoom.Preview>
      <MediaZoom.Title>Docs SDK app icon</MediaZoom.Title>
      <img src="/favicon.ico" alt="Docs SDK app icon" />
      <MediaZoom.Close>Close</MediaZoom.Close>
    </MediaZoom.Preview>
  </MediaZoom.Root>
}
```

## 部件结构

`Root` 是对话框，`Trigger` 将其打开，`Preview` 渲染内容，`Title` 命名，`Close` 负责关闭。`createMediaZoomBehavior` 创建对话框控制器。

## 状态、样式和可访问性

预览中保留标题和关闭控件。按 Escape 关闭后，焦点返回触发器。在小视口限制预览尺寸。缩放仅改变媒体在对话框中的呈现方式。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 在文档正文中保留原始图片、图注或文字稿。

## API 参考

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)
