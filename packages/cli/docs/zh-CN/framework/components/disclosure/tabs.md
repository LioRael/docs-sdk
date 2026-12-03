# Tabs

## 交互预览

Reader and Author select different documentation instructions. The status shows the selected value.

## 用法和源码

| 宿主       | 导入路径                                  |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/choices` |
| React 19 | `@docs-sdk-dev/react/content/client`  |

* **Solid**

  ```tsx
  import { ContentTabs } from "@docs-sdk-dev/solid/content/choices"

  export function Instructions() {
    return <ContentTabs.Root defaultValue="reader" activation="manual">
      <ContentTabs.List aria-label="Documentation role">
        <ContentTabs.Trigger value="reader">Reader</ContentTabs.Trigger>
        <ContentTabs.Trigger value="author">Author</ContentTabs.Trigger>
      </ContentTabs.List>
      <ContentTabs.Panel value="reader">Browse the published guide.</ContentTabs.Panel>
      <ContentTabs.Panel value="author">Edit a source page and rebuild.</ContentTabs.Panel>
    </ContentTabs.Root>
  }
  ```

* **React**

  从 `@docs-sdk-dev/react/content/client` 导入 `ContentTabs`。相同部件按同样顺序组合。用 React state 时，Solid 调用 signal 的位置传 `value={value}`。

* **Next.js**

  在客户端组件使用 React 入口，并从可序列化默认值初始化。如果框架偏好由发布端管理，可用编写的 Context 选项卡。

## 部件结构

`ContentTabs.Root` 管理当前选择。`List` 为各 `Trigger` 部件及标签分组。`Panel` 与对应触发器共用 `value`。外部控制器可用 `createContentTabsBehavior`。

## 状态、样式和可访问性

用 `defaultValue` 设置初始选择，受控选择则传 `value` 和 `onValueChange(value, details)`。方向键移动焦点，手动激活模式下按 Enter 或空格选择。为列表提供可访问名称，并通过状态属性让选中项明显可辨。

## 渲染与投影

编写的 `<Tabs context="framework">` 将获准控件绑定到同一阅读偏好。渲染器会在增强前保留可移植面板，并可揭示包含文章目标锚点的面板。原生部件遵循 UI SDK 的挂载和激活选项。在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。

## API 参考

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)。[选择行为](../../behaviors/content.md#createchoicebehavior)。
