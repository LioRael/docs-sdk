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
  export const scopedThemes: Readonly<
    Record<string, import("@docs-sdk-dev/solid/theme").SolidDocsTheme>
  >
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
  export const themePluginClients:
    | undefined
    | readonly [
        string,
        () => Promise<import("@docs-sdk-dev/site/theme-plugins").SiteThemePluginClient>,
      ][]
  export const loadThemeClient:
    | undefined
    | (() => Promise<{
        previewSlots?: import("@docs-sdk-dev/solid/content/playground").PreviewSlots &
          import("@docs-sdk-dev/react/content/client").PreviewSlots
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
  type Island = {
    load: () => Promise<{ default: unknown }>
    runtime: () => Promise<import("@docs-sdk-dev/web/island-adapter").ComponentIslandRuntime>
  }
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
  export const renderSolid: typeof renderReact
  export const renderReact:
    ((component: unknown, props: Record<string, unknown>) => string) | undefined
  export default modules
}

declare module "virtual:docs-client-features" {
  export const editorSource: boolean
  export const examples: (() => Promise<typeof import("./examples.tsx")>) | undefined
  export const islands: (() => Promise<typeof import("./components.tsx")>) | undefined
  export const islandPlan: (() => Promise<typeof import("./island-plan.ts")>) | undefined
  export const islandPreloader:
    (() => Promise<typeof import("@docs-sdk-dev/web/islands")>) | undefined
  export const navigationPrefetch:
    (() => Promise<typeof import("./navigation-prefetch.ts")>) | undefined
  export const accordions: (() => Promise<typeof import("./accordions.tsx")>) | undefined
  export const tabs: (() => Promise<typeof import("./tabs.tsx")>) | undefined
  export const externalPage: (() => Promise<typeof import("./external-page.tsx")>) | undefined
  export const apiRequest: (() => Promise<typeof import("./api-request-panel.tsx")>) | undefined
  export const diagrams: (() => Promise<typeof import("./diagrams.ts")>) | undefined
  export const imageZoom: (() => Promise<typeof import("./image-zoom.ts")>) | undefined
  export const twoslash: (() => Promise<typeof import("./twoslash.ts")>) | undefined
  export const askAi: (() => Promise<typeof import("./ask-ai.ts")>) | undefined
  export const banner: (() => Promise<typeof import("./banner.ts")>) | undefined
  export const pageCopy: (() => Promise<typeof import("./page-copy.tsx")>) | undefined
  export const codeCopy: (() => Promise<typeof import("./copy.tsx")>) | undefined
  export const dimensions: (() => Promise<typeof import("./scoped-context.ts")>) | undefined
  export const dimensionControls:
    (() => Promise<typeof import("./dimension-controls.tsx")>) | undefined
  export const documentMotion: (() => Promise<typeof import("./context-motion.ts")>) | undefined
  export const persistence: (() => Promise<typeof import("./browser-persistence.ts")>) | undefined
  export const contextBridge: (() => Promise<typeof import("./context-bridge.ts")>) | undefined
  export const outlineRange: (() => Promise<typeof import("./outline-range.ts")>) | undefined
  export const fumadocsToc: (() => Promise<typeof import("./fumadocs-toc.ts")>) | undefined
}

declare module "virtual:docs-react-theme" {
  import type { ReactDocsTheme, DocsLayoutProps } from "@docs-sdk-dev/react/theme"
  import type { ReactNode } from "react"
  export const localPage:
    ((input: import("@docs-sdk-dev/site/adapter").SitePageRenderInput) => string) | undefined
  export const localLayout: ((props: DocsLayoutProps) => ReactNode) | undefined
  export const scopedThemes: Readonly<Record<string, ReactDocsTheme>>
  const theme: ReactDocsTheme
  export default theme
}

declare module "virtual:docs-react-native-pages" {
  import type { NativePageModule } from "@docs-sdk-dev/react/server"
  const entries: Record<string, { key: string; page: NativePageModule }>
  export default entries
}

declare module "virtual:docs-react-native-loaders" {
  import type { NativePageModule } from "@docs-sdk-dev/react/server"
  const loaders: Record<string, () => Promise<NativePageModule>>
  export default loaders
}
