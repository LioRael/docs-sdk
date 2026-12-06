/** @jsxImportSource react */
import type { NativePageProps } from "@docs-sdk-dev/react/server"
import type { DocsLayoutProps } from "@docs-sdk-dev/react/theme"

export default function FieldConsole({ children }: NativePageProps) {
  return <section data-field-console="native">{children}</section>
}

export function Layout({ regions }: DocsLayoutProps) {
  return <main data-field-console-layout="custom">{regions.article()}</main>
}
