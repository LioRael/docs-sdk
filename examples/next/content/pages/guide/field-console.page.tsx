/** @jsxImportSource react */
import { content } from "@docs-sdk-dev/core/content"
import type { NativePageProps } from "@docs-sdk-dev/react/server"
import type { DocsLayoutProps } from "@docs-sdk-dev/react/theme"

export default function FieldConsole({ children }: NativePageProps) {
  return <section data-field-console="native">{children}</section>
}

export function Layout({ regions }: DocsLayoutProps) {
  return <main data-field-console-layout="custom">{regions.article()}</main>
}

export const meta = { id: "field-console", title: "Field console" }
export const body = content.group([
  content.paragraph("The field console records one inspection per station."),
])
