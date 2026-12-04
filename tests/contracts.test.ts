import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import {
  buildSemanticIndex,
  createCompiler,
  DocsError,
  type Contract,
  type ContractConfig,
  type EntityInput,
} from "@docs-sdk-dev/core"
import { checkContracts } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { componentReference } from "../packages/solid/src/component-reference.ts"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const read = async (path: string) => {
  const text =
    path === "undocumented.tsx"
      ? "interface P {\n  label: string\n}\nexport function Bare(props: P) {\n  return null\n}\n"
      : await readFile("apps/playground/" + path, "utf8")
  return { text, revision: digest(text) }
}
const disclosure = {
  source: "site/disclosure.tsx",
  export: "Disclosure",
  example: "site/disclosure-example.tsx",
  summary: "Reveal content.",
  accessibility: "Keyboard operable.",
}
const orphan: EntityInput = {
  id: "component:components/orphan",
  type: "component",
  context: { version: "v1" },
  data: { name: "Orphan" },
  provenance: [{ source: "src/orphan.tsx", range: { start: 3, end: 9 } }],
}

async function build(
  extra: {
    bare?: boolean
    orphan?: boolean
    translation?: { from: Record<string, string>; revision: string }
    english?: Partial<typeof disclosure>
  } = {},
) {
  const collection = componentReference(
    {
      id: "components",
      scope: "components",
      source: "content/project.ts",
      entries: [
        {
          id: "disclosure",
          title: "Disclosure",
          dimensions: { version: "v1", locale: "en" },
          data: { ...disclosure, ...extra.english },
          ...(extra.orphan ? { entities: [orphan] } : {}),
        },
        {
          id: "disclosure",
          title: "Disclosure (fr)",
          dimensions: { version: "v1", locale: "fr" },
          data: disclosure,
          ...(extra.translation ? { translation: extra.translation } : {}),
        },
        ...(extra.bare
          ? [
              {
                id: "bare",
                title: "Bare",
                dimensions: { version: "v1", locale: "en" },
                data: {
                  ...disclosure,
                  source: "undocumented.tsx",
                  export: "Bare",
                  example: "site/examples/callout.tsx",
                },
              },
            ]
          : []),
      ],
    },
    read,
  )
  const documents = await createCompiler(read).collection(collection, await collection.load(), {
    definitionRevision: "d",
  })
  const { index, diagnostics } = buildSemanticIndex(documents, { digest })
  assert.deepEqual(diagnostics, [])
  return { index, view: createSemanticReader(index) }
}

test("built-in contracts pass for components documented in locale editions", async () => {
  const { index, view } = await build()
  const report = checkContracts(index, view)
  const editions = (type: string) =>
    index.entities.filter((entity) => entity.type === type).flatMap((entity) => entity.variants)
      .length
  // Two component rules, three props, projection-complete on every section edition, and three document rules
  // (translation-current, reference-current, page-fields-known) on every document edition.
  assert.deepEqual(
    [report.status, report.checked, report.findings],
    ["pass", 5 + editions("section") + 3 * editions("document"), []],
    "a locale-independent component is documented by the sections of any locale",
  )
})

test("findings carry the rule, severity, variant and source evidence", async () => {
  const { index, view } = await build({ bare: true, orphan: true })
  const report = checkContracts(index, view)
  assert.equal(report.status, "fail")
  assert.deepEqual(
    report.findings.map((finding) => [finding.contract, finding.severity, finding.entity]),
    [
      ["component-documented", "error", "component:components/orphan@version=v1"],
      ["component-has-example", "warning", "component:components/orphan@version=v1"],
      ["prop-has-description", "warning", "prop:components/bare#label@version=v1"],
    ],
  )
  assert.deepEqual(report.findings[2]!.evidence[0]!.range, { start: 2, end: 2 })
  assert.deepEqual(report.summary, { errors: 1, warnings: 2, waived: 0 })
})

test("severity can be raised or turned off; reasoned exceptions waive findings", async () => {
  const { index, view } = await build({ bare: true, orphan: true })
  const strict = checkContracts(index, view, {
    config: {
      "prop-has-description": { severity: "error" },
      "component-has-example": { severity: "off" },
      "component-documented": { severity: "off" },
    },
  })
  assert.deepEqual([strict.status, strict.summary.errors, strict.findings.length], ["fail", 1, 1])
  const waived = checkContracts(index, view, {
    config: {
      "component-documented": {
        exceptions: [
          {
            entity: "component:components/orphan",
            reason: "Internal helper, documented in the guide.",
          },
        ],
      },
    },
  })
  assert.equal(waived.status, "pass")
  assert.equal(waived.summary.waived, 1)
  assert.equal(
    waived.findings.find((finding) => finding.contract === "component-documented")!.waived,
    "Internal helper, documented in the guide.",
  )
})

