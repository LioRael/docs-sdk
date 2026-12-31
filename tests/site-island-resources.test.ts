import assert from "node:assert/strict"
import { test } from "node:test"
import type { Document } from "@docs-sdk-dev/core"
import { compileMarkdown } from "../packages/core/src/markdown.ts"
import { exampleSnapshotOnlyMarkup } from "../packages/site/assets/render-html.ts"
import { planPageResources } from "../packages/site/assets/page-resources.ts"
import {
  compileGeneratedStyle,
  featureRuleOwners,
  needsWholeRendererStyles,
  partitionRendererStylesheet,
  rendererStylePlan,
} from "../packages/site/src/style-graph.ts"
import { staticChunkClosure } from "../packages/site/src/chunk-closure.ts"

test("native file tree snapshots leave the toolbar and mixed controls inert", () => {
  const preview = (attrs: string, extra = "") =>
    exampleSnapshotOnlyMarkup(
      `<div data-docs-example-prerender="" inert aria-hidden="true"><div class="playground-toolbar">Code</div><div class="example-body"><div ${attrs}><details><summary>src</summary><a href="/guide/">Guide</a></details></div>${extra}</div></div>`,
    )
  const tree = preview("data-docs-native-details")
  assert.match(tree, /<div data-docs-example-prerender="only">/)
  assert.match(tree, /class="playground-toolbar" inert/)
  for (const markup of [
    preview(""),
    preview("data-docs-file-list", "<button>Run</button>"),
    preview("data-docs-native-details", '<div tabindex="0"></div>'),
  ])
    assert.match(markup, /data-docs-example-prerender="only" inert="" aria-hidden="true"/)
})

test("the Site chunk graph follows only static imports and keeps shared CSS order", () => {
  const result = staticChunkClosure(["example", "runtime"], {
    example: { file: "example.js", imports: ["left", "right"], css: ["example.css"] },
    left: { file: "left.js", imports: ["shared"], css: ["left.css"] },
    right: { file: "right.js", imports: ["shared", "runtime"], css: ["shared.css", "right.css"] },
    runtime: { file: "runtime.js", imports: ["right"], css: ["runtime.css"] },
    shared: {
      file: "shared.js",
      imports: ["bare-runtime-package"],
      css: ["shared.css"],
      assets: ["icon.svg"],
    },
    lazy: { file: "lazy.js", css: ["lazy.css"] },
  })
  assert.deepEqual(result, {
    modules: ["shared.js", "left.js", "runtime.js", "right.js", "example.js"],
    css: ["shared.css", "left.css", "runtime.css", "right.css", "example.css"],
    assets: ["icon.svg"],
  })
})

test("native stylesheet closures stay route-local while unknown SSR branches retain their CSS", () => {
  const result = rendererStylePlan(
    {
      renderer: {
        file: "renderer.js",
        isEntry: true,
        imports: ["shared"],
        dynamicImports: ["one", "two", "theme", "scope"],
      },
      shared: { file: "shared.js", css: ["shared.css"] },
      theme: { file: "theme.js", css: ["theme.css"] },
      scope: { file: "scope.js", imports: ["shared"], css: ["scope.css"] },
      one: { file: "one.js", imports: ["shared"], css: ["one.css"], dynamicImports: ["child"] },
      two: { file: "two.js", css: ["two.css"] },
      child: { file: "child.js", css: ["child.css"] },
    },
    ["one", "two"],
    [],
    ["scope"],
  )
  assert.deepEqual(result, {
    shell: ["shared.css", "theme.css"],
    native: { one: ["one.css", "child.css"], two: ["two.css"] },
    scoped: { scope: ["scope.css"] },
  })
})

test("only authored lists and previews with a list dependency need content list styles", () => {
  const assets: Parameters<typeof planPageResources>[1] = {
    script: "/entry.js",
    styles: ["/lists.css"],
    featureStyles: { "/lists.css": "content-lists" },
    contentListModules: ["files.js"],
    islandResources: {
      revision: "r",
      examples: {},
      components: {
        Files: { revision: "r", files: [{ href: "files.js", kind: "module" }] },
        Other: { revision: "r", files: [{ href: "other.js", kind: "module" }] },
      },
    },
  } as const
  const plan = (html: string, name?: string) =>
    planPageResources(
      {
        identity: { dimensions: {} },
        sections: [{ artifacts: [{ html, markdown: "", islands: name ? [{ name }] : [] }] }],
      } as Document,
      assets,
      { customRenderers: false, restricted: false, inlineExamples: false },
    ).styles.map(({ href }) => href)
  assert.deepEqual(plan("<p>Text</p>"), [])
  assert.deepEqual(plan("<ul data-docs-file-list></ul>"), ["/lists.css"])
  assert.deepEqual(plan("<ul data-docs-cards></ul>"), ["/lists.css"])
  assert.deepEqual(plan("", "Files"), ["/lists.css"])
  assert.deepEqual(plan("", "Other"), [])
})

