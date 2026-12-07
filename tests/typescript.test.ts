import test from "node:test"
import assert from "node:assert/strict"
import { DocsError } from "@docs-sdk-dev/core"
import { componentEntities, extractComponent } from "../packages/typescript/src/index.ts"
import { presetTextFor, propsTable } from "../packages/solid/src/component-reference.ts"

const extract = (text: string, name = "Button") =>
  extractComponent(async () => ({ text, revision: "r" }), { source: "button.tsx", export: name })
const props = async (text: string, name?: string) =>
  (await extract(text, name)).props.map(
    (prop) => `${prop.name}${prop.required ? "" : "?"}:${prop.type}`,
  )

test("components can be functions, arrow or function expression consts, or consts typed with a generic props argument", async () => {
  const types =
    "interface ButtonProps {\n  /** The label. */\n  label: string\n  disabled?: boolean\n}\n"
  const expected = ["label:string", "disabled?:boolean"]
  assert.deepEqual(
    await props(types + "export function Button(props: ButtonProps) { return null }"),
    expected,
  )
  assert.deepEqual(
    await props(types + "export const Button = (props: ButtonProps) => null"),
    expected,
  )
  assert.deepEqual(
    await props(types + "export const Button = function (props: ButtonProps) { return null }"),
    expected,
  )
  assert.deepEqual(
    await props(types + "export const Button: Component<ButtonProps> = props => null"),
    expected,
  )
  assert.deepEqual(
    await props(types + "const Button = (props: ButtonProps) => null\nexport { Button }"),
    expected,
  )
  const arrow = await extract(types + "export const Button = (props: ButtonProps) =>\n  null\n")
  assert.deepEqual(
    [arrow.propsType, arrow.range, arrow.props[0]!.description, arrow.props[0]!.range],
    ["ButtonProps", { start: 6, end: 7 }, "The label.", { start: 3, end: 3 }],
  )
})

test("props may be a type alias of an object type, and interfaces include props from local bases first", async () => {
  assert.deepEqual(
    await props(
      "type ButtonProps = {\n  label: string\n  size?: 'sm' | 'lg'\n}\nexport const Button = (props: ButtonProps) => null",
    ),
    ["label:string", "size?:'sm' | 'lg'"],
  )
  const extended = [
    "interface Base { id: string; label?: string }",
    "type Sized = { size: number }",
    "interface ButtonProps extends Base, Sized, JSX.HTMLAttributes<HTMLButtonElement> { label: string; onPress?: () => void }",
    "export function Button(props: ButtonProps) { return null }",
  ].join("\n")
  // A redeclared prop replaces the inherited one in place; bases from other modules are not read.
  assert.deepEqual(await props(extended), [
    "id:string",
    "label:string",
    "size:number",
    "onPress?:() => void",
  ])
})

test("shared ancestors in a multilevel diamond contribute props once", async () => {
  const extended = [
    "interface Root { value: string | number; id: string }",
    "interface Left extends Root { value: string }",
    "interface Middle extends Root { middle: boolean }",
    "interface Right extends Middle { right: number }",
    "interface ButtonProps extends Left, Right { label: string }",
    "export function Button(props: ButtonProps) { return null }",
  ].join("\n")
  assert.deepEqual(await props(extended), [
    "value:string",
    "id:string",
    "middle:boolean",
    "right:number",
    "label:string",
  ])
})

test("other shapes are reported rather than guessed", async () => {
  const cases: [string, RegExp][] = [
    [
      "interface ButtonProps { a: string }\nfunction Button(props: ButtonProps) { return null }",
      /exported component Button/,
    ],
    ["interface ButtonProps { a: string }\nexport const Button = 1", /props to be typed/],
    ["export function Button(props: { a: string }) { return null }", /props to be typed/],
    ["export function Button(props: Imported) { return null }", /Imported to be a local interface/],
    [
      "type ButtonProps = A & { a: string }\nexport function Button(props: ButtonProps) { return null }",
      /ButtonProps to be a local interface/,
    ],
    [
      "interface ButtonProps extends Other { a: string }\ninterface Other extends ButtonProps {}\nexport function Button(props: ButtonProps) { return null }",
      /extends itself/,
    ],
  ]
  for (const [text, message] of cases)
    await assert.rejects(
      extract(text),
      (error: unknown) =>
        error instanceof DocsError &&
        error.code === "DOCS_COMPONENT_PROPS" &&
        message.test(error.message),
      text,
    )
})

