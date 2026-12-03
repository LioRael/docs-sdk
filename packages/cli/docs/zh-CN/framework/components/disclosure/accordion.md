# Accordion

## 交互预览

Expand Capture and Publish independently to compare the two phases.

## 用法和源码

| 宿主       | 导入路径                                  |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/choices` |
| React 19 | `@docs-sdk-dev/react/content/client`  |

```tsx
import { Accordion } from "@docs-sdk-dev/solid/content/choices"

export function CaptureDetails() {
  return <Accordion.Root defaultValue={["capture"]} multiple>
    <Accordion.Item value="capture">
      <Accordion.Header><Accordion.Trigger>Capture</Accordion.Trigger></Accordion.Header>
      <Accordion.Panel>Read the source files and declared dependencies.</Accordion.Panel>
    </Accordion.Item>
  </Accordion.Root>
}
```

## 部件结构

`Root` 管理已展开的值。每个 `Item` 包含带 `Trigger` 的 `Header`，后接 `Panel`。`createAccordionBehavior` 提供 UI SDK 控制器。

## 状态、样式和可访问性

受控的展开值为数组，设置 `multiple` 可让多个分支独立展开。使用稳定值和适合文档的标题层级。借助 `render` 自定义触发器时，保留 UI SDK 提供的绑定。用状态属性设置展开样式。

## 渲染与投影

编写的手风琴在增强前使用原生展开控件。读者跟随片段链接进入面板时，增强后的文章会打开该面板。原生部件遵循组合时选择的 UI SDK 挂载和过渡选项。在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。

## API 参考

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)
