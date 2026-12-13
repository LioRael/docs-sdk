import { createElement as h, Fragment, type ReactNode } from "react"
import { DocsError } from "@docs-sdk-dev/core"
import type { ChromeRegion, ChromeItem } from "@docs-sdk-dev/core/theme"
import type { planNavigationChrome } from "@docs-sdk-dev/web/navigation"
import type { ThemeNavigationOptions } from "@docs-sdk-dev/web/theme"
import { NavigationTree, navigationIcon, type DocsLink } from "./navigation.js"
import type { ReactDocsTheme, ThemeRegionProps } from "./theme.js"

export function navigationChrome(
  plan: ReturnType<typeof planNavigationChrome>,
  region: Omit<ThemeRegionProps, "children">,
  theme: ReactDocsTheme,
  Link: DocsLink,
  icon: ((name: string) => ReactNode) | undefined,
  reading: Readonly<Record<string, unknown>>,
  actions: Readonly<Record<"search" | "repository" | "quickstart", ReactNode>>,
) {
  const navigationView = (name: string, options: ThemeNavigationOptions = {}) => {
    const state = plan.viewState(name, options.depth)
    if (!state?.nodes.length) return null
    const label = options.label ?? region.labels?.primaryNavigation ?? name
    if (!options.presentation || options.presentation === "tree")
      return h(NavigationTree, { state, icon, label, link: Link, inline: true })
    const links = plan.links(state)
    if (!links.length) return null
    const content = h(
      "nav",
      {
        "aria-label": label,
        className:
          options.presentation === "picker"
            ? "docs-header-menu-panel docs-control-menu"
            : undefined,
      },
      links.map(({ node, route, active }) =>
        h(Link, {
          key: node.id,
          href: route,
          "aria-current": active ? "page" : undefined,
          children: h(Fragment, null, navigationIcon(node.icon, icon), node.title),
        }),
      ),
    )
    if (options.presentation === "links") return content
    return h(
      "details",
      { className: "docs-header-menu", "data-docs-header-menu": "" },
      h(
        "summary",
        { className: "docs-header-menu-trigger", "aria-label": label },
        links.find(({ active }) => active)?.node.title ?? label,
      ),
      content,
    )
  }
  const render = (item: ChromeItem, mobile: boolean): ReactNode => {
    if ("href" in item)
      return h(Link, {
        href: item.href,
        "aria-current": item.href === region.document.route ? "page" : undefined,
        children: h(Fragment, null, navigationIcon(item.icon, icon), item.label),
      })
    if ("action" in item) {
      const { action } = item
      if (action === "search" || action === "repository" || action === "quickstart")
        return actions[action]
      return render({ component: action }, mobile)
    }
    if ("component" in item) {
      const component = theme.chromeComponents?.[item.component]
      if (!component || !Object.hasOwn(theme.chromeComponents!, item.component))
        throw new DocsError("DOCS_SITE_INVALID", "Unknown chrome component " + item.component)
      return h(component, { ...region, navigationView, children: null })
    }
    if ("view" in item)
      return navigationView(item.view, {
        depth: item.depth,
        label: item.label,
        presentation:
          item.presentation === "tree"
            ? "tree"
            : item.presentation === "picker" || item.presentation === "brand"
              ? "picker"
              : "links",
      })
    return region.dimensionControls?.(mobile ? "drawer" : "header", item.dimension, {
      label: item.label,
      showSingle: item.showSingle ?? false,
      presentation: !item.presentation || item.presentation === "picker" ? "picker" : "links",
    })
  }
  const compose = (name: ChromeRegion, mobile = false) => {
    const items = plan.composition[name]
    if (!items?.length) return null
    return h(
      "div",
      {
        className: "docs-composition",
        "data-region": name,
        "data-docs-nav":
          mobile || name === "article" || name === "outline" ? undefined : "chrome-" + name,
      },
      items.map((item, index) =>
        h("div", { key: index, ...plan.attributes(item, reading) }, render(item, mobile)),
      ),
    )
  }
  return { compose, navigationView }
}
