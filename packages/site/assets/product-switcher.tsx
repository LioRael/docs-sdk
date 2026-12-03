import { render } from "@solidjs/web"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/solid/menu"
import { For } from "solid-js"
import { scoped, watchPackageManager } from "./package-manager.ts"

export function mountProducts(signal: AbortSignal) {
  const fallback = document.querySelector<HTMLDetailsElement>("[data-docs-products-fallback]")
  if (!fallback || signal.aborted) return
  const summary = fallback.querySelector("summary")
  const label = summary?.getAttribute("aria-label")
  const title = summary?.textContent?.trim()
  if (!label || !title) return
  const options = Array.from(fallback.querySelectorAll("a"), (link) => ({
    id: link.dataset.docsProduct!,
    title: link.querySelector("strong")?.textContent,
    description: link.querySelector("small")?.textContent,
    selected: link.hasAttribute("aria-current"),
    href: link.getAttribute("href")!,
  }))
  const resume = document.querySelector<HTMLAnchorElement>("[data-docs-resume-product]")
  if (resume && scoped) {
    const original = resume.getAttribute("href")!
    const update = () => {
      const remembered = scoped?.current()?.state.persisted.product
      const destination =
        remembered === options[0]?.id ? undefined : options.find(({ id }) => id === remembered)
      resume.setAttribute("href", destination?.href ?? original)
    }
    update()
    watchPackageManager(update, signal)
  }
  const mount = document.createElement("div")
  fallback.after(mount)
  const focus = document.activeElement === summary
  const dispose = render(
    () => (
      <Menu defaultOpen={fallback.open}>
        <MenuTrigger class="docs-product-trigger" aria-label={label}>
          {title}
          <span class="docs-product-chevron" aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="start" sideOffset={8} class="docs-product-menu" aria-label={label}>
          <For each={options}>
            {(option) => (
              <MenuItem
                value={option.id}
                label={option.title ?? undefined}
                class="docs-product-option"
                onSelect={() => scoped?.choose("product", option.id)}
                render={(props) => (
                  <a
                    {...props}
                    href={option.href}
                    aria-current={option.selected ? "true" : undefined}
                  />
                )}
              >
                <strong>{option.title}</strong>
                {option.description && <small>{option.description}</small>}
              </MenuItem>
            )}
          </For>
        </MenuContent>
      </Menu>
    ),
    mount,
  )
  fallback.hidden = true
  if (focus) mount.querySelector<HTMLElement>(".docs-product-trigger")?.focus()
  signal.addEventListener(
    "abort",
    () => {
      dispose()
      mount.remove()
      fallback.hidden = false
      fallback.open = false
    },
    { once: true },
  )
}
