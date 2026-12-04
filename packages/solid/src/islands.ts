import { createComponent } from "solid-js"
import { render } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"
import {
  mountContentIslands as mount,
  type IslandLoader,
  type IslandOptions,
} from "@docs-sdk-dev/web/islands"

export { activateContentIsland } from "@docs-sdk-dev/web/islands"
export * from "@docs-sdk-dev/web/island-adapter"

export function mountContentIslands(
  root: ParentNode,
  registry: Readonly<Record<string, IslandLoader>>,
  options: IslandOptions,
) {
  return mount(root, registry, options, (host, label, activate) =>
    render(
      () =>
        createComponent(Button, {
          children: label,
          onClick: (event) => activate(event.currentTarget),
        }),
      host,
    ),
  )
}
