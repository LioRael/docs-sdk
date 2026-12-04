---
description: "在自定义 Solid、React 或 Next.js 视图里组合语义内容、代码和交互示例。"
---

# 组合内容基础部件

文档正文应使用已发布的内容。自定义布局、渲染器或原生页面可以用基础部件安排正文周围的元素。

<ContextContent>
<When framework="solid">

```tsx
import { Callout, Heading, Table } from "@docs-sdk-dev/solid/content"

export function SupportTable() {
  return (
    <>
      <Heading.Root depth={2} anchor="support">
        Support
      </Heading.Root>
      <Heading.Anchor anchor="support">Link to support</Heading.Anchor>
      <Callout.Root>
        <Callout.Title>Supported formats</Callout.Title>
        <Callout.Content>Both formats have a text projection.</Callout.Content>
      </Callout.Root>
      <Table.Root>
        <caption>Export formats</caption>
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell scope="col">Format</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          <Table.Row>
            <Table.Cell>Markdown</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>
    </>
  )
}
```

</When>
<When framework="react next">

```tsx react
import { Callout, Heading, Table } from "@docs-sdk-dev/react/content"

export function SupportTable() {
  return (
    <>
      <Heading.Root depth={2} anchor="support">
        Support
      </Heading.Root>
      <Heading.Anchor anchor="support">Link to support</Heading.Anchor>
      <Callout.Root>
        <Callout.Title>Supported formats</Callout.Title>
        <Callout.Content>Both formats have a text projection.</Callout.Content>
      </Callout.Root>
      <Table.Root>
        <caption>Export formats</caption>
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell scope="col">Format</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          <Table.Row>
            <Table.Cell>Markdown</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>
    </>
  )
}
```

</When>
</ContextContent>

还可使用 `TypeTable`、`Steps`、`Cards`、`FileList`、`Media` 和 `Reference.Link`。用 `FileList.Branch` 和 `FileList.Label` 构建原生折叠控件。

## 管理交互 [#control-interaction]

<ContextContent>
<When framework="solid">

```tsx
import { createSignal } from "solid-js"
import { PackageInstall } from "@docs-sdk-dev/solid/content"

export function InstallExample() {
  const [manager, setManager] = createSignal<string | null>("npm")
  return (
    <PackageInstall.Root value={manager()} onValueChange={setManager}>
      <PackageInstall.List aria-label="Package manager">
        <PackageInstall.Trigger value="npm">npm</PackageInstall.Trigger>
        <PackageInstall.Trigger value="bun">Bun</PackageInstall.Trigger>
      </PackageInstall.List>
      <PackageInstall.Panel value="npm">
        <PackageInstall.Command value="npm install example" />
        <PackageInstall.CopyTrigger value="npm install example">
          Copy npm command
        </PackageInstall.CopyTrigger>
      </PackageInstall.Panel>
      <PackageInstall.Panel value="bun">
        <PackageInstall.Command value="bun add example" />
        <PackageInstall.CopyTrigger value="bun add example">
          Copy Bun command
        </PackageInstall.CopyTrigger>
      </PackageInstall.Panel>
    </PackageInstall.Root>
  )
}
```

</When>
<When framework="react next">

```tsx react
"use client"

import { useState } from "react"
import { PackageInstall } from "@docs-sdk-dev/react/content/client"

export function InstallExample() {
  const [manager, setManager] = useState<string | null>("npm")
  return (
    <PackageInstall.Root value={manager} onValueChange={setManager}>
      <PackageInstall.List aria-label="Package manager">
        <PackageInstall.Trigger value="npm">npm</PackageInstall.Trigger>
        <PackageInstall.Trigger value="bun">Bun</PackageInstall.Trigger>
      </PackageInstall.List>
      <PackageInstall.Panel value="npm">
        <PackageInstall.Command value="npm install example" />
        <PackageInstall.CopyTrigger value="npm install example">
          Copy npm command
        </PackageInstall.CopyTrigger>
      </PackageInstall.Panel>
      <PackageInstall.Panel value="bun">
        <PackageInstall.Command value="bun add example" />
        <PackageInstall.CopyTrigger value="bun add example">
          Copy Bun command
        </PackageInstall.CopyTrigger>
      </PackageInstall.Panel>
    </PackageInstall.Root>
  )
}
```

</When>
</ContextContent>

如果希望禁用 JavaScript 时仍可阅读每个面板，使用编写时声明的 MDX 选项卡，或先提供自己的静态列表再增强交互。编写的手风琴组在增强前使用原生展开控件，禁用 JavaScript 时仍可读。读者跟随片段链接跳到手风琴内部时，两种宿主都会打开增强后的面板。

`CodeBlock` 接受宿主提供的 `createCodeBlockBehavior`，并提供代码、行、折叠和复制部件。`FileTree`、`MediaZoom`、`ReferencePreview`、`ContentTabs` 和 `Accordion` 提供 UI SDK 部件的键盘、焦点和受控状态能力。给触发器和控件设置可见标签或可访问名称。在预览旁保留实际的 `Reference.Link`，方便读者直接打开来源。

用 `createReferenceBehavior` 根据当前 Reader 和宿主权限检查解析引用。React 的 `useReferencePreview` 可以订阅自带取消能力的预览加载器。`usePlaygroundBehavior` 使用 `values`、`set` 和 `reset` 订阅共享的示例控件状态。`useApiRequestBehavior` 接受与共享请求行为相同的传输方式和取消信号。宿主负责选择端点并授权传输。请求凭据只留在交互表单中，不会进入发布内容。
