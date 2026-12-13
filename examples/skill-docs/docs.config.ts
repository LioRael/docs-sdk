import { defineConfig } from "@docs-sdk-dev/site/config"
import { skillDocs } from "@docs-sdk-dev/core/presets"

export default defineConfig({
  site: { title: "Skill catalog" },
  extensions: [
    skillDocs({
      sources: [
        { include: "skills/*/SKILL.md", label: "Team skills", repository: "acme/handbook" },
        { git: "anthropic-skills", label: "Anthropic examples", namespace: "anthropic" },
      ],
    }),
  ],
})
