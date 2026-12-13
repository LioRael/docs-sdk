import { defineCollection, files, postTemplate } from "./authoring.js"
import { defineExtension } from "./extensions.js"

interface MarkdownPresetOptions {
  pattern: string
  scope?: string
  exclude?: readonly string[]
}

function markdownPreset(kind: string, scope: string, options: MarkdownPresetOptions) {
  return defineExtension({
    id: "presets/" + kind + "/" + scope,
    version: "1",
    collections: [
      defineCollection({
        id: scope,
        scope,
        from: files(options.pattern, { exclude: options.exclude }),
        template: postTemplate(),
      }),
    ],
  })
}

export function documentation(options: MarkdownPresetOptions) {
  return markdownPreset("documentation", options.scope ?? "guide", options)
}

export function knowledgeBase(options: MarkdownPresetOptions) {
  return markdownPreset("knowledge-base", options.scope ?? "knowledge", options)
}

export function changelog(options: MarkdownPresetOptions) {
  return markdownPreset("changelog", options.scope ?? "releases", options)
}

export {
  skillDocs,
  skillTemplate,
  skillPresentationMeta,
  skillCatalogTemplate,
  type SkillDocsOptions,
  type SkillDocsSource,
  type SkillPageData,
  type SkillCatalogData,
  type SkillInstallInput,
  type SkillReferenceLink,
  type SkillSourceData,
} from "./skill-docs.js"

export {
  configurationDocs,
  environmentDocs,
  referenceTemplate,
  schemaFields,
  exampleFields,
  type ReferenceDocsOptions,
  type ReferenceField,
  type ReferencePageData,
} from "./reference-docs.js"
