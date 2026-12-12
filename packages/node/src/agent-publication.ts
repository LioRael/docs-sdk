import { createHash } from "node:crypto"
import { DocsError, llmsText } from "@docs-sdk-dev/core"
import { localeDimension, type Manifest } from "@docs-sdk-dev/reader"
import { record } from "@docs-sdk-dev/reader/content-schema"
import { agentOpenApi, quotaPaths } from "./agent-openapi.js"
import { mounted } from "./markdown-delivery.js"
import type { AgentDelivery, ApiQuota } from "./agent-delivery.js"

const skillRoot = ".well-known/agent-skills/"
const skillsIndex = skillRoot + "index.json"
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n"

export function vercelApiQuota(profile: unknown): ApiQuota | undefined {
  if (!record(profile) || !Object.hasOwn(profile, "vercelApiQuota")) return
  const quota = profile.vercelApiQuota
  if (
    !record(quota) ||
    typeof quota.requests !== "number" ||
    !Number.isSafeInteger(quota.requests) ||
    quota.requests < 1 ||
    quota.requests > 10000 ||
    typeof quota.seconds !== "number" ||
    !Number.isSafeInteger(quota.seconds) ||
    quota.seconds < 1 ||
    quota.seconds > 3600
  )
    throw new DocsError("DOCS_SITE_INVALID", "Expected a bounded Vercel Documentation API quota.", {
      source: "public/agent-profile.json",
    })
  return { requests: quota.requests, seconds: quota.seconds }
}

export function agentDeliveryData(
  manifest: Manifest,
  metadata?: unknown,
  profile?: unknown,
): AgentDelivery {
  const base = manifest.basePath ?? ""
  const quota = vercelApiQuota(profile)
  const pageMetadata = record(metadata) ? metadata : undefined
  const documents = manifest.documents.map((page) => ({
    route: base + page.route,
    title: page.title,
    description: page.description,
    dimensions: page.identity.dimensions,
    markdownPath: mounted(base, page.markdown),
  }))
  return {
    base,
    buildRevision: manifest.buildRevision,
    locale: localeDimension(manifest.dimensionPolicy),
    documents,
    home: documents.find((page) => page.route === base + "/") ?? documents[0],
    indexes: [...(manifest.agent?.indexes ?? [])],
    ...(quota && { vercelApiQuota: quota }),
    ...(pageMetadata && {
      canonicalPages: Object.fromEntries(
        manifest.documents.flatMap((page) => {
          const pageEntry = pageMetadata[page.key]
          const seo = record(pageEntry) ? pageEntry.metadata : undefined
          const canonical = record(seo) ? seo.canonical : undefined
          if (typeof canonical !== "string" || !canonical || /[<>\r\n]/.test(canonical)) return []
          const url = URL.parse(canonical)
          return url && (url.protocol === "https:" || url.protocol === "http:")
            ? [[base + page.route, url.href]]
            : []
        }),
      ),
    }),
  }
}

