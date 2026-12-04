import { inlineSource } from "@docs-sdk-dev/core/sources"
import { defineSource } from "@docs-sdk-dev/core/sources"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import {
  buildSemanticIndex,
  createCompiler,
  defineAccess,
  planAccessView,
  publicAccessView,
  readPage,
  requestAccessView,
} from "@docs-sdk-dev/core"
import { defineDocument } from "@docs-sdk-dev/core/authoring"
import { defineCollection, defineTemplate, extendTemplate } from "@docs-sdk-dev/core/authoring"
import { content } from "@docs-sdk-dev/core/content"
import { loadConfig } from "../packages/node/src/load-config.ts"
import { capture, digest, loadProject, project } from "../packages/node/src/project.ts"

const access = defineAccess({
  context: () => ({ member: true }),
  policies: {
    member: (context) => context.member,
    paid: async (context) => context.member,
    internal: () => false,
  },
})

test("Markdown and MDX preserve document, edition, section and restricted block rules", async () => {
  const markdown = [
    "---",
    "title: Plans",
    "access: member",
    "editionAccess: paid",
    "sectionAccess:",
    "  body: { all: [paid], any: [member, internal] }",
    "---",
    "",
    "Intro",
    "",
    "```txt",
    ':::restricted{access="example"}',
    "This directive is a literal example.",
    ":::",
    "```",
    "",
    ':::restricted{access="internal"}',
    "## Escalation",
    "",
    "Private escalation procedure.",
    ":::",
    "",
    "Public footer.",
  ].join("\n")
  for (const extension of ["md", "mdx"]) {
    const file = `guide/@locale=fr/plans.${extension}`
    const page = readPage(file, markdown, file)
    const document = await createCompiler(async () => ({ text: markdown, revision: "1" })).page(
      page,
    )
    assert.deepEqual(
      document.accessOrigins?.map(({ resource, rules }) => [resource.kind, rules]),
      [
        ["document", ["member"]],
        ["edition", ["paid"]],
      ],
    )
    const [body] = document.sections
    assert.deepEqual(body?.access, [{ all: ["paid"], any: ["member", "internal"] }])
    assert.deepEqual(
      body?.artifacts.map((item) => item.access),
      [undefined, ["internal"], undefined],
    )
    assert.match(body!.artifacts[0]!.markdown, /literal example/)
    assert.deepEqual(
      body!.artifacts[1]!.headings?.map((item) => item.text),
      ["Escalation"],
    )
    assert.match(body!.artifacts[2]!.markdown, /Public footer/)
  }
})

test("structured JSON and the Content API split access-protected blocks without losing their IDs", async () => {
  const file = "guide/plans.doc.json"
  const blocks = [
    { ...content.paragraph("Public overview."), blockId: "overview" },
    {
      ...content.restrict(content.paragraph("Member instructions."), access.rule("member")),
      blockId: "member-instructions",
    },
    { ...content.paragraph("Public footer."), blockId: "footer" },
  ]
  const json = JSON.stringify({ schemaVersion: 2, kind: "document", title: "Plans", blocks })
  const input = defineDocument({
    id: "plans",
    scope: "guide",
    title: "Plans",
    file: "plans.tsx",
    content: content.group(blocks),
  })
  const compiler = createCompiler(async () => ({ text: json, revision: "1" }))
  for (const page of [readPage(file, json, file), input]) {
    const [body] = (await compiler.page(page)).sections
    assert.deepEqual(
      body?.artifacts.map((item) => [item.blockId, item.access]),
      [
        [undefined, undefined],
        ["member-instructions", ["member"]],
        [undefined, undefined],
      ],
    )
    assert.doesNotMatch(body!.artifacts[0]!.markdown, /Member instructions/)
    assert.match(body!.artifacts[1]!.markdown, /Member instructions/)
  }
})

test("collections and nested template overrides keep every enclosing access rule", async () => {
  const base = defineTemplate<{ body: string }>({
    id: "base",
    source: "base.ts",
    sections: [
      {
        id: "body",
        access: "member",
        build: ({ data }) => ({ markdown: data.body }),
      },
    ],
  })
  const template = extendTemplate(base, {
    source: "extended.ts",
    sections: [
      {
        id: "body",
        access: "paid",
        build: ({ data }) => ({ markdown: data.body, access: "internal" }),
      },
    ],
  })
  const collection = defineCollection({
    id: "docs",
    scope: "guide",
    access: "member",
    template,
    from: inlineSource<never>([]),
  })
  const compiler = createCompiler(async () => ({ text: "", revision: "1" }))
  const [document] = await compiler.collection(
    collection,
    [
      {
        id: "start",
        title: "Start",
        access: "internal",
        data: { body: "Content" },
        sections: { body: { access: "paid" } },
        sectionAccess: { body: "internal" },
      },
    ],
    {
      definitionRevision: "1",
      config: { sections: { body: { access: "member" } } },
    },
  )
  assert.deepEqual(
    document?.accessOrigins?.map(({ resource, rules }) => [resource.kind, rules]),
    [
      ["document", ["internal"]],
      ["collection", ["member"]],
    ],
  )
  assert.deepEqual(document?.sections[0]?.access, ["member", "paid", "member", "internal", "paid"])
  assert.deepEqual(document?.sections[0]?.artifacts[0]?.access, ["internal"])
})

