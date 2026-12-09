import { createSignal } from "solid-js"
import { ContentTabs } from "@docs-sdk-dev/solid/content"
import "./_shared/demo.css"

export default function TabsExample() {
  const [value, setValue] = createSignal<string | null>("reader")
  return (
    <div class="framework-demo">
      <ContentTabs.Root value={value()} onValueChange={setValue} activation="manual">
        <ContentTabs.List aria-label="Documentation role">
          <ContentTabs.Trigger value="reader">Reader</ContentTabs.Trigger>
          <ContentTabs.Trigger value="author">Author</ContentTabs.Trigger>
        </ContentTabs.List>
        <ContentTabs.Panel value="reader">Browse the published guide.</ContentTabs.Panel>
        <ContentTabs.Panel value="author">
          Edit a source page and rebuild the publication.
        </ContentTabs.Panel>
      </ContentTabs.Root>
      <output>Selected tab {value()}</output>
    </div>
  )
}
