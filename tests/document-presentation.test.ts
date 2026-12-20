import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test, { type TestContext } from "node:test"
import { execute } from "@docs-sdk-dev/cli"
import { resolveTemplateDefinition } from "@docs-sdk-dev/core"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { mergePresentationItems, validPresentationItems } from "@docs-sdk-dev/reader"
import { resolvePresentationLayout } from "@docs-sdk-dev/web/document"
import { createPublishedDocumentPresenter } from "@docs-sdk-dev/web/runtime"
import { composeThemes, defineTheme, DocsPage, uiSdkTheme } from "@docs-sdk-dev/react/server"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { compileWebPublication } from "../packages/node/src/web-publication.ts"

test("presentation layers merge item fields, hide items with false and restart after false", () => {
  assert.deepEqual(
    mergePresentationItems(
      {
        links: { region: "article.header", variant: "buttons" },
        metadata: { region: "outline.after" },
      },
      { links: { variant: "list" }, metadata: false },
      undefined,
      { metadata: { label: "Details" } },
    ),
    {
      links: { region: "article.header", variant: "list" },
      metadata: { label: "Details" },
    },
  )
  assert.equal(validPresentationItems({ links: { region: "sidebar" } }), false)
  assert.equal(validPresentationItems({ links: { before: "usage" } }), false)
  assert.equal(validPresentationItems({ links: { region: "content", before: "usage" } }), true)
  assert.throws(
    () => resolveTheme({ presentation: { items: { links: { order: "first" } } } } as never),
    /site\.theme\.presentation\.items\.links: Item links needs a finite order/,
  )
  assert.deepEqual(
    resolveTheme({ presentation: { items: { links: { region: "outline.after" } } } }).presentation,
    { items: { links: { region: "outline.after" } } },
  )
})

test("documents without presentation data render no items, and declared links resolve safely", () => {
  assert.deepEqual(resolvePresentationLayout({ meta: { author: "Ops" } }).items, [])
  const layout = resolvePresentationLayout({
    route: "/components/select/",
    identity: { dimensions: { framework: "react" } },
    meta: {
      links: [
        { label: "Base UI", href: "https://base-ui.com/react/components/select" },
        { label: "Examples", href: "./examples/" },
        { label: "Unsafe", href: "javascript:alert(1)" },
        { label: "Solid source", href: "https://example.com/solid", when: { framework: "solid" } },
        { label: "Source", href: "https://github.com/example/ui", icon: "github" },
      ],
    },
  })
  const [links] = layout.region("article.header")
  assert.equal(links?.id, "links")
  assert.equal(links?.variant, "buttons")
  assert.deepEqual(links?.content, {
    kind: "links",
    links: [
      { label: "Base UI", href: "https://base-ui.com/react/components/select", external: true },
      { label: "Examples", href: "/components/select/examples/", external: false },
      { label: "Source", href: "https://github.com/example/ui", icon: "github", external: true },
    ],
  })
})