test("the page plan bundles disclosure styles only with a sidebar that uses them", () => {
  const featureStyles = {
    "/theme.css": "theme",
    "/components.css": "document-components",
    "/callout.css": "callout",
    "/sidebar.css": "sidebar-theme",
    "/sidebar-components.css": "sidebar-document-components",
    "/combined.css": "document-components-callout",
    "/sidebar-combined.css": "sidebar-document-components-callout",
  } as const
  const assets = { featureStyles, styles: Object.keys(featureStyles) }
  const plan = (html: string, sidebarDisclosure: boolean) =>
    planPageResources({ sections: [{ artifacts: [{ html }] }] } as Document, assets, {
      customRenderers: false,
      inlineExamples: false,
      restricted: false,
      sidebarDisclosure,
    }).styles.map(({ href }) => href)

  assert.deepEqual(plan("", false), ["/theme.css"])
  assert.deepEqual(plan("", true), ["/sidebar.css"])
  assert.deepEqual(plan("<div data-docs-cards></div>", false), ["/components.css"])
  assert.deepEqual(plan("<div data-docs-cards></div>", true), ["/sidebar-components.css"])
  assert.deepEqual(plan("<blockquote data-docs-callout></blockquote>", false), [
    "/theme.css",
    "/callout.css",
  ])
  assert.deepEqual(plan("<blockquote data-docs-callout></blockquote>", true), [
    "/callout.css",
    "/sidebar.css",
  ])
  const calloutAndCards = "<blockquote data-docs-callout></blockquote><ul data-docs-cards></ul>"
  assert.deepEqual(plan(calloutAndCards, false), ["/combined.css"])
  assert.deepEqual(plan(calloutAndCards, true), ["/sidebar-combined.css"])
})

test("document panel styling is requested only for panels or opaque custom renderers", () => {
  const plan = (html: string, customRenderers = false, example = false) =>
    planPageResources(
      { sections: [{ artifacts: [{ html, example }] }] } as unknown as Document,
      { featureStyles: { "/panel.css": "document-panel" }, styles: ["/panel.css"] },
      { customRenderers, inlineExamples: false, restricted: false },
    ).styles.map(({ href }) => href)

  assert.deepEqual(plan("<p>Plain guide</p>"), [])
  assert.deepEqual(plan("<p>Example without a panel</p>", false, true), [])
  assert.deepEqual(plan('<article data-docs-surface="panel"></article>'), ["/panel.css"])
  assert.deepEqual(plan("", true), ["/panel.css"])
})

test("the page plan shares one stylesheet when the header and outline both need motion", () => {
  const featureStyles = {
    "/dimensions.css": "dimensions",
    "/header.css": "dimension-motion",
    "/outline.css": "outline-range",
    "/combined.css": "dimension-motion-outline",
  } as const
  const assets = { featureStyles, styles: Object.keys(featureStyles) }
  const plan = (integratedDimensions: boolean, outlineRange: boolean) =>
    planPageResources(
      { identity: { scope: "fixture", id: "guide", dimensions: {} }, sections: [] },
      assets,
      {
        customRenderers: false,
        inlineExamples: false,
        restricted: false,
        integratedDimensions,
        outlineRange,
      },
    ).styles.map(({ href, deferred }) => ({ href, deferred }))

  assert.deepEqual(plan(true, true), [{ href: "/combined.css", deferred: false }])
  assert.deepEqual(plan(true, false), [{ href: "/header.css", deferred: false }])
  assert.deepEqual(plan(false, true), [
    { href: "/dimensions.css", deferred: true },
    { href: "/outline.css", deferred: false },
  ])
})

test("reading selectors use dimension styles without activating unrelated chrome", () => {
  const featureStyles = {
    "/article.css": "article",
    "/header.css": "dimension-motion",
    "/outline.css": "dimension-motion-outline",
    "/combined.css": "article-dimension-motion-outline",
    "/chrome.css": "chrome-controls",
  } as const
  const plan = (html: string, grouped = false) =>
    planPageResources(
      { identity: { dimensions: {} }, sections: [{ artifacts: [{ html }] }] } as Document,
      { featureStyles, styles: Object.keys(featureStyles) },
      {
        customRenderers: false,
        restricted: false,
        inlineExamples: false,
        integratedDimensions: true,
        outlineRange: true,
        chrome: { selectors: ["framework"], selectorStyle: grouped ? "group" : "separate" },
      },
    )
      .styles.filter((style) => !style.deferred)
      .map((style) => style.href)
  assert.deepEqual(plan("<p>Plain</p>"), ["/outline.css"])
  assert.deepEqual(plan("<pre>Code</pre>"), ["/combined.css"])
  assert.deepEqual(plan("<pre>Code</pre>", true), ["/combined.css", "/chrome.css"])
})

