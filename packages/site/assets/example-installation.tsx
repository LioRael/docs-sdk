import type { ExampleSetup } from "@docs-sdk-dev/core"
import { PackageInstall } from "@docs-sdk-dev/solid/content"
import { CopyCodeIcon } from "@docs-sdk-dev/solid/internal/copy-icon"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import { TabsIndicator } from "@ui-sdk/solid/tabs"

type Manager = keyof ExampleSetup["installCommands"]
const managers = [
  { value: "npm", label: "npm" },
  { value: "pnpm", label: "pnpm" },
  { value: "yarn", label: "Yarn" },
  { value: "bun", label: "Bun" },
] as const

export function ExampleInstallation(props: {
  setup: ExampleSetup
  manager?: string
  title: string
  anchor?: string
  linkHeading?: boolean
  labels: { copyCode: string; copied: string; copyFailed: string }
  available?(manager: Manager): boolean
  select?(manager: Manager): void
}) {
  return (
    <>
      <h2 id={props.anchor}>
        {props.anchor ? (
          <a
            href={props.linkHeading === false ? undefined : anchorHref(props.anchor)}
            data-docs-heading-anchor={anchorHref(props.anchor)}
          >
            {props.title}
          </a>
        ) : (
          props.title
        )}
      </h2>
      <PackageInstall.Root
        class="docs-tabs"
        data-docs-code-tabs=""
        data-docs-package-install=""
        activation="automatic"
        value={managers.find(({ value }) => value === props.manager)?.value ?? "npm"}
        onValueChange={(value, details) => {
          const manager = managers.find((manager) => manager.value === value)
          if (manager) props.select?.(manager.value)
          else details.cancel()
        }}
      >
        <PackageInstall.List aria-label={props.title}>
          {managers.map(({ value, label }) => (
            <PackageInstall.Trigger value={value} disabled={props.available?.(value) === false}>
              {label}
            </PackageInstall.Trigger>
          ))}
          <TabsIndicator />
        </PackageInstall.List>
        {managers.map(({ value }) => (
          <PackageInstall.Panel value={value}>
            <PackageInstall.Command value={props.setup.installCommands[value]} />
            <CopyCodeIcon
              text={props.setup.installCommands[value]}
              label={props.labels.copyCode}
              copied={props.labels.copied}
              failed={props.labels.copyFailed}
            />
          </PackageInstall.Panel>
        ))}
      </PackageInstall.Root>
    </>
  )
}
