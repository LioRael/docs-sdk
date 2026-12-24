import { defineComponent } from "@docs-sdk-dev/core"

// Site tutorials have no framework selector. Use the same request as the Solid API guide.
export default defineComponent({
  name: "SiteManifest",
  props: { locale: { type: "string", values: ["en", "zh-CN"], required: true } },
  markdown: ({ props }) =>
    props.locale === "zh-CN"
      ? "访问本站的 `/manifest.json`，在响应开头找到 `buildRevision`。"
      : "Open `/manifest.json` on this site and find `buildRevision` near the start of the response.",
  web: "content/examples/framework-api-request.solid.tsx",
  preload: "intent",
  activation: "visible",
})