test("the page plan selects styles and optional runtime from compiled content", () => {
  const assets = {
    script: "/assets/bootstrap.js",
    styles: [
      "/assets/shell.css",
      "/assets/article.css",
      "/assets/twoslash.css",
      "/assets/overrides.css",
    ],
    featureStyles: {
      "/assets/article.css": "article" as const,
      "/assets/twoslash.css": "twoslash" as const,
    },
    diagramScript: "/assets/diagram.js",
  }
  const options = { customRenderers: false, restricted: false, inlineExamples: false }
  const plan = (artifacts: { html: string }[], customRenderers = false) =>
    planPageResources(
      { identity: { dimensions: {} }, sections: [{ artifacts }] } as Document,
      assets,
      { ...options, customRenderers },
    )
  assert.deepEqual(
    plan([]).styles.map(({ href }) => href),
    ["/assets/shell.css", "/assets/overrides.css"],
  )
  for (const html of [
    "<table><tr><td>Cell</td></tr></table>",
    "<p>Inline <code>example</code></p>",
    "<blockquote>Quote</blockquote>",
    "<hr>",
    "<details><summary>Details</summary></details>",
    "<video></video>",
    "<audio></audio>",
    '<div class="docs-tabs" data-docs-tabs>Tabs</div>',
    '<div data-docs-accordions="">Accordion</div>',
    "<ol data-docs-steps><li>Step</li></ol>",
    "<ul data-docs-file-list><li>File</li></ul>",
  ]) {
    assert.deepEqual(
      plan([{ html }]).styles.map(({ href }) => href),
      ["/assets/shell.css", "/assets/article.css", "/assets/overrides.css"],
    )
  }
  assert.equal(plan([]).diagramScript, undefined)
  assert.deepEqual(
    plan([{ html: '<pre data-docs-twoslash=""><code>type</code></pre>' }]).styles.map(
      ({ href }) => href,
    ),
    assets.styles,
  )
  assert.equal(
    plan([{ html: '<pre><code class="language-mermaid">graph</code></pre>' }]).diagramScript,
    assets.diagramScript,
  )
  assert.deepEqual(
    plan([], true).styles.map(({ href }) => href),
    assets.styles,
  )
})

test("ordered stylesheet partitions preserve foreign rules and only select recognized feature rules", () => {
  const feature = "[data-docs-twoslash] [data-docs-type]:focus-visible { outline: 2px solid red; }"
  const owners = featureRuleOwners(new Map([["twoslash", feature]]))
  const scope = compileGeneratedStyle(feature)
  const leading = '/*! license */\n@layer tokens;\n.demo::before{content:"😀"}'
  const trailing = "\n@layer theme{[data-docs-type]{color:blue}}"
  const css = leading + scope + trailing
  const chunks = partitionRendererStylesheet(css, owners)
  assert.deepEqual(
    chunks.map(({ feature }) => feature),
    [undefined, "twoslash", undefined],
  )
  assert.equal(chunks.map(({ css }) => css).join(""), css)
  assert.equal(chunks[0]?.css, leading)
  assert.equal(chunks[2]?.css, trailing.trimStart())
  assert.deepEqual(partitionRendererStylesheet('@namespace url("urn:svg");' + scope, owners), [
    { css: '@namespace url("urn:svg");' + scope },
  ])
  assert.deepEqual(
    partitionRendererStylesheet(scope + "/*# sourceMappingURL=styles.map */", owners),
    [{ css: scope + "/*# sourceMappingURL=styles.map */" }],
  )
  assert.equal(
    partitionRendererStylesheet(scope.replace("red", "blue"), owners)[0]?.feature,
    undefined,
  )
})

test("the footer menu follows the optional shell in built-in and custom layouts", () => {
  const plan = (
    options: Pick<Parameters<typeof planPageResources>[2], "chrome" | "standaloneFooter">,
  ) =>
    planPageResources(
      { sections: [] } as unknown as Document,
      {
        featureStyles: { "/chrome.css": "chrome-controls" },
        styles: ["/chrome.css"],
      },
      {
        customRenderers: false,
        inlineExamples: false,
        restricted: false,
        ...options,
      },
    )
      .styles.filter((style) => !style.deferred)
      .map((style) => style.href)
  assert.deepEqual(plan({}), [])
  assert.deepEqual(plan({ chrome: { footer: "fixed" } }), ["/chrome.css"])
  assert.deepEqual(plan({ chrome: { mobileFooter: "scroll" } }), ["/chrome.css"])
  assert.deepEqual(plan({ chrome: { footerAgentResources: "on" } }), ["/chrome.css"])
  assert.deepEqual(plan({ standaloneFooter: true }), ["/chrome.css"])
})

