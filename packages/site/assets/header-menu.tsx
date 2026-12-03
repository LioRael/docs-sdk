import { For } from "solid-js"
import { render } from "@solidjs/web"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@ui-sdk/solid/navigation-menu"

export function mountHeaderMenus(signal: AbortSignal) {
  if (signal.aborted) return
  for (const fallback of document.querySelectorAll<HTMLDetailsElement>(
    "details[data-docs-header-menu]",
  )) {
    const summary = fallback.querySelector("summary")
    const label = summary?.getAttribute("aria-label")
    const title = summary?.textContent.trim()
    if (!label || !title) continue

    const options = Array.from(fallback.querySelectorAll("a[href]"), (link) => ({
      href: link.getAttribute("href")!,
      lang: link.getAttribute("lang") ?? undefined,
      hreflang: link.getAttribute("hreflang") ?? undefined,
      current: link.hasAttribute("aria-current"),
      title: link.querySelector("strong")?.textContent,
      description: link.querySelector("small")?.textContent,
      text: link.textContent.trim(),
    }))
    const inDrawer = fallback.dataset.docsHeaderMenu === "drawer"
    const focused = fallback.contains(document.activeElement)
    const container = document.createElement("div")
    fallback.after(container)
    const dispose = render(
      () => (
        <NavigationMenu
          aria-label={label}
          defaultValue={fallback.open ? "links" : null}
          openOnHover={!inDrawer}
        >
          <NavigationMenuList class="docs-header-menu-list">
            <NavigationMenuItem value="links">
              <NavigationMenuTrigger class="docs-header-menu-trigger" aria-label={label}>
                {title}
              </NavigationMenuTrigger>
              <NavigationMenuContent
                align="start"
                alignOffset={inDrawer ? 0 : -12}
                sideOffset={6}
                class="docs-header-menu-panel"
              >
                <ul class="docs-header-menu-list">
                  <For each={options}>
                    {(option) => (
                      <li>
                        <NavigationMenuLink
                          class="docs-header-menu-link"
                          href={option.href}
                          lang={option.lang}
                          hreflang={option.hreflang}
                          current={option.current}
                        >
                          {option.title ? <strong>{option.title}</strong> : option.text}
                          {option.description && <small>{option.description}</small>}
                        </NavigationMenuLink>
                      </li>
                    )}
                  </For>
                </ul>
              </NavigationMenuContent>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
      ),
      container,
    )
    fallback.hidden = true
    if (focused) container.querySelector<HTMLElement>(".docs-header-menu-trigger")?.focus()
    signal.addEventListener(
      "abort",
      () => {
        dispose()
        container.remove()
        fallback.hidden = false
        fallback.open = false
      },
      { once: true },
    )
  }
}