test("item settings move, order, replace sections and place items between sections", () => {
  const document = {
    meta: {
      links: [{ label: "API", href: "/api/" }],
      tags: ["forms", "selection"],
      source: { Repository: { label: "example/ui", href: "https://github.com/example/ui" } },
      author: "Design systems",
    },
    showMetadata: ["author"],
    sections: [{ id: "usage" }, { id: "source" }, { id: "api" }],
    presentation: {
      items: {
        links: { region: "outline.after" as const, variant: "list", order: 2 },
        source: { region: "outline.after" as const, order: 1, replaces: "source" },
        tags: { region: "content" as const, after: "usage" },
        install: { region: "outline.before" as const, replaces: "api", label: "Install" },
      },
    },
  }
  const layout = resolvePresentationLayout(document, {
    layers: [{ metadata: { region: "article.after" } }],
  })
  assert.deepEqual(
    layout.region("outline.after").map((item) => [item.id, item.variant, item.content.kind]),
    [
      ["source", "properties", "properties"],
      ["links", "list", "links"],
    ],
  )
  assert.deepEqual(layout.region("article.header"), [])
  assert.deepEqual(
    layout.region("article.after").map((item) => item.id),
    ["metadata"],
  )
  assert.deepEqual(
    layout.around("usage", "after").map((item) => [item.id, item.content.kind]),
    [["tags", "tags"]],
  )
  assert.deepEqual(layout.region("outline.before")[0]?.content, { kind: "section", section: "api" })
  assert.deepEqual([...layout.replaced].sort(), ["api", "source"])

  // An item hidden by a later layer leaves its section in the body.
  const hidden = resolvePresentationLayout({
    ...document,
    presentation: { items: { ...document.presentation.items, install: false } },
  })
  assert.deepEqual([...hidden.replaced], ["source"])

  // A custom variant reaches a theme renderer with the original value.
  const custom = resolvePresentationLayout(
    {
      meta: { dependencies: { solid: "2.0.0" } },
      presentation: { items: { dependencies: { variant: "packages" } } },
    },
    { renderers: ["packages"] },
  )
  assert.equal(custom.items[0]?.variant, "packages")
  assert.deepEqual(custom.items[0]?.value, { solid: "2.0.0" })
})

test("template presentation items inherit and merge by item ID", () => {
  const base = resolveTemplateDefinition(
    {
      presentation: { items: { source: { region: "outline.after", label: "Source" } } },
      sections: [{ id: "body", build: () => null }],
    },
    { id: "base", source: "base.template.ts" },
  )
  const child = resolveTemplateDefinition(
    {
      extends: base,
      presentation: { items: { source: { variant: "properties" }, links: false } },
      sections: [],
    },
    { id: "child", source: "child.template.ts" },
  )
  assert.deepEqual(child.presentation, {
    items: {
      source: { region: "outline.after", label: "Source", variant: "properties" },
      links: false,
    },
  })
  assert.throws(
    () =>
      resolveTemplateDefinition(
        { presentation: { items: { links: { region: "nowhere" } } }, sections: [] } as never,
        { id: "bad", source: "bad.template.ts" },
      ),
    /unknown region/,
  )
})

async function project(t: TestContext, files: Record<string, string>) {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/presentation-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  for (const [name, contents] of Object.entries(files)) {
    await mkdir(join(root, dirname(name)), { recursive: true })
    await writeFile(join(root, name), contents)
  }
  return root
}

async function build(root: string) {
  const result = await execute(root, { operation: "docs.build" })
  assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
  const site = join(root, "dist/site")
  const manifest = JSON.parse(await readFile(join(site, "manifest.json"), "utf8")) as {
    documents: {
      route: string
      markdown: string
      meta?: Record<string, unknown>
      presentation?: { items?: Record<string, unknown> }
    }[]
  }
  return {
    manifest,
    document: (route: string) => manifest.documents.find((item) => item.route === route)!,
    html: (route: string) => readFile(join(site, route, "index.html"), "utf8"),
    markdown: (route: string) =>
      readFile(
        join(site, manifest.documents.find((item) => item.route === route)!.markdown),
        "utf8",
      ),
  }
}

