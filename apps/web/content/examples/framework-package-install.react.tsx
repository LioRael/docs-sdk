/** @jsxImportSource react */
"use client"

import { PackageInstall } from "@docs-sdk-dev/react/content/client"

const commands = [
  ["npm", "npm", "npm install @docs-sdk-dev/core"],
  ["pnpm", "pnpm", "pnpm add @docs-sdk-dev/core"],
  ["yarn", "Yarn", "yarn add @docs-sdk-dev/core"],
  ["bun", "Bun", "bun add @docs-sdk-dev/core"],
] as const

export default function InstallExample() {
  return (
    <PackageInstall.Root defaultValue="npm">
      <PackageInstall.List aria-label="Package manager">
        {commands.map(([manager, label]) => (
          <PackageInstall.Trigger value={manager} key={manager}>
            {label}
          </PackageInstall.Trigger>
        ))}
      </PackageInstall.List>
      {commands.map(([manager, label, command]) => (
        <PackageInstall.Panel value={manager} key={manager} keepMounted>
          <PackageInstall.Command value={command} />
          <PackageInstall.CopyTrigger value={command} label={`Copy ${label} command`} />
        </PackageInstall.Panel>
      ))}
    </PackageInstall.Root>
  )
}
