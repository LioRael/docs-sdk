import { designSystemDocs } from "@docs-sdk-dev/core/sources"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: { title: "Design token reference" },
  collections: [
    designSystemDocs({ title: "Site design tokens" }),
    designSystemDocs({
      scope: "stylex",
      title: "StyleX colors",
      include: ["content/sources/colors.stylex.json"],
      adapter({ text }) {
        // Share the static input to stylex.defineVars with the documentation build.
        const colors: unknown = JSON.parse(text)
        if (!colors || typeof colors !== "object" || Array.isArray(colors))
          throw new Error("Expected a color map.")
        return Object.fromEntries(
          Object.entries(colors).map(([name, value]) => {
            if (typeof value !== "string" || !/^#[a-f0-9]{6}$/i.test(value))
              throw new Error("Expected a six-digit hex color for " + name)
            return [name, { $type: "color", $value: value }]
          }),
        )
      },
    }),
  ],
})
