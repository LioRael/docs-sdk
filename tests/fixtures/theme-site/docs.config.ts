import { defineConfig, defineTheme } from "@docs-sdk-dev/site/config"

// An imported preset registers the same way as a local definition.
const manual = defineTheme({
  id: "manual", title: "Manual", tokens: { layout: { sidebarWidth: "240px" }, colors: { accent: "#7366d9" } },
})

export default defineConfig({ site: { title: "Field manual", theme: {
  presets: [manual], preset: "manual", appearance: "dark", density: "compact", contrast: "increased",
  tokens: { typography: { body: "Arial,sans-serif", code: "Courier,monospace" }, layout: { contentWidth: "700px" } },
} } })
