import { defineComponent, defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: { title: "Components" },
  components: [
    defineComponent({
      name: "Since",
      props: { version: { type: "string", required: true } },
      markdown: ({ props }) => `*Since ${props.version}*`,
    }),
    defineComponent({
      name: "Counter",
      props: { start: { type: "number" }, label: { type: "string", required: true } },
      markdown: ({ props, children }) => `${children}\n\n${props.label}: ${props.start ?? 0}.`,
      web: "site/counter.tsx",
      activation: "interaction",
    }),
    defineComponent({
      name: "Toggle",
      props: { title: { type: "string", required: true } },
      markdown: ({ props, children }) => `**${props.title}**\n\n${children}`,
      web: "site/toggle.tsx",
      activation: "eager",
      framework: "react",
    }),
    defineComponent({
      name: "Tally",
      props: { label: { type: "string", required: true }, start: { type: "number" } },
      markdown: ({ props, children }) => `${children}\n\n${props.label}: ${props.start ?? 0}.`,
      web: "site/tally.vue",
      activation: "idle",
      framework: "vue",
    }),
    defineComponent({
      name: "Reveal",
      props: { title: { type: "string", required: true } },
      markdown: ({ props, children }) => `**${props.title}**\n\n${children}`,
      web: "site/reveal.svelte",
      framework: "svelte",
    }),
  ],
})