export function prepareAgentPublication(
  manifest: Manifest,
  title: string,
  siteUrl: string | undefined,
  assets: ReadonlyMap<string, Uint8Array>,
) {
  const base = manifest.basePath ?? ""
  const origin = siteUrl ? new URL(siteUrl).origin : undefined
  const link = (name: string) => (origin ?? "") + base + "/" + name
  const output = new Map<string, string>()
  const profilePath = "public/agent-profile.json"
  const profileBytes = assets.get(profilePath)
  let profile: Record<string, unknown> = {}
  if (profileBytes) {
    try {
      const value: unknown = JSON.parse(new TextDecoder().decode(profileBytes))
      if (!record(value)) throw new Error("Expected an object.")
      profile = value
    } catch {
      throw new DocsError("DOCS_SITE_INVALID", "Agent profile must be a JSON object.", {
        source: profilePath,
      })
    }
  }
  const quota = vercelApiQuota(profile)
  const locale = localeDimension(manifest.dimensionPolicy)
  const groups = new Map<string, { title: string; documents: Manifest["documents"][number][] }>()
  for (const page of manifest.documents) {
    const section = page.route.split("/").filter(Boolean)
    if (section.length > 1 && section[0] === page.identity.dimensions[locale]) section.shift()
    const name = section[0]
    if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) continue
    if (section.length === 1 && name !== "developers") continue
    if (!groups.has(name))
      groups.set(name, { title: title + " / " + name.replaceAll("-", " "), documents: [] })
    groups.get(name)!.documents.push(page)
  }
  if (groups.has("developers")) {
    const tools = manifest.documents.filter(({ route }) =>
      /(?:^|\/)(?:mcp|reference\/cli)\/$/.test(route),
    )
    groups.get("developers")!.documents.push(...tools, ...(groups.get("agent")?.documents ?? []))
  }
  const indexLinks: Record<string, string> = Object.create(null)
  for (const [name, group] of groups) {
    const path = name + "/llms.txt"
    if (assets.has("public/" + path)) continue
    indexLinks[name] = link(path)
    output.set(
      path,
      llmsText({ documents: group.documents }, group.title, undefined, "/llms-full.txt"),
    )
  }

  const skills = []
  for (const [path, bytes] of assets) {
    const match = /^public\/\.well-known\/agent-skills\/([a-z0-9][a-z0-9-]*)\/SKILL\.md$/.exec(path)
    if (!match) continue
    const name = match[1]!
    const frontMatter = new TextDecoder()
      .decode(bytes)
      .match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]
    const description = frontMatter?.match(/^description:[ \t]*(.+)$/m)?.[1]?.trim()
    if (!description)
      throw new DocsError(
        "DOCS_SITE_INVALID",
        "An agent skill requires a description in SKILL.md front matter.",
        { source: path },
      )
    skills.push({
      name,
      type: "skill-md",
      description,
      url: link(path.slice(7)),
      digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    })
  }
  if (skills.length)
    output.set(
      skillsIndex,
      json({ $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json", skills }),
    )
  const developers = manifest.documents.some((page) => page.route === "/developers/")
    ? link("developers/")
    : link("openapi.json")
  output.set(
    "openapi.json",
    json({
      ...agentOpenApi,
      ...(quota && { paths: quotaPaths(agentOpenApi.paths) }),
      info: { ...agentOpenApi.info, title: title + " Documentation API" },
      servers: [{ url: origin ? origin + base : base || "/" }],
      externalDocs: { url: developers },
    }),
  )
  output.set(
    ".well-known/api-catalog",
    json({
      linkset: [
        {
          anchor: link("api/v1/docs"),
          "service-desc": [
            { href: link("openapi.json"), type: "application/vnd.oai.openapi+json" },
          ],
          "service-doc": [
            {
              href: developers,
              type: developers.endsWith(".json") ? "application/json" : "text/html",
            },
          ],
        },
      ],
    }),
  )
  output.set(
    "agent.json",
    json({
      name: title,
      ...(typeof profile.description === "string" && { description: profile.description }),
      ...(record(profile.cli) && { cli: profile.cli }),
      ...(record(profile.mcp) && { mcp: profile.mcp }),
      documentation: {
        index: link("llms.txt"),
        instructions: link("agent-instructions.md"),
        markdown: link("index.md"),
        sectionIndexes: indexLinks,
      },
      api: {
        authentication: "none",
        access: "read-only",
        openapi: link("openapi.json"),
        catalog: link("api/v1/docs"),
        developers,
        versioning: link("api-versioning.md"),
      },
      ...(skills.length && { skills: link(skillsIndex) }),
    }),
  )
  if (!assets.has("public/agent-instructions.md"))
    output.set(
      "agent-instructions.md",
      "# " +
        title +
        " agent instructions\n\n## When to use this site\n\nUse this publication to retrieve and cite its documentation. Start with [the documentation index](/llms.txt), read the selected page as Markdown, or use the [OpenAPI description](/openapi.json) for the public read-only API.\n",
    )
  if (!assets.has("public/api-versioning.md"))
    output.set(
      "api-versioning.md",
      "# Documentation API versioning and deprecation\n\nBreaking changes use a new major version in the URL. Deprecated operations advertise Deprecation, and scheduled retirements advertise Sunset. The build revision identifies the published content and is independent of API version.\n",
    )
  for (const path of output.keys())
    if (assets.has("public/" + path))
      throw new DocsError(
        "DOCS_SITE_INVALID",
        "Public file conflicts with generated agent discovery output.",
        { source: "public/" + path },
      )
  manifest.agent = { indexes: Object.keys(indexLinks).map((name) => name + "/llms.txt") }
  return output
}
