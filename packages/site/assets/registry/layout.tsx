import { docsChrome, docsLayoutMode } from "@docs-sdk-dev/web/theme"
import type { JSX } from "@solidjs/web"

export interface SiteLayoutProps {
  fumadocs: boolean
  home: boolean
  full?: boolean
  themeLayout?: () => JSX.Element
  header: () => JSX.Element
  navigation: () => JSX.Element
  mobileOutline: () => JSX.Element
  article: () => JSX.Element
  desktopOutline: () => JSX.Element
  footer: () => JSX.Element
}

/** Compose the built-in regions, retaining a layout supplied by the selected theme. */
export default function SiteLayout(props: SiteLayoutProps) {
  return (
    <>
      {props.themeLayout ? (
        props.themeLayout()
      ) : (
        <>
          {!props.fumadocs && props.header()}
          <div
            class={props.fumadocs ? "docs-grid" : docsChrome.grid.className}
            data-docs-layout
            data-layout={docsLayoutMode(props.home, props.full)}
          >
            {props.navigation()}
            {props.mobileOutline()}
            {props.article()}
            {props.desktopOutline()}
          </div>
          {props.footer()}
        </>
      )}
    </>
  )
}
