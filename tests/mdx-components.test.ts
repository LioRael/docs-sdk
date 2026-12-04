import test from "node:test"
import assert from "node:assert/strict"
import { componentRegistry, defineComponent, DocsError, inspectMdx } from "@docs-sdk-dev/core"
import { compileMarkdown } from "../packages/core/src/markdown.ts"

const since = defineComponent({
  name: "Since",
  props: { version: { type: "string", required: true } },
  markdown: ({ props }) => `*Since ${props.version}*`,
})
const counter = defineComponent({
  name: "Counter",
  props: {
    start: { type: "number" },
    tone: { type: "string", values: ["info", "warn"] },
    data: { type: "json" },
    open: { type: "boolean" },
  },
  markdown: ({ props, children }) => `${children}\n\nCounter starting at ${props.start ?? 0}.`,
  web: "site/counter.tsx",
})
const registry = componentRegistry([since, counter])
const compile = (text: string) =>
  compileMarkdown(text, "page.mdx", undefined, 1, undefined, undefined, registry)

test("a declared component becomes its Markdown projection in Markdown and a wrapper on the web", () => {
  const block = compile(
    'Intro.\n\n<Counter start={3} tone="info" data={{"a":[1]}} open>\nClick **here**.\n\n<Callout>\nNested.\n</Callout>\n</Counter>\n',
  )
  assert.equal(block.markdown, "Intro.\n\nClick **here**.\n\n> Nested.\n\nCounter starting at 3.")
  assert.match(
    block.html,
    /^<p>Intro\.<\/p>\n<div data-docs-component="Counter" data-docs-props="\{&#x26;quot;start&#x26;quot;|^<p>Intro\.<\/p>\n<div data-docs-component="Counter" data-docs-props="/,
  )
  assert.match(
    block.html,
    /<div data-docs-children="" hidden>[^]*<strong>here<\/strong>/,
    "an island receives its compiled children",
  )
  assert.deepEqual(block.islands, [{ name: "Counter", module: "site/counter.tsx", offset: 8 }])
  const react = componentRegistry([
    defineComponent({
      name: "Chart",
      markdown: () => "A chart.",
      web: "site/chart.tsx",
      framework: "react",
    }),
  ])
  assert.deepEqual(
    compileMarkdown("<Chart />\n", "c.mdx", undefined, 1, undefined, undefined, react).islands,
    [{ name: "Chart", module: "site/chart.tsx", framework: "react", offset: 0 }],
  )
  const frameworks = componentRegistry([
    defineComponent({
      name: "Poll",
      markdown: () => "A poll.",
      web: "site/poll.vue",
      framework: "vue",
    }),
    defineComponent({
      name: "Quiz",
      markdown: () => "A quiz.",
      web: "site/quiz.svelte",
      framework: "svelte",
    }),
    defineComponent({
      name: "Plain",
      markdown: () => "Plain.",
      web: "site/plain.tsx",
      framework: "solid",
    }),
  ])
  assert.deepEqual(
    compileMarkdown(
      "<Quiz />\n\n<Poll />\n\n<Plain />\n",
      "f.mdx",
      undefined,
      1,
      undefined,
      undefined,
      frameworks,
    ).islands,
    [
      { name: "Plain", module: "site/plain.tsx", offset: 20 },
      { name: "Poll", module: "site/poll.vue", framework: "vue", offset: 10 },
      { name: "Quiz", module: "site/quiz.svelte", framework: "svelte", offset: 0 },
    ],
    "an explicit solid framework is the default",
  )
  const props = /data-docs-props="([^"]*)"/
    .exec(block.html)![1]!
    .replaceAll("&#x22;", '"')
    .replaceAll("&quot;", '"')
  assert.deepEqual(JSON.parse(props), { start: 3, tone: "info", data: { a: [1] }, open: true })
  assert.deepEqual(
    block.losses
      .map((loss) => [loss.kind, loss.severity, loss.message])
      .filter(([kind]) => kind === "mdx-component"),
    [
      [
        "mdx-component",
        "info",
        "<Counter> is interactive on the web; Markdown shows its text projection.",
      ],
      ["mdx-component", "info", "<Callout> uses its static content projection."],
    ],
  )
})

test("a component used inside a line projects inline, in headings, emphasis and tables", () => {
  const result = compile(
    '## Retry <Since version="0.4" />\n\nA *note <Since version="1" />*.\n\n| A |\n| - |\n| <Since version="2" /> |\n',
  )
  assert.equal(
    result.markdown,
    "## Retry *Since 0.4*\n\nA *note _Since 1_*.\n\n| A         |\n| --------- |\n| *Since 2* |",
  )
  assert.match(
    result.html,
    /<h2 id="retry-since-04">Retry <span data-docs-component="Since" data-docs-props="[^"]*"><em>Since 0\.4<\/em><\/span><\/h2>/,
  )
  assert.equal(result.losses.length, 0, "a static inline component loses nothing")
})

