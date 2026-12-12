import { DocsError } from "./model.js"
import {
  defineExample,
  source,
  type ExampleGroupDefinition,
  type ExampleVariantDefinition,
} from "./source-reference.js"

type RuntimeDefaults = Pick<ExampleVariantDefinition, "execution" | "files" | "setup" | "preload">
type Member = Pick<ExampleGroupDefinition, "markdown" | "projection" | "when" | "preview"> & {
  export: string
  configure?(variant: {
    framework: string
    file: string
  }): Pick<ExampleVariantDefinition, "initialProps" | "propsSchema" | "controls" | "preview">
  /** Override a module for this member of the set. */
  modules?: Readonly<Record<string, string>>
}

/** Several named exports can share captured framework modules and their setup. */
export function defineExampleSet(options: {
  prefix?: string
  modules: Readonly<Record<string, string>>
  defaults?: Readonly<Record<string, RuntimeDefaults>>
  frameworkAliases?: Readonly<Record<string, string>>
  /** Select a module variant using document Context keys independently of its execution framework. */
  contexts?: Readonly<Record<string, Record<string, string>>>
  sharedFiles?: readonly string[]
  members: Readonly<Record<string, Member>>
}) {
  return Object.entries(options.members).map(([id, member]) => {
    const modules = { ...options.modules, ...member.modules }
    const choices = new Set([
      ...Object.keys(modules),
      ...Object.keys(options.frameworkAliases ?? {}),
    ])
    const variants = Array.from(choices, (framework): ExampleVariantDefinition => {
      const runtime = options.frameworkAliases?.[framework] ?? framework
      const file = modules[framework] ?? modules[runtime]
      if (!file)
        throw new DocsError(
          "DOCS_EXAMPLE_INVALID",
          "No module for example framework " + framework + ".",
          { source: id },
        )
      const defaults = options.defaults?.[framework] ?? options.defaults?.[runtime]
      const execution =
        defaults?.execution ??
        (runtime === "solid" || runtime === "react" || runtime === "vue" || runtime === "svelte"
          ? { framework: runtime }
          : undefined)
      if (!execution)
        throw new DocsError(
          "DOCS_EXAMPLE_INVALID",
          "Declare an execution framework for " + framework + ".",
          { source: id },
        )
      return {
        ...defaults,
        execution,
        ...member.configure?.({ framework, file }),
        when: options.contexts?.[framework] ?? { framework },
        source: source.module(file, { export: member.export }),
        files: [...new Set([file, ...(options.sharedFiles ?? []), ...(defaults?.files ?? [])])],
      }
    })
    return defineExample({
      id: (options.prefix ?? "") + id,
      markdown: member.markdown,
      projection: member.projection,
      preview: member.preview,
      when: member.when,
      variants,
    })
  })
}
