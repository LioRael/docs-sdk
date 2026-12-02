import { defineConfig, defineTokens } from "@docs-sdk-dev/site/config"

// An imported preset registers the same way as a local definition.
const manual = defineTokens({
  id: "manual", title: "Manual", tokens: { layout: { sidebarWidth: "240px" }, code: { syntax: "ayu" }, colors: { accent: "#7366d9" } },
})

export default defineConfig({ site: { title: "Field manual", theme: {
  presets: [manual], preset: "manual", appearance: "dark", density: "compact", contrast: "increased",
  tokens: { typography: { body: "Arial,sans-serif", code: "Courier,monospace", titleSize: "33px", smallSize: "14px", heading3Size: "22px" }, layout: { contentWidth: "700px", stickyOffset: "24px" },
    spacing: { paragraphGap: "19px" }, code: { syntax: { dark: "github-high-contrast" }, lineNumbers: "visible" } },
} } })