test("missing, unknown, unclosed and nested access rules fail compilation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-access-authoring-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const folder = join(root, "content/pages/guide")
  await mkdir(folder, { recursive: true })
  const invalid = async (text: string, expected: object, definition?: typeof access) => {
    await writeFile(join(folder, "start.md"), text)
    const config = await loadConfig(
      { access: definition },
      undefined,
      [],
      async () => {
        throw Error()
      },
      {},
    )
    await assert.rejects(project(await capture(root), config).compile(), expected)
  }
  await invalid("---\naccess: member\n---\n# Start\n\nPrivate", {
    code: "DOCS_ACCESS_INVALID",
    message: /Declare access/,
  })
  await invalid(
    "---\naccess: { any: [member, other] }\n---\n# Start\n\nPrivate",
    { code: "DOCS_ACCESS_INVALID", message: /Unknown access policy/ },
    access,
  )
  await invalid(
    '# Start\n\n:::restricted{access="member"}\nPrivate\n',
    { code: "DOCS_ACCESS_INVALID", message: /Close restricted content/ },
    access,
  )
  const compiler = createCompiler(async () => ({ text: "", revision: "1" }))
  const page = defineDocument({
    id: "start",
    scope: "guide",
    title: "Start",
    file: "plans.tsx",
    content: content.group([
      {
        type: "blockquote",
        blocks: [content.restrict(content.paragraph("Private"), "member")],
      },
    ]),
  })
  await assert.rejects(compiler.page(page), {
    code: "DOCS_ACCESS_UNSUPPORTED",
    message: /enclosing content block/,
  })
  assert.throws(
    () =>
      buildSemanticIndex([], {
        digest,
        entities: [
          {
            type: "fragment",
            id: "fragment:guide/loose",
            provenance: [],
            data: content.group([content.restrict(content.paragraph("Private"), "member")]),
          },
        ],
      }),
    { code: "DOCS_ACCESS_UNSUPPORTED" },
  )
})

