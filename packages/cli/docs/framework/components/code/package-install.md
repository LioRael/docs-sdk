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

The authored control remembers the package manager across pages on this site. To share specific commands, select a manager and copy the page URL.

## Interactive preview

Choose npm or Bun and copy the exact install command for that manager.

## Usage and source code

```tsx
import { PackageInstall } from "@docs-sdk-dev/solid/content"

export function Install() {
  return (
    <PackageInstall.Root defaultValue="bun">
      <PackageInstall.List aria-label="Package manager">
        <PackageInstall.Trigger value="bun">Bun</PackageInstall.Trigger>
      </PackageInstall.List>
      <PackageInstall.Panel value="bun">
        <PackageInstall.Command value="bun add @docs-sdk-dev/core" />
        <PackageInstall.CopyTrigger value="bun add @docs-sdk-dev/core">
          Copy Bun command
        </PackageInstall.CopyTrigger>
      </PackageInstall.Panel>
    </PackageInstall.Root>
  )
}
```

## Anatomy

`Root`, `List`, `Trigger` and `Panel` are tab parts. `Command` renders a command literal. `CopyTrigger` accepts that same value and an optional clipboard writer.

## State, styling and accessibility

A native group takes `value` and `onValueChange` when the host owns manager selection. Keep copy labels specific so assistive technologies can identify which command the action copies.

## Rendering and projection

Use an authored `<PackageInstall>` for literal published packages and Context-driven selection. Native parts let your application choose its command strings.

## API reference

[`@docs-sdk-dev/solid/content`](../../../reference/api/solid-content.md)
