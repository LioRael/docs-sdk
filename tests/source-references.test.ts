import assert from "node:assert/strict"
import test from "node:test"
import { defineExample, source, webExampleVariants } from "@docs-sdk-dev/core"
import { components } from "@docs-sdk-dev/typescript"

test("typed component references resolve verified installed declarations and refuse version drift", async () => {
  const files: Record<string, string> = {
    "/node_modules/demo/package.json": JSON.stringify({
      name: "demo",
      version: "1.0.0",
      exports: { ".": { types: "./index.d.ts" } },
    }),
    "/node_modules/demo/index.d.ts":
      "export interface Props { title: string }; export declare function Button(props: Props): any;",
  }
  const context = {
    scope: "api",
    files: [],
    glob: () => [],
    stat: async () => undefined,
    read: async () => {
      throw Error("Unexpected project source read")
    },
    readDeclaration(path: string) {
      const text = files[path]
      return text === undefined ? undefined : { text, revision: "fixture-revision" }
    },
  }
  const ref = source.package("demo", { version: "1.0.0", export: "Button" })
  const {
    records: [entry],
  } = await components({ entry: ref }).load(context)
  assert.equal(entry?.id, "button")
  assert.equal(entry?.source, "node_modules/demo/index.d.ts")
  assert.ok(entry?.entities?.some((entity) => entity.type === "prop"))
  await assert.rejects(components({ entry: { ...ref, version: "2.0.0" } }).load(context), {
    code: "DOCS_SOURCE_REFERENCE",
  })
  await assert.rejects(components({ entry: { ...ref, export: "Absent" } }).load(context), {
    code: "DOCS_TYPESCRIPT_ENTRY",
  })
})
test("example definitions preserve named executable exports and portable content", () => {
  const example = defineExample({
    id: "basic",
    source: source.module("./examples/button.tsx", { export: "Primary" }),
    markdown: "Primary button.",
  })
  assert.equal(example.markdown, "Primary button.")
  assert.deepEqual(example.example, {
    id: "basic",
    source: "examples/button.tsx",
    export: "Primary",
  })
  assert.throws(() => source.file("../secret.ts"), { code: "DOCS_SOURCE_REFERENCE" })
})

test("example variants publish independent environments and version-neutral commands", () => {
  const define = (packages: readonly string[]) =>
    defineExample({
      id: "profile",
      markdown: "A preview.",
      variants: [
        {
          when: { platform: "web" },
          source: "example.tsx",
          setup: { environment: " Browser ", packages },
        },
        {
          when: { platform: "desktop" },
          source: "desktop.tsx",
          setup: { environment: "Desktop", packages: ["desktop-sdk"] },
        },
      ],
    })
  const variants = webExampleVariants(
    define(["@example/web", "@example/web", "browser-sdk"]).example.variants,
  )
  assert.deepEqual(variants?.find(({ context }) => context.platform === "web")?.setup, {
    environment: "Browser",
    packages: ["@example/web", "browser-sdk"],
    installCommands: {
      npm: "npm install @example/web browser-sdk",
      pnpm: "pnpm add @example/web browser-sdk",
      yarn: "yarn add @example/web browser-sdk",
      bun: "bun add @example/web browser-sdk",
    },
  })
  assert.equal(
    variants?.find(({ context }) => context.platform === "desktop")?.setup?.installCommands.npm,
    "npm install desktop-sdk",
  )
  assert.throws(() => define(["browser-sdk@1.2.3"]), { code: "DOCS_EXAMPLE_INVALID" })
  assert.throws(() => define(["browser-sdk; echo malformed"]), { code: "DOCS_EXAMPLE_INVALID" })
})

