declare module "virtual:docs-examples" {
  import type { JSX } from "@solidjs/web"
  /** Declared example sources mapped to their on-demand loaders, generated per build. */
  const examples: Record<string, () => Promise<{ default: () => JSX.Element }>>
  export const sources: Record<string, () => Promise<{default: string}>>
  export default examples
}

declare module "virtual:docs-theme" {
  export const localPage: ((input: import("@docs-sdk-dev/site/adapter").SitePageRenderInput) => string) | undefined
  export const localLayout: typeof import("./registry/layout.tsx").default | undefined
  const theme: import("@docs-sdk-dev/solid").SiteTheme
  export default theme
}

declare module "virtual:docs-math" {
  const renderMath: ((tex: string) => string | null) | undefined
  export default renderMath
}

declare module "virtual:docs-theme-client" {
  export const loadThemeClient: undefined | (() => Promise<{ mountTheme: import("@docs-sdk-dev/solid/theme").MountTheme }>)
}

declare module "virtual:docs-components" {
  /** Project component names mapped to their on-demand modules and, for React, Vue or Svelte, a mount runtime; generated per build. */
  type Island = { load: () => Promise<{ default: any }> } & ({ framework?: undefined } | {
    framework: "react" | "vue" | "svelte"
    runtime: () => Promise<{ mount(component: unknown, props: Record<string, unknown>, children: Node[], host: HTMLElement, inline: boolean): (() => void) & { update(props: Record<string, unknown>): void } }>
  })
  const components: Record<string, Island>
  export default components
}
