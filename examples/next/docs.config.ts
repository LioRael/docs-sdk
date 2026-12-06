import { inlineSource } from "@docs-sdk-dev/core/sources"
import { defineComponent, defineConfig } from "@docs-sdk-dev/node/config"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { value } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { content } from "@docs-sdk-dev/core/content"
import { defineContext } from "@docs-sdk-dev/core/context"
import { resourceSource } from "@docs-sdk-dev/core/resources"
import { defineBuildProfile, esbuildBuildProfile } from "@docs-sdk-dev/next/build-profile"
import { access } from "./lib/access"

const runtime = { id: "runtime", default: "node", values: ["node", "bun"] }
const style = { id: "exampleStyle", default: "plain", values: ["plain", "accent"] }
const plain = esbuildBuildProfile({
  id: "plain",
  kind: "example",
  version: "1",
  match: { exampleStyle: "plain" },
  preview: (resource) => ({
    markdown: "Activate the " + resource.context.exampleStyle + " profile to see the example.",
    preload: resource.context.exampleStyle === "plain" ? "eager" : "intent",
  }),
})
const example = defineTemplate({
  id: "live-commands",
  source: "docs.config.ts",
  sections: [
    {
      id: "body",
      build() {
        return [
          content.tabs({
            bind: value.bind(value.context("runtime")),
            items: [
              { value: "node", label: "Node", content: content.code("node verify.mjs", "sh") },
              { value: "bun", label: "Bun", content: content.code("bun verify.mjs", "sh") },
            ],
          }),
          content.dynamic(({ context }) =>
            content.group([
              content.paragraph(
                context.get("runtime") === "node"
                  ? "Node reads the configuration."
                  : "Bun reads the configuration.",
              ),
            ]),
          ),
        ]
      },
    },
  ],
})

export default defineConfig({
  access,
  assetAccess: { "/protected-assets/release-window.txt": access.rule("pro") },
  site: { title: "Docs SDK integration" },
  dimensions: {
    runtime: {
      kind: "preference",
      values: runtime.values,
      default: runtime.default,
      contextKey: runtime.id,
    },
    exampleStyle: {
      kind: "preference",
      values: style.values,
      default: style.default,
      contextKey: style.id,
    },
  },
  context: defineContext({
    keys: [runtime, style],
    grants: {
      Tabs: { read: ["runtime", style.id], write: ["runtime", style.id] },
      Dynamic: { read: ["runtime"] },
    },
  }),
  sources: [
    resourceSource({
      id: "profile-fixture",
      steps: [],
      targets: [],
      sources: style.values.map((exampleStyle) => ({
        id: "example:profile-feedback",
        context: { exampleStyle },
        source: "content/profiles/" + exampleStyle + ".ts",
      })),
      buildProfiles: [
        plain,
        defineBuildProfile(plain, {
          id: "accent",
          match: { exampleStyle: "accent" },
          inputs: ["content/profiles/accent.css", "content/profiles/marker.svg"],
        }),
        {
          id: "unused",
          kind: "example",
          version: "1",
          match: { exampleStyle: "unused" },
          build: async () => {
            throw new Error("Unused profile ran.")
          },
        },
      ],
    }),
  ],
  collections: [
    defineCollection({
      id: "runtime-guide",
      scope: "guide",
      source: "docs.config.ts",
      template: example,
      from: inlineSource(() => [{ id: "runtime", title: "Runtime guide", data: {} }]),
    }),
  ],
  redirects: [{ from: "/old-start/", to: "/guide/start/" }],
  components: [
    defineComponent({
      name: "DocumentCounter",
      activation: "eager",
      props: { value: { type: "number", required: true } },
      web: "site/document-counter.ts",
      markdown: () => "Increase the local radius.",
    }),

    defineComponent({
      name: "Counter",
      activation: "interaction",
      web: "site/counter.ts",
      markdown: () => "Press the counter to increase its displayed value.",
    }),
    defineComponent({
      name: "VueCounter",
      activation: "interaction",
      web: "site/vue-counter.vue",
      framework: "vue",
      markdown: () => "The Vue counter updates after each press.",
    }),
    defineComponent({
      name: "SvelteCounter",
      activation: "interaction",
      web: "site/svelte-counter.svelte",
      framework: "svelte",
      markdown: () => "The Svelte counter updates after each press.",
    }),
  ],
})
