declare module "virtual:docs-examples" {
  import type { JSX } from "@solidjs/web"
  /** Declared example sources mapped to their on-demand loaders, generated per build. */
  const examples: Record<string, () => Promise<{ default: () => JSX.Element }>>
  export const sources: Record<string, () => Promise<{ default: string }>>
  export default examples
}

declare module "virtual:docs-theme" {
  export const localPage:
    ((input: import("@docs-sdk-dev/site/adapter").SitePageRenderInput) => string) | undefined
  export const localLayout: typeof import("./registry/layout.tsx").default | undefined
  const theme: import("@docs-sdk-dev/solid/theme").SolidDocsTheme
  export default theme
}

declare module "virtual:docs-math" {
  const renderMath: ((tex: string) => string | null) | undefined
  export default renderMath
}

declare module "virtual:docs-theme-client" {
  export const themeClientOnReading: boolean
  export const themePluginClients: readonly [
    string,
    () => Promise<import("@docs-sdk-dev/site/theme-plugins").SiteThemePluginClient>,
  ][]
  export const loadThemeClient:
    | undefined
    | (() => Promise<{
        mountTheme?: import("@docs-sdk-dev/solid/theme").MountTheme
        islandLoaders?: Readonly<Record<string, import("@docs-sdk-dev/web/islands").IslandLoader>>
      }>)
}

declare module "virtual:docs-native-pages" {
  import type { NativeContent, NativePageProps } from "@docs-sdk-dev/solid"
  import type { DocsLayoutProps } from "@docs-sdk-dev/solid/theme"
  import type { JSX } from "@solidjs/web"
  const entries: Record<
    string,
    {
      key: string
      page: {
        default: (props: NativePageProps) => JSX.Element
        body?: NativeContent
        Layout?: (props: DocsLayoutProps) => JSX.Element
      }
    }
  >
  export default entries
}

declare module "virtual:docs-native-client" {
  const load: ((source: string) => Promise<typeof import("./native-client.tsx")>) | undefined
  export default load
}

declare module "virtual:docs-native-renderer" {
  export const nativePage: typeof import("./native-view.tsx").nativePage
  export const renderNativeView: typeof import("./native-view.tsx").renderNativeView
}

declare module "virtual:docs-native-loaders" {
  import type { NativeContent, NativePageProps } from "@docs-sdk-dev/solid"
  import type { JSX } from "@solidjs/web"
  const loaders: Record<
    string,
    () => Promise<{ default: (props: NativePageProps) => JSX.Element; body?: NativeContent }>
  >
  export default loaders
}

declare module "virtual:docs-components" {
  /** Project component names mapped to their on-demand modules and, for React, Vue or Svelte, a mount runtime; generated per build. */
  type Island = { load: () => Promise<{ default: any }> } & (
    | { framework?: undefined }
    | {
        framework: "react" | "vue" | "svelte"
        runtime: () => Promise<{
          mount(
            component: unknown,
            props: Record<string, unknown>,
            children: Node[],
            host: HTMLElement,
            inline: boolean,
          ): (() => void) & { update(props: Record<string, unknown>): void }
        }>
      }
  )
  const components: Record<string, Island>
  export default components
}

declare module "virtual:docs-persistence" {
  import type { PersistenceAdapter, PersistenceMigration } from "@docs-sdk-dev/reader"
  export const loadPersistenceModules:
    | undefined
    | (() => Promise<{
        adapters: readonly PersistenceAdapter[]
        migrations: Readonly<Record<string, PersistenceMigration>>
      }>)
}

declare module "virtual:docs-example-previews" {
  const modules: Readonly<Record<string, Readonly<Record<string, unknown>>>>
  export const renderReact:
    ((component: unknown, props: Record<string, unknown>) => string) | undefined
  export default modules
}

declare module "virtual:docs-solid-islands" {
  export const mount: import("@docs-sdk-dev/web/island-adapter").ComponentIslandRuntime["mount"]
}