test("@default and @deprecated tags become prop facts and table columns only when present", async () => {
  const component = await extract(
    [
      "interface ButtonProps {",
      '  /** Visual size. Matches {@link Sizes}.\n   * @default "md"\n   */',
      "  size?: string",
      "  /** @deprecated Use `size`. */",
      "  small?: boolean",
      "  /** Click handler. */",
      "  onPress: () => void",
      "}",
      "export function Button(props: ButtonProps) { return null }",
    ].join("\n"),
  )
  assert.deepEqual(
    component.props.map(({ range: _, ...prop }) => prop),
    [
      {
        name: "size",
        type: "string",
        required: false,
        description: "Visual size. Matches {@link Sizes}.",
        default: '"md"',
      },
      {
        name: "small",
        type: "boolean",
        required: false,
        description: "",
        deprecated: "Use `size`.",
      },
      { name: "onPress", type: "() => void", required: true, description: "Click handler." },
    ],
  )
  assert.equal(
    propsTable(component.props),
    [
      "| Prop | Type | Required | Default | Description |",
      "| --- | --- | --- | --- | --- |",
      '| `size` | `string` | No | `"md"` | Visual size. Matches {@link Sizes}. |',
      "| `small` | `boolean` | No |  | **Deprecated.** Use `size`. |",
      "| `onPress` | `() => void` | Yes |  | Click handler. |",
    ].join("\n"),
  )
  assert.equal(
    propsTable(component.props.slice(2)).split("\n")[0],
    "| Prop | Type | Required | Description |",
  )
})

test("quoted prop names read as their text, and method signatures are function-typed props", async () => {
  const component = await extract(
    [
      "interface ButtonProps {",
      '  "aria-label"?: string',
      "  /** Called on press. */",
      "  onPress(event: Event): void",
      "  format?<T>(value: T): string",
      "  label: string",
      "}",
      "export function Button(props: ButtonProps) { return null }",
    ].join("\n"),
  )
  assert.deepEqual(
    component.props.map((prop) => [prop.name, prop.type, prop.required, prop.description]),
    [
      ["aria-label", "string", false, ""],
      ["onPress", "(event: Event) => void", true, "Called on press."],
      ["format", "<T>(value: T) => string", false, ""],
      ["label", "string", true, ""],
    ],
  )
  const { ids } = componentEntities(component, { id: "component:ui/button" })
  assert.equal(ids.props["aria-label"], "prop:ui/button#aria-label")
})

test("types with backticks keep them in the props table", () => {
  const row = propsTable([
    { name: "width", type: "`${number}px`", required: false, description: "Width." },
  ]).split("\n")[2]
  assert.equal(row, "| `width` | `` `${number}px` `` | No | Width. |")
})

test("preset text follows the edition's locale, falls back by language then to English, and takes checked overrides", () => {
  assert.equal(presetTextFor(undefined).required, "Required")
  assert.equal(presetTextFor("fr").required, "Requise")
  assert.equal(presetTextFor("fr-CA").yes, "Oui", "a regional locale uses its language")
  assert.equal(presetTextFor("de").prop, "Prop", "a locale without built-in text uses English")
  const overrides = { fr: { required: "Obligatoire" }, "fr-CA": { yes: "Ouais" } }
  assert.deepEqual(
    [
      presetTextFor("fr-CA", overrides).required,
      presetTextFor("fr-CA", overrides).yes,
      presetTextFor("fr", overrides).yes,
    ],
    ["Obligatoire", "Ouais", "Oui"],
    "language overrides apply to its regions; a region's own override wins",
  )
  assert.throws(() => presetTextFor("fr", { fr: { requred: "x" } as never }), {
    code: "DOCS_TEMPLATE_INVALID_CONFIG",
    message: /text\.fr\.requred/,
  })
  const french = propsTable(
    [{ name: "small", type: "boolean", required: false, description: "", deprecated: "Use size." }],
    presetTextFor("fr"),
  )
  assert.equal(
    french,
    "| Propriété | Type | Requise | Description |\n| --- | --- | --- | --- |\n| `small` | `boolean` | Non | **Obsolète.** Use size. |",
  )
})

