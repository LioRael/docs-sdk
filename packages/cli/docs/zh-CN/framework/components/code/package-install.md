# Package Install

* **npm**

  ```sh title="npm"
  npm install @docs-sdk-dev/core
  ```

* **pnpm**

  ```sh title="pnpm"
  pnpm add @docs-sdk-dev/core
  ```

* **Yarn**

  ```sh title="Yarn"
  yarn add @docs-sdk-dev/core
  ```

* **Bun**

  ```sh title="Bun"
  bun add @docs-sdk-dev/core
  ```

本站的编写组件会跨页面记住所选包管理器。要分享某种管理器的命令，先选中它，再复制页面 URL。

## 交互预览

Choose npm or Bun and copy the exact install command for that manager.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/content`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { PackageInstall } from "@docs-sdk-dev/solid/content"

export function Install() {
  return <PackageInstall.Root defaultValue="bun">
    <PackageInstall.List aria-label="Package manager">
      <PackageInstall.Trigger value="bun">Bun</PackageInstall.Trigger>
    </PackageInstall.List>
    <PackageInstall.Panel value="bun">
      <PackageInstall.Command value="bun add @docs-sdk-dev/core" />
      <PackageInstall.CopyTrigger value="bun add @docs-sdk-dev/core">Copy Bun command</PackageInstall.CopyTrigger>
    </PackageInstall.Panel>
  </PackageInstall.Root>
}
```

## 部件结构

`Root`、`List`、`Trigger`、`Panel` 为选项卡部件。`Command` 渲染字面量命令。`CopyTrigger` 接收同一个值，也可以接收剪贴板写入器。

## 状态、样式和可访问性

宿主控制管理器选择时，给原生分组传入 `value` 和 `onValueChange`。给复制控件设置具体标签，让辅助技术能辨别将复制哪条命令。

## 渲染与投影

编写的 `<PackageInstall>` 接受已发布包的字面量，并通过 Context 驱动选择。原生部件允许应用自行决定命令文本。在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。

## API 参考

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)
