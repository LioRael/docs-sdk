---
dimensions: { locale: en }
description: "Compose semantic content, code samples and interactive examples in a custom Solid, React or Next.js view."
---

# Compose content primitives

Use published content for the document body. Compose primitives when a custom layout, renderer, or native page needs to place elements around that content.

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

Other parts include `TypeTable`, `Steps`, `Cards`, `FileList`, `Media` and `Reference.Link`. Build a native disclosure with `FileList.Branch` and `FileList.Label`.

## Control interaction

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

For content that must expose every panel without JavaScript, use authored MDX tabs or supply your own static list before enhancing it. Authored accordion groups use native disclosures before enhancement, so their content is still available without JavaScript. Both hosts open an enhanced accordion when the reader follows a fragment link into it.

`CodeBlock` accepts a host-owned `createCodeBlockBehavior` and provides code, line, collapse and copy parts. `FileTree`, `MediaZoom`, `ReferencePreview`, `ContentTabs` and `Accordion` expose UI SDK parts for keyboard, focus and controlled state. Give triggers and controls a visible label or an accessible name. Keep a real `Reference.Link` next to a preview so readers can still navigate to the source.

Use `createReferenceBehavior` to resolve a reference against the current Reader and the host's permission check. In React, `useReferencePreview` can subscribe to your own abortable preview loader. `usePlaygroundBehavior` subscribes to the shared example control store with `values`, `set` and `reset`. `useApiRequestBehavior` accepts the same transport and abort signal as the shared request behavior. The host selects the endpoint and authorizes its transport. Request credentials stay in the interactive form and are omitted from published content.