test("an explicit separate dimension style defers optional chrome rules", () => {
  const featureStyles = { "/chrome.css": "chrome-controls" } as const
  const assets = { featureStyles, styles: ["/chrome.css"] }
  const plan = (selectorStyle?: "separate" | "group") =>
    planPageResources({ sections: [] } as unknown as Document, assets, {
      customRenderers: false,
      inlineExamples: false,
      restricted: false,
      chrome: { selectorStyle },
    }).styles
  assert.deepEqual(plan(), [])
  assert.deepEqual(plan("separate"), [
    { href: "/chrome.css", feature: "chrome-controls", deferred: true },
  ])
  assert.deepEqual(plan("group"), [
    { href: "/chrome.css", feature: "chrome-controls", deferred: false },
  ])
})

test("only self-contained plugin clients allow route-scoped renderer styles", () => {
  const selfContained = { client: "site/reader.ts", clientStyles: "self-contained" } as const
  assert.equal(needsWholeRendererStyles({}), false)
  assert.equal(needsWholeRendererStyles({ themePlugins: [selfContained] }), false)
  assert.equal(needsWholeRendererStyles({ themePlugins: [{ client: "site/custom.ts" }] }), true)
  const themePlugins = [selfContained, { client: "site/custom.ts" }]
  assert.equal(needsWholeRendererStyles({ themePlugins }), true)
  assert.equal(needsWholeRendererStyles({ themePlugins: [selfContained], vite: {} }), true)
  assert.equal(
    needsWholeRendererStyles({ themePlugins: [selfContained], local: { client: true } }),
    true,
  )
  assert.equal(
    needsWholeRendererStyles({ themePlugins: [selfContained], themeClientPackage: "theme/client" }),
    true,
  )
})

test("compiler render kinds declare article resources while opaque HTML still works", () => {
  const assets = {
    styles: ["/article.css", "/tables.css", "/media.css"],
    featureStyles: {
      "/article.css": "article",
      "/tables.css": "article-tables",
      "/media.css": "media",
    } as const,
  }
  const options = { customRenderers: false, restricted: false, inlineExamples: false }
  const plan = (
    html: string,
    renderKinds?: Document["sections"][number]["artifacts"][number]["renderKinds"],
  ) =>
    planPageResources(
      {
        identity: { dimensions: {} },
        sections: [{ artifacts: [{ html, renderKinds }] }],
      } as Document,
      assets,
      options,
    ).styles.map(({ href }) => href)
  const compileKinds = (markdown: string) => {
    const compiled = compileMarkdown(
      markdown,
      "resources.md",
      undefined,
      1,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
    )
    return "renderKinds" in compiled ? compiled.renderKinds : undefined
  }

  // A future renderer may emit a different representation of these same semantic nodes.
  const placeholder = "<p>Rendered without recognizable tags.</p>"
  assert.deepEqual(plan(placeholder, compileKinds("| column |\n| --- |\n| cell |")), [
    "/article.css",
    "/tables.css",
  ])
  assert.deepEqual(plan(placeholder, compileKinds("> A quote with `inline code`.")), [
    "/article.css",
  ])
  assert.deepEqual(plan(placeholder, compileKinds("![Alt text](/image.png)")), ["/media.css"])
  assert.deepEqual(plan(placeholder, compileKinds("Ordinary prose.")), [])
  assert.deepEqual(plan("<table></table><picture></picture>", compileKinds("Opaque content.")), [
    "/article.css",
    "/tables.css",
    "/media.css",
  ])
  const bundled = {
    styles: [...assets.styles, "/combined.css"],
    featureStyles: { ...assets.featureStyles, "/combined.css": "article-tables-media" } as const,
  }
  const requested = (html: string) =>
    planPageResources(
      { identity: { dimensions: {} }, sections: [{ artifacts: [{ html }] }] } as Document,
      bundled,
      options,
    ).styles.map(({ href }) => href)
  assert.deepEqual(requested("<table></table><picture></picture>"), [
    "/article.css",
    "/combined.css",
  ])
  assert.deepEqual(requested("<table></table>"), ["/article.css", "/tables.css"])
  assert.deepEqual(requested("<picture></picture>"), ["/media.css"])
})