test("Site renders links under the title, moves items between regions and keeps Markdown", async (t) => {
  const root = await project(t, {
    "docs.config.ts": `export default { site: { title: "Components", theme: { presentation: { items: { tags: { region: "outline.after", label: "Tags" } } } } } }`,
    "content/pages/components/_meta.json": JSON.stringify({
      defaults: {
        presentation: { items: { links: { variant: "list", region: "outline.after" } } },
      },
    }),
    "content/pages/components/select.md": `---
title: Select
description: A control for selecting a value.
links:
  - label: Base UI
    href: https://base-ui.com/react/components/select
  - label: Source
    href: https://github.com/example/ui
    icon: github
tags: [forms]
presentation:
  items:
    links: { region: article.header, variant: buttons }
---

## Usage

Pick one value.
`,
    "content/pages/components/plain.md": `---
title: Plain
tags: [layout]
presentation:
  items:
    links: { region: article.header }
---

## Usage

No links here.
`,
    "content/pages/components/listed.md": `---
title: Listed
links:
  - label: Spec
    href: https://example.com/spec
---

## Usage

Listed links.

## Props

One prop.
`,
  })
  const { html, document, markdown } = await build(root)

  const select = await html("components/select")
  const header = select.slice(select.indexOf("<h1"), select.indexOf("<section"))
  assert.match(header, /data-docs-presentation="article.header"/)
  assert.match(header, /data-docs-presentation-links="buttons"/)
  assert.match(
    header,
    /href="https:\/\/base-ui.com\/react\/components\/select"[^>]*target="_blank"/,
  )
  assert.match(select, /data-docs-outline-supplement[\s\S]*data-docs-presentation-item="tags"/)
  assert.deepEqual(document("/components/select/").presentation?.items, {
    links: { variant: "buttons", region: "article.header" },
  })
  assert.doesNotMatch(await markdown("/components/select/"), /Base UI/)

  // No links declared: no header region, though the site-wide tags item still appears.
  const plain = await html("components/plain")
  assert.doesNotMatch(plain, /data-docs-presentation="article.header"/)
  assert.match(plain, /data-docs-presentation-item="tags"/)

  // The directory default moves links to the outline supplement, before the outline actions.
  const listed = await html("components/listed")
  const rail = listed.slice(listed.indexOf('<aside class="outline"'))
  assert.match(
    rail,
    /data-docs-toc[\s\S]*data-docs-outline-supplement[\s\S]*data-docs-presentation-links="list"[\s\S]*class="outline-actions"/,
  )
  assert.doesNotMatch(listed, /data-docs-presentation="article.header"/)

  // Without an outline, the supplement and actions still appear together.
  const single = await html("components/plain")
  assert.match(
    single.slice(single.indexOf('<aside class="outline"')),
    /^<aside[^>]*><div class="outline-supplement"[\s\S]*class="outline-actions"/,
  )
})

