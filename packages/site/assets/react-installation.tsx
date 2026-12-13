/** @jsxImportSource react */
import { PackageInstall } from "@docs-sdk-dev/react/content/client"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import type { ExampleSetup } from "@docs-sdk-dev/core"
import type { Labels } from "@docs-sdk-dev/web/labels"

export function ReactInstallation({
  setup,
  labels,
  anchor,
  manager,
  linkHeading,
  available,
  select,
}: {
  setup: ExampleSetup
  labels: Pick<Labels, "copyCode" | "copied" | "copyFailed" | "exampleSetup">
  anchor?: string
  manager?: string
  linkHeading?: boolean
  available?(name: string): boolean
  select?(value: string): void
}) {
  const names = ["npm", "pnpm", "yarn", "bun"] as const
  return (
    <>
      <h2 id={anchor}>
        {anchor ? (
          <a
            data-docs-heading-anchor={anchorHref(anchor)}
            href={linkHeading ? anchorHref(anchor) : undefined}
          >
            {labels.exampleSetup}
          </a>
        ) : (
          labels.exampleSetup
        )}
      </h2>
      <PackageInstall.Root
        activation="automatic"
        value={names.find((name) => name === manager) ?? "npm"}
        onValueChange={(value, details) => {
          if (!value || available?.(value) === false) details.cancel()
          else select?.(value)
        }}
      >
        <PackageInstall.List aria-label={labels.exampleSetup}>
          {names.map((name) => (
            <PackageInstall.Trigger key={name} value={name} disabled={available?.(name) === false}>
              {name === "yarn" ? "Yarn" : name === "bun" ? "Bun" : name}
            </PackageInstall.Trigger>
          ))}
        </PackageInstall.List>
        {names.map((name) => (
          <PackageInstall.Panel key={name} value={name}>
            <PackageInstall.Command value={setup.installCommands[name]} />
            <PackageInstall.CopyTrigger
              value={setup.installCommands[name]}
              label={labels.copyCode}
              copied={labels.copied}
              failed={labels.copyFailed}
            />
          </PackageInstall.Panel>
        ))}
      </PackageInstall.Root>
    </>
  )
}
