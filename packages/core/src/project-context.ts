import { isRecord } from "./is-record.js"

/** Public reading choices and recognized version selectors. Never includes arbitrary manifest fields. */
export interface ProjectContext {
  context: Record<string, string>
  dependencies: Record<string, string>
  warnings: string[]
  /** Recognized packages whose private or non-version selectors were omitted. */
  unresolved?: string[]
}

const supported = [
  "next",
  "react",
  "solid-js",
  "@solidjs/start",
  "vue",
  "svelte",
  "astro",
  "nuxt",
  "@sveltejs/kit",
  "typescript",
  "tailwindcss",
  "vite",
]

/** Infer preferences from a parsed package.json in a browser or host. Ambiguous choices stay unset. */
export function inferProjectContext(
  manifest: unknown,
  packages: readonly string[] = [],
): ProjectContext {
  if (!isRecord(manifest)) throw new TypeError("Expected a package.json object.")
  const context: Record<string, string> = {}
  const dependencies: Record<string, string> = {}
  const warnings: string[] = []
  const present = new Set<string>()
  const names = new Set([...supported, ...packages])
  for (const group of [
    "peerDependencies",
    "devDependencies",
    "optionalDependencies",
    "dependencies",
  ]) {
    const entries = manifest[group]
    if (!isRecord(entries)) continue
    for (const name of names) {
      if (name === "__proto__" || !Object.hasOwn(entries, name)) continue
      const spec = entries[name]
      if (typeof spec !== "string" || !spec.trim()) continue
      present.add(name)
      // No repository, path, alias, URL or credentials from a dependency spec.
      if (
        spec.length <= 80 &&
        /^(?:[~^<>=*\d.xX |+-]+|[~^]?\d+\.\d+\.\d+-[a-zA-Z0-9.-]+)$/.test(spec) &&
        /\d/.test(spec)
      )
        dependencies[name] = spec
      else delete dependencies[name]
    }
  }
  const manager =
    typeof manifest.packageManager === "string" &&
    /^(npm|pnpm|yarn|bun)(?:@[^\s]+)?$/.exec(manifest.packageManager)
  if (manager) context.packageManager = manager[1]!
  const hosts = [
    ["next", "react", "next"],
    ["@solidjs/start", "solid", "solid-start"],
    ["nuxt", "vue", "nuxt"],
    ["@sveltejs/kit", "svelte", "sveltekit"],
    ["astro", "astro", "astro"],
  ] as const
  const integrations = hosts.filter(([dependency]) => present.has(dependency))
  const renderers = [
    ["react", "react"],
    ["solid-js", "solid"],
    ["vue", "vue"],
    ["svelte", "svelte"],
  ] as const
  const candidates = renderers.filter(([dependency]) => present.has(dependency))
  if (integrations.length === 1) {
    const [, framework, integration] = integrations[0]!
    Object.assign(context, { framework, integration })
  } else if (integrations.length > 1 || candidates.length > 1) {
    warnings.push("Multiple frameworks found. Select a framework explicitly.")
  } else if (candidates.length) {
    context.framework = candidates[0]![1]
    if (context.framework === "react") context.integration = "react"
  }
  if (present.has("typescript")) context.language = "typescript"
  if (present.has("tailwindcss")) context.css = "tailwind"
  const unresolved = [...present].filter((name) => !Object.hasOwn(dependencies, name))
  return { context, dependencies, warnings, ...(unresolved.length && { unresolved }) }
}

/** Apply explicit choices without retaining an integration inferred for another renderer. */
export function projectPreferences(
  inferred: Record<string, string>,
  explicit: Record<string, string> = {},
) {
  const context = { ...inferred, ...explicit }
  if (explicit.framework && explicit.framework !== inferred.framework && !explicit.integration)
    delete context.integration
  if (context.integration !== "next" && !explicit.router) delete context.router
  return context
}
