declare module "virtual:docs-examples" {
  import type { JSX } from "@solidjs/web"
  /** Declared example sources mapped to their on-demand loaders, generated per build. */
  const examples: Record<string, () => Promise<{ default: () => JSX.Element }>>
  export default examples
}

declare module "virtual:docs-theme" {
  const theme: import("@docs-sdk-dev/solid").SiteTheme
  export default theme
}

declare module "virtual:docs-math" {
  const renderMath: ((tex: string) => string | null) | undefined
  export default renderMath
}

declare module "virtual:docs-theme-client" {
  export const loadThemeClient: undefined | (() => Promise<{ mountTheme: import("@docs-sdk-dev/framework-solid/theme").MountTheme }>)
}

declare module "virtual:docs-components" {
  /** Project component names mapped to their on-demand Solid modules, generated per build. */
  const components: Record<string, () => Promise<{ default: (props: Record<string, unknown>) => import("@solidjs/web").JSX.Element }>>
  export default components
}