test("an MDX Example reference resolves the same named asset and keeps its fallback in portable reads", async () => {
  const { componentRegistry } = await import("@docs-sdk-dev/core")
  const example = defineExample({
    id: "button-basic",
    source: source.module("examples/button.tsx", { export: "Primary" }),
    markdown: "A **primary** button.",
    files: ["./examples/button.tsx", "examples/button.tsx"],
  })
  const registry = componentRegistry([], [], "docs.config.ts", [example])
  const { compileMarkdown } = await import("../packages/core/src/markdown.ts")
  const compiled = compileMarkdown(
    '<Example ref="button-basic" outline="Primary button" anchor="primary-example" />',
    "guide.mdx",
    undefined,
    1,
    undefined,
    undefined,
    registry,
  )
  assert.match(compiled.html, /data-docs-example="examples\/button.tsx"/)
  assert.deepEqual(example.example.files, ["examples/button.tsx"])
  assert.match(compiled.html, /data-docs-example-files=/)
  assert.match(compiled.markdown, /A \*\*primary\*\* button/)
  assert.deepEqual(compiled.embeddedExamples, [{ ...example.example, offset: 0 }])
  assert.match(compiled.html, /<div[^>]+\bid="primary-example"[^>]*>/)
  assert.deepEqual(
    compiled.outline?.map(({ anchor, kind }) => [anchor, kind]),
    [["primary-example", "example"]],
  )
  const playground = compileMarkdown(
    '<Playground ref="button-basic" outline="Try the button" anchor="try-button" />',
    "guide.mdx",
    undefined,
    1,
    undefined,
    undefined,
    registry,
  )
  assert.deepEqual(
    playground.outline?.map(({ anchor, kind }) => [anchor, kind]),
    [["try-button", "playground"]],
  )
  assert.throws(
    () =>
      compileMarkdown(
        '<Example ref="missing" />',
        "guide.mdx",
        undefined,
        1,
        undefined,
        undefined,
        registry,
      ),
    { code: "DOCS_EXAMPLE_INVALID" },
  )
})

test("registered islands preserve the named source export and legacy module path", async () => {
  const { componentRegistry } = await import("@docs-sdk-dev/core")
  const { compileMarkdown } = await import("../packages/core/src/markdown.ts")
  const registry = componentRegistry([
    {
      name: "Named",
      web: source.module("site/widgets.tsx", { export: "Panel" }),
      markdown: () => "Panel",
    },
    { name: "Legacy", web: "site/panel.tsx", markdown: () => "Legacy panel" },
  ])
  const page = compileMarkdown(
    "<Named />\n\n<Legacy />",
    "guide.mdx",
    undefined,
    1,
    undefined,
    undefined,
    registry,
  )
  assert.deepEqual(page.islands, [
    { name: "Legacy", module: "site/panel.tsx", offset: 11 },
    { name: "Named", module: "site/widgets.tsx", export: "Panel", offset: 0 },
  ])
})

test("an explicitly filtered component extracts real named properties from open or union props and rejects missing names", async () => {
  const declaration =
    "type Props = { [key: string]: unknown; action: string } | { action: number }; export declare function Button(props: Props): void;"
  const ctx = {
    scope: "ui",
    files: ["ui.d.ts"],
    glob: () => [],
    stat: async () => undefined,
    read: async () => ({ text: declaration, revision: "pin" }),
  }
  const options = { entry: "ui.d.ts", select: ["Button"] }
  await assert.rejects(components(options).load(ctx), /Expected concrete object props/)
  const {
    records: [record],
  } = await components({ ...options, props: { Button: ["action"] } }).load(ctx)
  assert.deepEqual(
    record?.entities?.filter((e) => e.type === "prop").map((e) => e.id),
    ["prop:ui/button#action"],
  )
  await assert.rejects(
    components({ ...options, props: { Button: ["sketch"] } }).load(ctx),
    /Missing selected prop sketch/,
  )
})