test("an exception that waives nothing is reported, and configuration mistakes are errors", async () => {
  const { index, view } = await build()
  const stale = checkContracts(index, view, {
    config: {
      "component-has-example": {
        exceptions: [{ entity: "component:components/disclosure", reason: "Example pending." }],
      },
    },
  })
  assert.deepEqual(
    stale.findings.map((finding) => [finding.severity, finding.message]),
    [["warning", "The exception for component:components/disclosure waives nothing. Remove it."]],
  )
  const mistakes: ContractConfig[] = [
    { "made-up": {} },
    { "component-has-example": { exceptions: [{ entity: "component:x", reason: " " }] } },
  ]
  for (const config of mistakes)
    assert.throws(
      () => checkContracts(index, view, { config }),
      (error: unknown) => error instanceof DocsError && error.code === "DOCS_CONTRACT_CONFIG",
    )
})

test("only limits the check to the given variants; custom contracts use the same machinery", async () => {
  const { index, view } = await build({ bare: true })
  const scoped = checkContracts(index, view, {
    only: new Set(["component:components/disclosure@version=v1"]),
  })
  assert.deepEqual([scoped.checked, scoped.findings.length], [2, 0])
  const named: Contract = {
    id: "component-name-capitalized",
    description: "Component names start with a capital.",
    appliesTo: "component",
    severity: "error",
    check: ({ variant }) =>
      /^[A-Z]/.test((variant.data as { name: string }).name) ? null : "Lowercase component name.",
  }
  assert.equal(checkContracts(index, view, { contracts: [named] }).status, "pass")
})

test("scoped checks keep an edition-wide exception active while another edition still violates it", () => {
  const id = "field:catalog/Stock#label"
  const reasons = {
    "field-has-description": { exceptions: [{ entity: id, reason: "Older edition pending." }] },
  }
  const scoped = (olderDescription: string, only: string[]) => {
    const { index } = buildSemanticIndex([], {
      digest,
      entities: [
        {
          id,
          type: "field",
          context: { version: "v1" },
          data: { description: olderDescription },
          provenance: [],
        },
        {
          id,
          type: "field",
          context: { version: "v2" },
          data: { description: "Label shown to users." },
          provenance: [],
        },
      ],
    })
    return checkContracts(index, createSemanticReader(index), {
      config: reasons,
      only: new Set(only),
    })
  }
  const second = scoped("", [id + "@version=v2"])
  assert.equal(second.checked, 1)
  assert.deepEqual(second.findings, [])
  assert.deepEqual(scoped("", []).findings, [], "an unrelated check reports no stale exception")
  const first = scoped("", [id + "@version=v1"])
  assert.equal(first.findings[0]?.waived, "Older edition pending.")
  const resolved = scoped("Label shown to users.", [id + "@version=v2"])
  assert.equal(resolved.findings[0]?.entity, id)
  assert.match(resolved.findings[0]!.message, /waives nothing/)
})

const english = "document:components/disclosure@locale=en,version=v1"
const authored = (index: Awaited<ReturnType<typeof build>>["index"]) =>
  (
    index.entities
      .find((entity) => entity.id === "document:components/disclosure")!
      .variants.find((variant) => variant.variantId === english)!.data as { authored: string }
  ).authored

test("a translation pinned to the current source revision passes; editing the source's prose flags it", async () => {
  const revision = authored((await build()).index)
  const pinned = await build({ translation: { from: { locale: "en" }, revision } })
  assert.deepEqual(checkContracts(pinned.index, pinned.view).findings, [])

  const edited = await build({
    english: { summary: "Reveal more content." },
    translation: { from: { locale: "en" }, revision },
  })
  const current = authored(edited.index)
  assert.notEqual(current, revision)
  const [finding] = checkContracts(edited.index, edited.view).findings
  assert.deepEqual(
    [finding?.contract, finding?.severity, finding?.entity],
    ["translation-current", "warning", "document:components/disclosure@locale=fr,version=v1"],
  )
  assert.match(finding!.message, new RegExp(`record ${current} as its revision: translatedFrom`))
})

test("facts extracted from code do not change the authored revision a translation tracks", async () => {
  const before = authored((await build()).index)
  // The bare component lives in another document, and the example and props of this one come from code.
  const after = authored((await build({ bare: true })).index)
  assert.equal(after, before)
  const read = async (path: string) => {
    const text = await readFile("apps/playground/" + path, "utf8")
    return {
      text: path === "site/disclosure.tsx" ? text.replace("/**", "/** Changed in code.\n *") : text,
      revision: digest(path + "x"),
    }
  }
  const collection = componentReference(
    {
      id: "components",
      scope: "components",
      source: "content/project.ts",
      entries: [
        {
          id: "disclosure",
          title: "Disclosure",
          dimensions: { version: "v1", locale: "en" },
          data: disclosure,
        },
      ],
    },
    read,
  )
  const documents = await createCompiler(read).collection(collection, await collection.load(), {
    definitionRevision: "d",
  })
  const { index } = buildSemanticIndex(documents, { digest })
  assert.match(
    JSON.stringify(
      index.entities.find((entity) => entity.id === "prop:components/disclosure#title"),
    ),
    /Changed in code/,
  )
  assert.equal(
    authored(index),
    before,
    "changing the component source changes only generated content",
  )
})

test("a translation of a missing edition is reported", async () => {
  const { index, view } = await build({ translation: { from: { locale: "de" }, revision: "x" } })
  assert.match(
    checkContracts(index, view).findings[0]!.message,
    /translates an edition \({"locale":"de"}\) that does not exist/,
  )
})
