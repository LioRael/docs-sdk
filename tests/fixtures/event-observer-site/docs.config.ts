import { defineConfig, nav } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    theme: { navigationPreset: "products" },
    navigation: {
      views: {
        products: [
          nav.group("Start product", [
            nav.group("Read", [nav.document("guide/start")], { id: "read", role: "section" }),
          ], { id: "start", role: "product" }),
          nav.group("Setup product", [
            nav.group("Read", [nav.document("guide/setup")], { id: "read", role: "section" }),
          ], { id: "setup", role: "product" }),
        ],
      },
    },
  },
})