test("a host Program resolves a public alias and inherited props into independent facts with original locations", async () => {
  const ts = (await import("typescript")).default
  const { createHash } = await import("node:crypto")
  const { extractProgramComponent, componentEntities } = await import("@docs-sdk-dev/typescript")
  const { buildSemanticIndex } = await import("@docs-sdk-dev/core")
  const { createSemanticReader } = await import("@docs-sdk-dev/reader")
  const files = new Map([
    ["/types.ts", "export interface Base {\n  /** User-facing label. */\n  label: string\n}"],
    [
      "/button.ts",
      'import type { Base } from "./types"\ninterface Props extends Base { count?: number }\nexport function Button(props: Props) { return props.label }',
    ],
    ["/public.ts", 'export { Button as Action } from "./button"'],
    ["/status.ts", 'export interface Status { status: "ready" | "busy" }'],
    ["/policy.ts", 'export interface Policy { status: "ready" | "idle" }'],
    [
      "/panel.ts",
      'import type { Status } from "./status"\nimport type { Policy } from "./policy"\nexport function Panel(props: Status & Policy) { return props.status }',
    ],
    [
      "/invalid.ts",
      "export function Union(p: { a: string } | { b: number }) {}\nexport function Keys(p: Record<string, string>) {}\nexport function Many(p: string): string\nexport function Many(p: number): number\nexport function Many(p: any) { return p }",
    ],
  ])
  const options = {
    strict: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  }
  const host = ts.createCompilerHost(options)
  const originalSource = host.getSourceFile.bind(host)
  const originalExists = host.fileExists.bind(host)
  host.fileExists = (name) => files.has(name) || originalExists(name)
  host.getSourceFile = (name, language) =>
    files.has(name)
      ? ts.createSourceFile(name, files.get(name)!, language)
      : originalSource(name, language)
  const program = ts.createProgram([...files.keys()], options, host)
  const digest = (value: string) => createHash("sha256").update(value).digest("hex")
  const git = {
    source: "ui",
    commit: "a".repeat(40),
    path: "src/button.ts",
    ownership: "upstream" as const,
  }
  const locate = (file: import("typescript").SourceFile) => ({
    source: file.fileName.slice(1),
    revision: digest(file.text),
    ...(file.fileName === "/button.ts" && { git }),
  })
  const component = extractProgramComponent(
    program,
    { source: "/public.ts", export: "Action" },
    locate,
  )
  const { entities } = componentEntities(component, { id: "component:ui/action" })
  const { index, diagnostics } = buildSemanticIndex([], { entities, digest })
  assert.deepEqual(diagnostics, [])
  const prop = createSemanticReader(index).entity("prop:ui/action#label")!.variants[0]!
  assert.deepEqual(prop.data, {
    name: "label",
    required: true,
    type: "string",
    description: "User-facing label.",
  })
  assert.deepEqual(
    [prop.provenance[0]!.source, prop.provenance[0]!.range],
    ["types.ts", { start: 3, end: 3 }],
  )
  assert.equal(prop.provenance[0]!.git, undefined)
  assert.deepEqual(
    createSemanticReader(index).entity("prop:ui/action#count")!.variants[0]!.provenance[0]!.git,
    git,
  )
  assert.equal(component.source, "button.ts")
  assert.ok(index.entities.some((entity) => entity.id === "symbol:button.ts#Button"))
  for (const [name, message] of [
    ["Union", /concrete object/],
    ["Keys", /index signatures/],
    ["Many", /one callable/],
  ] as const)
    assert.throws(
      () => extractProgramComponent(program, { source: "/invalid.ts", export: name }, locate),
      message,
    )

  const statusProp = (current: import("typescript").Program) => {
    const panel = extractProgramComponent(current, { source: "/panel.ts", export: "Panel" }, locate)
    const { entities } = componentEntities(panel, { id: "component:ui/panel" })
    const { index, diagnostics } = buildSemanticIndex([], { entities, digest })
    assert.deepEqual(diagnostics, [])
    return createSemanticReader(index).entity("prop:ui/panel#status")!.variants[0]!
  }
  const before = statusProp(program)
  assert.deepEqual(before.data, {
    name: "status",
    required: true,
    type: '"ready"',
    description: "",
  })
  assert.deepEqual(before.provenance.map((item) => [item.source, item.range]).sort(), [
    ["policy.ts", { start: 1, end: 1 }],
    ["status.ts", { start: 1, end: 1 }],
  ])
  files.set("/policy.ts", "// Policy for the panel.\n" + files.get("/policy.ts"))
  const after = statusProp(ts.createProgram([...files.keys()], options, host))
  assert.equal(after.factRevision, before.factRevision)
  assert.notEqual(after.provenanceRevision, before.provenanceRevision)
  assert.deepEqual(after.provenance.find((item) => item.source === "policy.ts")?.range, {
    start: 2,
    end: 2,
  })
})

test("single-file component extraction retains Git evidence for the symbol, component and local props", async () => {
  const git = {
    source: "kit",
    path: "src/card.ts",
    commit: "b".repeat(40),
    ownership: "upstream" as const,
  }
  const component = await extractComponent(
    async () => ({
      git,
      revision: "v1",
      text: "interface Props { title: string }\nexport function Card(props: Props) { return props.title }",
    }),
    { source: "content/sources/kit/card.ts", export: "Card" },
  )
  const { entities } = componentEntities(component, { id: "component:ui/card" })
  assert.deepEqual(
    entities.map((entity) => entity.type),
    ["symbol", "component", "prop"],
  )
  for (const entity of entities) assert.deepEqual(entity.provenance[0]!.git, git)
})
