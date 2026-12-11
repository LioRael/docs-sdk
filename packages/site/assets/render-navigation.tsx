import type { JSX } from "@solidjs/web"
import type { NavigationItem, NavigationNode, NavigationPlacement } from "@docs-sdk-dev/reader"
import {
  firstDirectoryRoute as firstRoute,
  type productNavigation,
} from "@docs-sdk-dev/web/navigation"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import { docsChrome } from "@docs-sdk-dev/web/theme"
import {
  NavigationTree,
  navigationIcon,
  navigationWindow,
  type createNavigationBehavior,
} from "@docs-sdk-dev/solid/navigation"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import type { resolvePageState } from "./render-page-state.ts"

type PageState = ReturnType<typeof resolvePageState>

export function createNavigationRenderer({
  navigation,
  outline,
  labels,
  sidebar,
  sidebarView,
  products,
  compact,
  windowed,
  fumadocs,
  uiSdk,
  home,
  icon,
  mobileSwitchers,
  automatic,
}: Pick<PageState, "navigation" | "outline" | "labels"> & {
  sidebar: SitePageRenderInput["site"]["sidebar"]
  sidebarView: ReturnType<typeof createNavigationBehavior> | undefined
  products?: ReturnType<typeof productNavigation>
  compact: boolean
  windowed: boolean
  fumadocs: boolean
  uiSdk: boolean
  home: boolean
  icon?: (name: string) => JSX.Element
  mobileSwitchers: () => JSX.Element
  automatic: boolean
}) {
  const link = (item: NavigationItem) => (
    <a aria-current={item.current ? "page" : undefined} href={item.route}>
      {item.title}
    </a>
  )
  function siblings<T>(
    items: readonly T[],
    active: (item: T) => boolean,
    render: (item: T) => JSX.Element,
    gap = () => <span aria-hidden="true">…</span>,
  ) {
    return navigationWindow(items, active, windowed ? 20 : items.length).map((item) =>
      item === null ? gap() : render(item),
    )
  }
  const links = (items: readonly NavigationItem[], desktop = false) =>
    siblings(
      items,
      (item) => !!item.current,
      (item) => (
        <>
          {link(item)}
          {uiSdk && desktop && !home && item.current && sectionOutline.length > 1 && (
            <ul class="sidebar-contents" data-docs-toc>
              {sectionOutline.map((heading) => (
                <li>
                  <a href={anchorHref(heading.anchor)} hidden={heading.hidden}>
                    {heading.text}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </>
      ),
    )
  const sectionOutline = outline.filter((item) => item.level === 1)
  const activeNode = (node: NavigationNode) => node.active
  const indexPage = (node: NavigationNode) =>
    node.items.find((item) => item.entity === `document:${node.scope}/index`)
  const groupLabel = (node: NavigationNode, index: NavigationItem | undefined) => (
    <p>
      {index ? (
        <a
          data-docs-group-link
          href={index.route}
          aria-current={index.current ? "page" : undefined}
        >
          {node.label}
        </a>
      ) : (
        node.label
      )}
    </p>
  )
  const folder = (node: NavigationNode, desktop: boolean): JSX.Element => {
    const index = uiSdk ? indexPage(node) : undefined
    if (index && (!compact || node.active))
      return (
        <div class="nav-group nav-index-group" data-docs-nav-key={node.scope}>
          {groupLabel(node, index)}
          {links(
            node.items.filter((item) => item !== index),
            desktop,
          )}
          {siblings(node.children, activeNode, (child) => folder(child, desktop))}
        </div>
      )
    if (compact && !node.active)
      return (
        <div class="nav-folder" data-docs-nav-key={node.scope} data-collapsed>
          <a data-docs-group-link={index ? "" : undefined} href={index?.route ?? firstRoute(node)}>
            {node.label}
          </a>
        </div>
      )
    return (
      <details
        class="nav-folder"
        data-docs-nav-key={node.scope}
        data-docs-nav-active={node.active ? "" : undefined}
        open={node.active || undefined}
      >
        <summary>{node.label}</summary>
        {links(node.items, desktop)}
        {siblings(node.children, activeNode, (child) => folder(child, desktop))}
      </details>
    )
  }
  const activeSection = navigation.sections.find(activeNode)
  const scopedRail = fumadocs && sidebar !== "all" && navigation.sections.length > 1
  const railSections = scopedRail && activeSection ? [activeSection] : navigation.sections
  const scopedUiSidebar = uiSdk && sidebar === undefined
  const sidebarSections = scopedUiSidebar && activeSection ? [activeSection] : railSections
  const productSections = (placement: "header" | "drawer" | "sidebar" | "drawer-vertical") => {
    const vertical = placement === "sidebar" || placement === "drawer-vertical"
    if (!products || (vertical && !products.sections.length)) return
    return (
      <nav
        aria-label={labels.documentationSections}
        class={
          vertical
            ? "docs-sidebar-sections"
            : placement === "drawer"
              ? "docs-mobile-sections"
              : "docs-product-sections"
        }
        data-docs-nav={placement === "sidebar" ? "sidebar-sections" : undefined}
        {...(placement === "header" ? docsChrome.primaryNavigation : {})}
      >
        {placement === "drawer" && <p class="docs-mobile-menu-label">{labels.menu}</p>}
        {products.sections.map((section) => (
          <a
            href={section.route}
            aria-current={section.id === products.section?.id ? "true" : undefined}
          >
            {navigationIcon(section.icon, icon)}
            {section.title}
          </a>
        ))}
      </nav>
    )
  }
  const productGroups: {
    id: string
    heading?: NavigationPlacement
    nodes: NavigationPlacement[]
  }[] = []
  for (const node of products?.state.nodes ?? []) {
    if (node.children) {
      productGroups.push({ id: node.id, heading: node, nodes: node.children })
      continue
    }
    const previous = productGroups.at(-1)
    if (previous && !previous.heading) previous.nodes.push(node)
    else productGroups.push({ id: node.id, nodes: [node] })
  }
  const groups = (desktop: boolean, verticalSections = false) =>
    products ? (
      <div class="nav-groups" data-docs-nav={desktop ? "sidebar" : "mobile-sidebar"}>
        {!desktop && productSections("drawer")}
        {!desktop && mobileSwitchers()}
        {!desktop && verticalSections && productSections("drawer-vertical")}
        {productGroups.map(({ id, heading, nodes }) => (
          <div class="nav-group" data-docs-nav-key={id}>
            {heading && (
              <p>
                {navigationIcon(heading.icon, icon)}
                {heading.title}
              </p>
            )}
            <NavigationTree
              state={{ ...products.state, nodes }}
              icon={icon}
              windowSize={windowed ? 20 : undefined}
            />
          </div>
        ))}
      </div>
    ) : sidebarView ? (
      <div class="nav-groups" data-docs-nav={desktop ? "sidebar" : "mobile-sidebar"}>
        {!desktop && mobileSwitchers()}
        <NavigationTree state={sidebarView} icon={icon} windowSize={windowed ? 20 : undefined} />
      </div>
    ) : !automatic ? (
      !desktop && mobileSwitchers()
    ) : (
      <div class="nav-groups" data-docs-nav={desktop ? "sidebar" : "mobile-sidebar"}>
        {!desktop && mobileSwitchers()}
        {scopedUiSidebar && !desktop && navigation.sections.length > 1 && (
          <div class="nav-group">
            <p>{labels.primaryNavigation}</p>
            {navigation.sections.map((section) => (
              <a href={firstRoute(section)} aria-current={section.active ? "true" : undefined}>
                {section.label}
              </a>
            ))}
          </div>
        )}
        {siblings(sidebarSections, activeNode, (section) => {
          const index = uiSdk ? indexPage(section) : undefined
          if (compact && !section.active)
            return (
              <div class="nav-group" data-docs-nav-key={section.scope} data-collapsed>
                <p>
                  <a
                    data-docs-group-link={index ? "" : undefined}
                    href={index?.route ?? firstRoute(section)}
                  >
                    {section.label}
                  </a>
                </p>
              </div>
            )
          return (
            <div class="nav-group" data-docs-nav-key={section.scope}>
              {!(scopedRail && activeSection) && groupLabel(section, index)}
              {links(
                index ? section.items.filter((item) => item !== index) : section.items,
                desktop,
              )}
              {siblings(section.children, activeNode, (child) => folder(child, desktop))}
            </div>
          )
        })}
      </div>
    )
  const railGap = () => <li aria-hidden="true">…</li>
  function railItems(node: NavigationNode, depth: number): JSX.Element[] {
    const indent = { "--sidebar-item-indent": `${8 + 12 * depth}px` }
    return [
      ...siblings(
        node.items,
        (item) => !!item.current,
        (item) => (
          <li data-docs-nav-key={item.route} style={indent}>
            {link(item)}
          </li>
        ),
        railGap,
      ),
      ...siblings(
        node.children,
        activeNode,
        (child) => (
          <li data-docs-nav-key={child.scope} style={indent}>
            {compact && !child.active ? (
              <a href={firstRoute(child)}>{child.label}</a>
            ) : (
              <details
                class="sidebar-folder"
                data-docs-nav-active={child.active ? "" : undefined}
                open={child.active || undefined}
              >
                <summary>{child.label}</summary>
                <ul>{railItems(child, depth + 1)}</ul>
              </details>
            )}
          </li>
        ),
        railGap,
      ),
    ]
  }
  const navigationTree = (scoped: boolean) =>
    sidebarView ? (
      <NavigationTree state={sidebarView} icon={icon} windowSize={windowed ? 20 : undefined} />
    ) : (
      <ul>
        {scoped && activeSection
          ? railItems(activeSection, 0)
          : siblings(
              navigation.sections,
              activeNode,
              (section) => (
                <li data-docs-nav-key={section.scope}>
                  {compact && !section.active ? (
                    <a href={firstRoute(section)}>{section.label}</a>
                  ) : (
                    <>
                      <span class="sidebar-group">{section.label}</span>
                      <ul>{railItems(section, 1)}</ul>
                    </>
                  )}
                </li>
              ),
              railGap,
            )}
      </ul>
    )
  const railNavigation = (className?: string) => (
    <nav
      class={className}
      data-docs-nav={className ? "sidebar" : "mobile-sidebar"}
      aria-label={labels.documentationNavigation}
    >
      {navigationTree(scopedRail)}
    </nav>
  )
  return {
    groups,
    railNavigation,
    navigationTree,
    productSections,
    scopedRail,
    siblings,
    activeNode,
    activeSection,
  }
}