test("Skill pages show provenance through presentation items while Markdown keeps the sections", async (t) => {
  const root = await project(t, {
    "docs.config.ts": `import { skillDocs } from "@docs-sdk-dev/core/presets"
export default { site: { title: "Skills" }, extensions: [skillDocs({ sources: [{ include: "skills/*/SKILL.md" }], repository: "acme/handbook" })] }`,
    "skills/release-notes/SKILL.md": `---
name: release-notes
description: Draft release notes. Use it when preparing a release.
license: MIT
---

# Release Notes

Write the notes. See [style](references/style.md).
`,
    "skills/release-notes/references/style.md": "# Style\n\nKeep entries short.\n",
  })
  const { html, document, markdown } = await build(root)
  const page = document("/skills/release-notes/")
  assert.deepEqual(page.meta?.links, [
    { label: "GitHub", href: "https://github.com/acme/handbook", icon: "github" },
    { label: "SKILL.md", href: "/skill-files/skills/release-notes/SKILL.md" },
  ])
  assert.equal((page.meta?.source as Record<string, unknown>).License, "MIT")
  const skill = await html("skills/release-notes")
  assert.doesNotMatch(skill, /<h2[^>]*id="skill-source"/)
  assert.match(skill, /data-docs-presentation-item="source"[\s\S]*<dt>Revision<\/dt>/)
  assert.deepEqual(page.meta?.skillReferences, [
    { label: "Style", href: "./style/", description: "references/style.md" },
  ])
  assert.match(
    skill,
    /data-docs-presentation-item="references"[^>]*>(?:<!--[$/]-->)*<p[^>]*>References<\/p>(?:<!--[$/]-->)*<ul data-docs-presentation-links="list"><li><a href="\/skills\/release-notes\/style\/"/,
  )
  assert.doesNotMatch(skill, /href="#skill-source"/)
  const source = await markdown("/skills/release-notes/")
  assert.match(source, /## Source[\s\S]*\*\*Revision\*\*/)
  assert.match(source, /## References/)
})

test("React pages render the same presentation regions and supplement order", async (t) => {
  const root = await project(t, {
    "docs.config.ts": `export default { site: { title: "Components" } }`,
    "content/pages/select.md": `---
title: Select
links:
  - label: Base UI
    href: https://base-ui.com/react/components/select
dependencies: { "@ui-sdk/solid": "0.1.0" }
presentation:
  items:
    dependencies: { region: outline.after, label: Dependencies }
---

## Usage

Pick one value.

## Props

One prop.
`,
  })
  const { manifest, documents } = await compileWebPublication(root)
  const present = createPublishedDocumentPresenter(manifest)
  const page = renderToStaticMarkup(
    createElement(DocsPage, {
      page: { document: documents[0]!, ...present(documents[0]!) },
      presentation: { items: { links: { variant: "inline" } } },
    }),
  )
  assert.match(
    page,
    /data-docs-presentation="article.header"[\s\S]*data-docs-presentation-links="inline"/,
  )
  const rail = page.slice(page.indexOf('<aside class="outline"'))
  assert.match(
    rail,
    /data-docs-toc[\s\S]*data-docs-outline-supplement[\s\S]*<dt>@ui-sdk\/solid<\/dt>/,
  )
})

test("React pages write the tokens of the composed theme below host settings", async (t) => {
  const root = await project(t, {
    "docs.config.ts": `export default { site: { title: "Components" } }`,
    "content/pages/install.md": "# Install\n\nRun the installer.\n",
  })
  const { manifest, documents } = await compileWebPublication(root)
  const present = createPublishedDocumentPresenter(manifest)
  const page = { document: documents[0]!, ...present(documents[0]!) }
  const tokens = { colors: { accent: { light: "#7a3b12", dark: "#f0b27a" }, muted: "#6b5e52" } }
  const theme = composeThemes(uiSdkTheme, defineTheme({ tokens }))
  const render = (props: Partial<Parameters<typeof DocsPage>[0]>) =>
    renderToStaticMarkup(createElement(DocsPage, { page, ...props }))
  const style = (html: string) =>
    html.match(/<style data-docs-theme-tokens="">([\s\S]*?)<\/style>/)?.[1]

  assert.equal(style(render({})), undefined)
  assert.equal(style(render({ theme: uiSdkTheme })), undefined)
  const themed = render({ theme })
  assert.equal(style(themed), themeTokenStyles(resolveTheme({}, tokens)))
  assert.match(style(themed)!, /--docs-color-accent: #7a3b12;/)
  assert.ok(themed.indexOf("data-docs-theme-tokens") < themed.indexOf("data-docs-page"))

  const host = { tokens: { colors: { accent: "#123456" } } }
  const overridden = style(render({ theme, themeConfig: host }))!
  assert.equal(overridden, themeTokenStyles(resolveTheme(host, tokens)))
  assert.match(overridden, /--docs-color-accent: #123456;/)
  assert.match(overridden, /--docs-color-muted: #6b5e52;/)

  assert.match(style(render({ themeConfig: { palette: "blue" } }))!, /--docs-color-accent:/)
  assert.equal(style(render({ theme, themeConfig: false })), undefined)
  assert.equal(style(render({ theme, themeConfig: { cssMode: "none" } })), undefined)
})

test("a React Site applies composed theme tokens once in its stylesheet", async (t) => {
  const root = await project(t, {
    "docs.config.ts": `export default { site: { title: "Components", renderer: "react" } }`,
    "site/theme.tsx": `import { composeThemes, defineTheme, uiSdkTheme } from "@docs-sdk-dev/react/theme"
export default composeThemes(uiSdkTheme, defineTheme({ tokens: { colors: { accent: "#7a3b12" } } }))
`,
    "content/pages/install.md": "# Install\n\nRun the installer.\n",
  })
  const { html } = await build(root)
  const page = await html("install")
  assert.doesNotMatch(page, /data-docs-theme-tokens/)
  const styles = await Promise.all(
    [...page.matchAll(/<link rel="stylesheet" href="(\/assets\/[^"]+\.css)"/g)].map((match) =>
      readFile(join(root, "dist/site", match[1]!), "utf8"),
    ),
  )
  assert.match(styles.join("\n"), /--docs-color-accent:\s*#7a3b12/)
})

test("Site and React render a Markdown home hero with the same title, lead, and actions", async (t) => {
  const siteTitle = "Acme Developer Docs"
  const root = await project(t, {
    "docs.config.ts": `export default { site: { title: "${siteTitle}" } }`,
    "content/pages/welcome.md": `---
title: Welcome
description: Build and publish with Acme.
layout: home
actions:
  - text: Get started
    href: /guide/
  - text: Read the API
    href: /api/
---

## Overview

Start with this introduction.
`,
  })
  const { html } = await build(root)
  const { manifest, documents } = await compileWebPublication(root)
  const present = createPublishedDocumentPresenter(manifest)
  const document = documents.find((item) => item.route === "/welcome/")!
  const react = renderToStaticMarkup(
    createElement(DocsPage, { siteTitle, page: { document, ...present(document) } }),
  )
  for (const output of [await html("welcome"), react]) {
    const hero = output.match(/<header class="hero">([\s\S]*?)<\/header>/)?.[1] ?? ""
    assert.match(hero, /<h1>Acme Developer Docs<\/h1>/)
    assert.match(hero, /<p class="lead">Build and publish with Acme\.<\/p>/)
    assert.match(hero, /<a class="action" data-primary(?:="")? href="\/guide\/">Get started<\/a>/)
    assert.match(hero, /<a class="action" href="\/api\/">Read the API<\/a>/)
    assert.match(output, /Start with this introduction\./)
  }
})

test("configuration and environment references list only declared facts and never read real .env files", async (t) => {
  const root = await project(t, {
    "docs.config.ts": `import { configurationDocs, environmentDocs } from "@docs-sdk-dev/core/presets"
export default { site: { title: "Reference" }, extensions: [
  configurationDocs({ source: "content/app.schema.json" }),
  environmentDocs({ source: ".env.example" }),
] }`,
    "content/app.schema.json": JSON.stringify({
      type: "object",
      required: ["port"],
      definitions: {
        tls: {
          type: "object",
          properties: { cert: { type: "string", description: "Certificate path." } },
        },
      },
      properties: {
        port: { type: "integer", default: 3000, minimum: 1, description: "Listening port." },
        mode: { enum: ["fast", "safe"], description: "Execution mode." },
        tls: { $ref: "#/definitions/tls" },
      },
    }),
    ".env.example": "# Public API origin\nAPI_URL=https://api.example.com\n\nTOKEN=\n",
    ".env": "TOKEN=real-secret-value\n",
  })
  const { html, document, markdown } = await build(root)
  const configuration = await markdown("/configuration/")
  assert.match(
    configuration,
    /\| `port` \| `integer` \| Yes \| `3000` \| Listening port\. `minimum: 1` \|/,
  )
  assert.match(
    configuration,
    /\| `mode` \|\s+\|\s+\|\s+\| Execution mode\. One of `"fast"`, `"safe"`\. \|/,
  )
  assert.match(configuration, /\| `tls\.cert` \| `string` \|/)
  assert.equal(
    (document("/configuration/").meta?.source as Record<string, string>).File,
    "content/app.schema.json",
  )
  assert.match(await html("configuration"), /data-docs-presentation-item="source"/)

  const environment = await markdown("/environment/")
  assert.match(environment, /\| Name \| Example \| Description \|/)
  assert.match(environment, /\| `API_URL` \| `https:\/\/api\.example\.com` \| Public API origin \|/)
  assert.match(environment, /\| `TOKEN` \|\s+\|\s+\|/)
  assert.doesNotMatch(environment, /real-secret-value|Required|Default/)

  const { environmentDocs } = await import("@docs-sdk-dev/core/presets")
  assert.throws(() => environmentDocs({ source: ".env" }), /never from a real \.env file/)
  assert.throws(
    () => environmentDocs({ source: "config/.env.local" }),
    /never from a real \.env file/,
  )
})
