/** @jsxImportSource react */
"use client"

import { PackageInstall } from "@docs-sdk-dev/react/content/client"

export default function InstallExample() {
  return (
    <PackageInstall.Root defaultValue="npm">
      <PackageInstall.List aria-label="Package manager">
        <PackageInstall.Trigger value="npm">npm</PackageInstall.Trigger>
        <PackageInstall.Trigger value="bun">Bun</PackageInstall.Trigger>
      </PackageInstall.List>
      <PackageInstall.Panel value="npm">
        <PackageInstall.Command value="npm install @docs-sdk-dev/core" />
        <PackageInstall.CopyTrigger
          value="npm install @docs-sdk-dev/core"
          label="Copy npm command"
        />
      </PackageInstall.Panel>
      <PackageInstall.Panel value="bun">
        <PackageInstall.Command value="bun add @docs-sdk-dev/core" />
        <PackageInstall.CopyTrigger value="bun add @docs-sdk-dev/core" label="Copy Bun command" />
      </PackageInstall.Panel>
    </PackageInstall.Root>
  )
}