test("an inline component's line break stays inside its phrasing wrapper", () => {
  const inline = componentRegistry([
    defineComponent({ name: "Break", markdown: () => "Line<br>Two" }),
  ])
  const result = compileMarkdown(
    "Read <Break /> now.",
    "page.mdx",
    undefined,
    1,
    undefined,
    undefined,
    inline,
  )
  assert.equal(result.markdown, "Read Line<br>Two now.")
  assert.match(result.html, /<span data-docs-component="Break"[^>]*>Line<br>Two<\/span>/)
})

test("props are literal and checked against the declaration, with the line", () => {
  const fails = (text: string, message: RegExp) =>
    assert.throws(
      () => compile(text),
      (error: unknown) =>
        error instanceof DocsError &&
        error.code === "DOCS_COMPONENT_PROPS" &&
        error.location.line === 3 &&
        message.test(error.message),
    )
  fails("Text.\n\n<Since />\n", /needs version/)
  fails("Text.\n\n<Since version={version} />\n", /is not a literal/)
  fails('Text.\n\n<Since version="1" extra="x" />\n', /has no prop extra/)
  fails('Text.\n\n<Counter start="3" />\n', /start is a number, not a string/)
  fails('Text.\n\n<Counter tone="loud" />\n', /tone is one of info, warn/)
  fails("Text.\n\n<Since {...props} />\n", /not a spread/)
  assert.throws(
    () => compile("<Unknown />\n"),
    (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
  )
  assert.throws(
    () => compile("<Counter>\nA <Unknown /> b.\n</Counter>\n"),
    (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
  )
})

test("projections must be Markdown text, one line when inline, and their failures name the element", () => {
  const broken = componentRegistry([
    defineComponent({
      name: "Broken",
      markdown: () => {
        throw new Error("boom")
      },
    }),
    defineComponent({ name: "Block", markdown: () => "One.\n\nTwo." }),
    defineComponent({ name: "Wrong", markdown: () => 3 as never }),
  ])
  const run = (text: string) =>
    compileMarkdown(text, "x.mdx", undefined, 1, undefined, undefined, broken)
  assert.throws(() => run("<Broken />\n"), /<Broken> markdown projection failed: boom/)
  assert.throws(
    () => run("A <Block /> b.\n"),
    /used inside a line, so its projection must be one line/,
  )
  assert.throws(() => run("<Wrong />\n"), /must return Markdown text/)
})

test("declarations are checked when the project loads, and inspectMdx reports declared components as supported", () => {
  const invalid = (definitions: unknown[], message: RegExp) =>
    assert.throws(
      () => componentRegistry(definitions as never, ["Callout"]),
      (error: unknown) =>
        error instanceof DocsError &&
        error.code === "DOCS_PROJECT_INVALID" &&
        message.test(error.message),
    )
  invalid([{ name: "lower", markdown: () => "" }], /capitalized/)
  invalid([{ name: "Callout", markdown: () => "" }], /built-in/)
  invalid([since, since], /Two components are named Since/)
  invalid([{ name: "X" }], /needs a markdown projection/)
  invalid([{ name: "X", markdown: () => "", web: "../x.tsx" }], /project-relative module/)
  invalid([{ name: "X", markdown: () => "", props: { a: { type: "date" } } }], /needs a type/)
  invalid(
    [{ name: "X", markdown: () => "", props: { a: { type: "number", values: ["1"] } } }],
    /values lists strings/,
  )
  invalid(
    [{ name: "X", markdown: () => "", web: "site/x.tsx", framework: "angular" }],
    /framework is solid, react, vue or svelte/,
  )
  invalid([{ name: "X", markdown: () => "", framework: "react" }], /framework needs a web module/)
  invalid(
    [{ name: "X", markdown: () => "", web: "site/x.tsx", framework: "vue" }],
    /web is a Vue single-file component \(\.vue\) for framework vue/,
  )
  invalid(
    [{ name: "X", markdown: () => "", web: "site/x.vue", framework: "svelte" }],
    /web is a Svelte component \(\.svelte\) for framework svelte/,
  )
  invalid(
    [{ name: "X", markdown: () => "", web: "site/x.svelte" }],
    /web is a JavaScript or TypeScript module .* for framework solid/,
  )
  invalid(
    [{ name: "X", markdown: () => "", web: "site/x.vue", framework: "react" }],
    /for framework react/,
  )
  assert.equal(
    componentRegistry([
      { name: "A", markdown: () => "", web: "site/a.vue", framework: "vue" },
      { name: "B", markdown: () => "", web: "site/b.svelte", framework: "svelte" },
    ]).size,
    2,
  )
  assert.deepEqual(
    inspectMdx('<Since version="1" />\n<Other />\n', { components: registry }).map((item) => [
      item.name,
      item.supported,
    ]),
    [
      ["Since", true],
      ["Other", false],
    ],
  )
})

test("docs dev recompiles pages that use a component when its projection code changes", async (t) => {
  const { cp, mkdir, mkdtemp, readFile, rm, writeFile } = await import("node:fs/promises")
  const { resolve } = await import("node:path")
  const { serveDev } = await import("../packages/cli/src/dev.ts")
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/dev-components-"))
  const server = await (async () => {
    await cp(resolve("tests/fixtures/components-site"), root, { recursive: true })
    return serveDev(root, { port: 0, log() {} })
  })()
  t.after(async () => {
    await server.close()
    await rm(root, { recursive: true, force: true })
  })
  const markdown = async () =>
    (await fetch(new URL("/content/guide/start/index.md", server.url))).text()
  assert.match(await markdown(), /Retries: 3\./)
  const config = resolve(root, "docs.config.ts")
  const next = server.next()
  await writeFile(
    config,
    (await readFile(config, "utf8")).replace("${props.label}: ", "${props.label} = "),
  )
  assert.equal((await next).type, "built")
  await server.settled()
  assert.match(
    await markdown(),
    /Retries = 3\./,
    "the edited projection is served, not a reused one",
  )
})

test("a Vue or Svelte component fails the web build with the packages to install when the project lacks them", async (t) => {
  const { mkdtemp, rm } = await import("node:fs/promises")
  const { join } = await import("node:path")
  const { tmpdir } = await import("node:os")
  const { buildSiteAssets } = await import("@docs-sdk-dev/site/adapter")
  // Outside the repository, so nothing resolves the workspace's own Vue or Svelte.
  const root = await mkdtemp(join(tmpdir(), "docs-components-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const [framework, module, packages] of [
    ["vue", "site/poll.vue", "@vitejs/plugin-vue and vue"],
    ["svelte", "site/poll.svelte", "@sveltejs/vite-plugin-svelte and svelte"],
  ] as const) {
    await assert.rejects(
      buildSiteAssets(root, join(root, "stage"), undefined, [], undefined, {
        components: { Poll: { module, framework } },
      }),
      (error: unknown) =>
        error instanceof DocsError &&
        error.code === "DOCS_COMPONENT_INVALID" &&
        error.message.includes(`Install ${packages} in this project`),
    )
  }
})

test("MDX inspection recognizes literal fact references and standalone document includes", () => {
  const source = [
    'See <Reference entity="component:button" /> and <Value ref="Button.props.size.default" />.',
    '<Include ref="guide/start" section="body" />',
    '<Include package="docs" export="start" />',
    '<Include ref="guide/start" extra="unsupported" />',
    'Inline <Include ref="guide/start" />.',
    '<Value ref="setting:size" select={dynamic} />',
  ].join("\n\n")
  assert.deepEqual(
    inspectMdx(source).map((item) => item.supported),
    [true, true, true, true, false, false, false],
  )
})

test("static route conditions preserve code samples, nested branches and unresolved host expressions", async () => {
  const { materializeFumadocsConditions } = await import("@docs-sdk-dev/core")
  const branch =
    '<show when={props.framework === "next" || props.framework === "astro" && props.locale !== "ja"}>'
  const unknown = "<show when={getFramework()}>Unknown</show>"
  const nested =
    branch + '\n\nCommon.\n\n<show when={props.framework !== "astro"}>Next only</show>\n\n</show>'
  const sample = "\n\n```mdx\n" + branch + "\nCode sample\n</show>\n```"
  const source = nested + "\n\n" + unknown + sample
  const next = materializeFumadocsConditions(source, { framework: "next", locale: "ja" })
  assert.match(next, /Common\.[\s\S]*Next only/)
  assert.ok(next.includes(unknown + sample))
  const astro = materializeFumadocsConditions(source, { framework: "astro", locale: "en" })
  assert.ok(astro.includes("Common.") && !astro.includes("Next only"))
  assert.ok(
    !materializeFumadocsConditions(source, { framework: "astro", locale: "ja" }).includes(
      "Common.",
    ),
  )
  assert.equal(materializeFumadocsConditions(source, {}), source)
})

test("MDX source ranges identify literal element attributes and leave opaque expressions unexpanded", () => {
  const source =
    '示例\n\n<Asset cwd name="a.ts" />\n\n<Asset name={path} />\n\n```mdx\n<Asset cwd />\n```'
  const [literal, expression, extra] = inspectMdx(source, { sourceRanges: true })
  assert.equal(
    source.slice(literal!.range!.start, literal!.range!.end),
    '<Asset cwd name="a.ts" />',
  )
  assert.deepEqual(literal!.literalAttributes, { cwd: true, name: "a.ts" })
  assert.equal(expression?.literalAttributes, undefined)
  assert.equal(extra, undefined)
  assert.equal(inspectMdx(source)[0]?.range, undefined)
})