test("a collection's source retains its policy when placed in a second scope or used by another producer", async () => {
  const source = defineSource({
    sourceId: "shared",
    load: ({ scope }: { scope: string }) => ({
      records: [
        {
          id: "runbook",
          title: "Runbook",
          data: { body: "Private" },
          document: defineDocument({
            id: "runbook",
            title: "Runbook",
            scope,
            file: "untracked.md",
            text: "Private",
          }),
          assets: [{ path: "runbook.txt", bytes: new Uint8Array([1]) }],
        },
      ],
    }),
  })
  const copy = defineSource({
    async load({ readSource }: import("@docs-sdk-dev/core/sources").SourceContext) {
      const [record] = (await readSource!(source)).records ?? []
      const data = record?.data
      if (!data) throw new Error("Missing source input")
      return {
        records: [
          {
            id: "copy",
            title: "Copy",
            data,
            document: defineDocument({
              id: "copy",
              title: "Copy",
              scope: "derived",
              file: "generated.md",
              text: data.body,
            }),
          },
        ],
      }
    },
  })
  const config = await loadConfig(
    {
      access,
      collections: [
        defineCollection({ id: "members", from: source, access: "member" }),
        defineCollection({ id: "alternative", from: source }),
        defineCollection({ id: "derived", from: copy }),
      ],
    },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const dispose = await config.prepareSources!(async () => ({ text: "", revision: "1" }), [])
  assert.deepEqual(
    dispose.pages.map((page) => page.accessOrigins?.map(({ resource }) => resource)),
    [
      [{ kind: "collection", id: "members", scope: "members" }],
      [{ kind: "collection", id: "members", scope: "members" }],
      [{ kind: "collection", id: "members", scope: "members" }],
    ],
  )
  assert.ok(dispose.assetAccess?.get("runbook.txt")?.includes("member"))
})

test("local MDX inclusion records its exact edition and native output keeps policy names out of facts", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-access-context-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const guide = join(root, "content/pages/guide")
  await mkdir(join(guide, "@locale=en"), { recursive: true })
  await mkdir(join(guide, "@locale=fr"), { recursive: true })
  await writeFile(join(guide, "@locale=en/steps.md"), "# Steps\n\nEnglish steps.")
  await writeFile(
    join(guide, "@locale=fr/steps.md"),
    "---\neditionAccess: member\n---\n# Étapes\n\nPrivate steps.",
  )
  await writeFile(
    join(guide, "@locale=en/copy.mdx"),
    '# Copy\n\n<Include ref="guide/steps" section="body" />',
  )
  await writeFile(
    join(guide, "@locale=en/native.doc.json"),
    JSON.stringify({
      kind: "document",
      schemaVersion: 2,
      title: "Native",
      blocks: [
        {
          type: "paragraph",
          blockId: "private",
          access: "member",
          children: [{ type: "text", value: "Private record" }],
        },
      ],
    }),
  )
  const definition = await loadConfig(
    { access },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const documents = await project(await capture(root), definition).compile()
  const include = documents.find((page) => page.identity.id === "copy")!.sections[0]!.artifacts[0]!
  assert.deepEqual(include.dependencyContexts, { "section:guide/steps#body": [{ locale: "en" }] })
  const native = documents.find((page) => page.identity.id === "native")!
  assert.deepEqual(native.sections[0]?.artifacts[0]?.access, ["member"])
  assert.doesNotMatch(JSON.stringify(native.entities), /member/)
})

test("native access follows protected body, aliased modules, facts and captured assets", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/native-access-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function put(path: string, contents: string) {
    const target = join(root, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, contents)
  }
  const guide = "content/pages/guide/"
  const restricted = guide + "restricted.tsx"
  const asset = "protected-assets/favicon.svg"
  const assetModule = "site/asset.tsx"
  const factModule = "site/fact.tsx"
  await put("package.json", '{"type":"module"}')
  await put(
    "docs.config.ts",
    `
    import { defineAccess, readPage } from "@docs-sdk-dev/core"
    export default {
      access: defineAccess({
        context: request => ({ member: request.headers.has("member") }),
        policies: { member: context => context.member },
      }),
      pages: [
        ["alias", "# Alias\\n\\nPortable alias.", "${restricted}"],
        ["asset", "# Asset\\n\\nPortable asset fallback.", "${assetModule}"],
        ["fact", "# Fact\\n\\nPortable fact fallback.", "${factModule}"],
      ].map(([name, body, module]) => ({
        ...readPage("guide/" + name + ".md", body, "${guide}" + name + ".md"),
        nativeView: { module, semantic: true },
      })),
    }
  `,
  )
  await put(
    restricted,
    `
    import { content } from "@docs-sdk-dev/core/content"
    export const body = content.group([
      content.paragraph("Visible procedure."),
      content.restrict(content.paragraph("Private procedure."), "member"),
    ])
    export default function Page() { return <article /> }
  `,
  )
  await put(guide + "alias.md", "# Alias\n\nPortable alias.")
  await put(guide + "asset.md", "# Asset\n\nPortable asset fallback.")
  await put(guide + "fact.md", "# Fact\n\nPortable fact fallback.")
  await put(asset, '<svg xmlns="http://www.w3.org/2000/svg"/>')
  await put(
    assetModule,
    `import favicon from "../${asset}"; export default () => <img src={favicon} />`,
  )
  await put(factModule, "export default () => <article />")
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  assert.ok(
    documents
      .find((page) => page.identity.id === "asset")
      ?.provenance.some((item) => item.source === asset),
  )
  const fact = documents.find((page) => page.identity.id === "fact")!
  fact.entities = [
    { id: "fragment:guide/fact", type: "fragment", provenance: [], data: {}, access: ["member"] },
  ]
  const plan = planAccessView(documents, {
    access: definition.access,
    assets: new Map([["/" + asset, ["member"]]]),
  })!
  assert.deepEqual(plan.protectedNativeModules, [restricted, assetModule, factModule].sort())
  assert.ok(plan.privateSources.includes(restricted))
  const publicView = publicAccessView(plan, documents)
  assert.equal(publicView.documents.length, 4)
  assert.ok(publicView.documents.every((page) => page.nativeView === undefined))
  assert.equal(
    publicView.documents.find((page) => page.identity.id === "restricted")?.sections[0]?.artifacts
      .length,
    1,
  )
  assert.equal(publicView.allowsAsset("/" + asset), false)
  const deny = await requestAccessView(
    plan,
    documents,
    definition.access!,
    new Request("https://docs.invalid"),
  )
  assert.ok(deny.documents.every((page) => page.nativeView === undefined))
  const accept = await requestAccessView(
    plan,
    documents,
    definition.access!,
    new Request("https://docs.invalid", { headers: { member: "yes" } }),
  )
  assert.equal(accept.account, undefined)
  assert.ok(accept.documents.every((page) => page.nativeView !== undefined))
  assert.equal(
    accept.documents.find((page) => page.identity.id === "restricted")?.sections[0]?.artifacts
      .length,
    2,
  )
  assert.equal(accept.allowsAsset("/" + asset), true)
})
