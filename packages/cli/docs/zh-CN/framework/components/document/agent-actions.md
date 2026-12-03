# Agent Actions

## 交互预览

The document action resolves Code Block and denies an unlisted route.

## 用法和源码

| 宿主       | 导入路径                         |
| -------- | ---------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/agent`  |
| React 19 | `@docs-sdk-dev/react/client` |

```ts
import { createDocumentNavigationActions } from "@docs-sdk-dev/solid/agent"

export const navigation = createDocumentNavigationActions(
  () => [{ href: "/framework/hosts/", label: "Choose a Web host", kind: "document" }],
  href => { location.href = href },
)
```

## 部件结构

`createDocsAgent` 接受上下文 getter 和操作权限检查。`createDocumentNavigationActions` 对当前获准目标公开 `list` 和 `open`。`createPlaygroundActions` 跟踪已挂载控件的注册信息，并逐项判断权限。

## 状态、样式和可访问性

根据当前宿主作用域筛选目标，每次操作均保留权限检查。目标缺失或被拒绝时，返回不可用。保留普通读者可操作的控件，Agent 使用同一套具名界面部件和授权策略。

## 渲染与投影

在 Next.js 客户端组件中创建浏览器端接口，并向当前受信任宿主核对权限。编写及修改源文件的操作使用各自的授权边界。

## API 参考

[Agent Bridge](https://ui-sdk.dev/docs/agents)。[Framework 宿主边界](../../hosts.md)。
