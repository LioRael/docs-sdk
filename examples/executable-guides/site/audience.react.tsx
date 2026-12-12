/** @jsxImportSource react */
"use client"

import { ContentTabs } from "@docs-sdk-dev/react/content/client"

export default function Audience() {
  return (
    <ContentTabs.Root defaultValue="reader" activation="manual">
      <ContentTabs.List aria-label="Audience">
        <ContentTabs.Trigger value="reader">Reader</ContentTabs.Trigger>
        <ContentTabs.Trigger value="author">Author</ContentTabs.Trigger>
      </ContentTabs.List>
      <ContentTabs.Panel value="reader">Browse the published guide.</ContentTabs.Panel>
      <ContentTabs.Panel value="author">Edit a source page and rebuild.</ContentTabs.Panel>
    </ContentTabs.Root>
  )
}
