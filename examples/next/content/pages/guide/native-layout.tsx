import type { DocsLayoutProps, NativePageProps } from "@docs-sdk-dev/react/server"

export const meta = { title: "Custom author layout" }
export const projection = { markdown: "Custom native view with a portable reading alternative." }

export function Layout({ regions }: DocsLayoutProps) {
  return <main data-custom-view-layout="">{regions.content()}</main>
}

export default function NativeLayout({ document }: NativePageProps) {
  return <h1>{document.title}</h1>
}