test("verification declarations inherit per variant without altering portable fallbacks or client descriptors", async () => {
  const { groupExamples, projectExample, webExampleVariants } = await import("@docs-sdk-dev/core")
  const checks = { types: true, build: true }
  const single = defineExample({
    id: "single",
    source: "site/single.tsx",
    markdown: "Static single.",
    verify: checks,
  })
  checks.build = false
  assert.deepEqual(single.example.verify, { types: true, build: true })
  const group = defineExample({
    id: "button",
    markdown: "Static group.",
    verify: { types: true, build: true },
    variants: [
      {
        when: { framework: "solid" },
        source: "site/solid.tsx",
        verify: { build: false, render: true },
        markdown: "Static Solid.",
      },
      { when: { framework: "react" }, source: "site/react.tsx" },
    ],
  })
  assert.deepEqual(group.example.verify, { types: true, build: true })
  const variants = group.example.variants!
  assert.deepEqual(
    variants.map((v) => v.verify),
    [
      { types: true, build: true },
      { types: true, build: false, render: true },
    ],
  )
  assert.equal(projectExample(group, { framework: "solid" }).markdown, "Static Solid.")
  assert.equal(projectExample(group, { framework: "other" }).markdown, "Static group.")
  assert.ok(webExampleVariants(variants)!.every((v) => !("verify" in v)))
  const nested = groupExamples("button", "Outer fallback.", [group], {
    types: false,
    render: false,
  })
  assert.deepEqual(
    nested.example.variants!.map((v) => v.verify),
    [
      { types: true, render: false, build: true },
      { types: true, render: true, build: false },
    ],
  )
  const legacy = defineExample({ id: "old", source: "old.tsx", markdown: "Still readable." })
  assert.ok(!("verify" in legacy.example))
  assert.ok(!("verify" in groupExamples("old", "Still readable.", [legacy]).example.variants![0]!))
})

test("malformed verification is rejected on an example, a group and a discovered candidate", async () => {
  const { examples } = await import("@docs-sdk-dev/core/sources")
  const entry = { id: "button", source: "button.tsx", markdown: "Static." }
  const invalid = { code: "DOCS_EXAMPLE_INVALID", location: { source: "button", field: "verify" } }
  for (const verify of [
    true,
    null,
    [],
    { types: "yes" },
    { build: null },
    { render: undefined },
    { test: true },
    new Date(),
  ]) {
    assert.throws(() => defineExample({ ...entry, verify: verify as never }), invalid)
    assert.throws(
      () =>
        defineExample({
          id: "button",
          markdown: "Static.",
          verify: verify as never,
          variants: [{ when: {}, source: entry.source }],
        }),
      invalid,
    )
    assert.throws(
      () =>
        defineExample({
          id: "button",
          markdown: "Static.",
          variants: [{ when: {}, source: entry.source, verify: verify as never }],
        }),
      invalid,
    )
  }
  const scan = (verify: unknown) =>
    examples({
      root: "site",
      discover: [
        () => [
          { id: "button", module: "button.tsx", markdown: "Static.", verify: verify as never },
        ],
      ],
    }).load({
      scope: "guide",
      files: ["site/button.tsx"],
      glob: () => ["site/button.tsx"],
      stat: async () => undefined,
      read: async () => ({ text: "export default () => null", revision: "r1" }),
    })
  assert.deepEqual((await scan({ types: true })).records[0]?.example?.example.verify, {
    types: true,
  })
  await assert.rejects(async () => scan({ render: 1 }), invalid)
})

test("example projections inherit contextual props and diagnose ambiguous or unreadable fallbacks", () => {
  const group = defineExample({
    id: "choice",
    projection: {
      markdown: ({ context, props }) =>
        String(props.label ?? context.framework ?? "Choose a framework."),
    },
    variants: [
      { when: { framework: "react" }, source: "demo.tsx", initialProps: { label: "React label" } },
      { when: { framework: "solid" }, source: "demo.tsx" },
      { when: { framework: "vue" }, source: "demo.tsx", markdown: "Existing Vue fallback" },
    ],
  })
  assert.equal(group.markdown, "Choose a framework.")
  assert.deepEqual(
    group.example.variants?.map((v) => v.markdown),
    ["React label", "solid", "Existing Vue fallback"],
  )
  for (const fields of [
    { markdown: "legacy", projection: { markdown: "new" } },
    { projection: { markdown: "new", semantic: [] } },
    { projection: { semantic: [{ type: "include", id: "another-page" }] } },
    { projection: { semantic: [] } },
    { projection: { markdown: " " } },
    { projection: {} },
  ]) {
    assert.throws(
      () =>
        defineExample({ id: "invalid", source: "demo.tsx", ...fields } as Parameters<
          typeof defineExample
        >[0]),
      { code: "DOCS_EXAMPLE_INVALID", location: { source: "invalid", field: "projection" } },
    )
  }
})
