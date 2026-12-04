"use client"

import { content } from "@docs-sdk-dev/core/content"
import type { NativePageProps } from "@docs-sdk-dev/react/server"
import { AuthorCounter } from "./_components/author-counter"

export const meta = { title: "Client-authored view", layout: "full" }
export const body = content.group([
  content.heading("Client portable body"),
  content.paragraph("This body is rendered by the server."),
])

export default function ClientAuthor({ document, children }: NativePageProps) {
  return (
    <div>
      <h1>{document.title}</h1>
      {children}
      <AuthorCounter />
    </div>
  )
}
