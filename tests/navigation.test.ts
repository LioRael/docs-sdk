import test from "node:test"
import assert from "node:assert/strict"
import { buildNavigation, editionLabel, pageOutline, scopeBreadcrumbs } from "@docs-sdk-dev/core"
import { scopeLabel, type NavigableDocument } from "@docs-sdk-dev/reader"

const doc = (
  scope: string,
  id: string,
  dimensions: Record<string, string> = {},
  title = id,
): NavigableDocument => ({
  key: JSON.stringify([scope, id, dimensions]),
  route: `/${scope}/${Object.values(dimensions).join("/")}/${id}/`,
  title,
  identity: { scope, id, dimensions },
})
const guide = doc("guide", "start")
const buttonEn = doc("components", "button", { locale: "en", version: "v2" }, "Button")
const buttonFr = doc("components", "button", { locale: "fr", version: "v2" }, "Bouton")
const dialogEn = doc("components", "dialog", { locale: "en", version: "v2" }, "Dialog")
const dialogFrV1 = doc("components", "dialog", { locale: "fr", version: "v1" }, "Dialogue v1")
const dialogFr = doc("components", "dialog", { locale: "fr", version: "v2" }, "Dialogue")
const all = [
  guide,
  buttonEn,
  buttonFr,
  dialogEn,
  dialogFrV1,
  dialogFr,
  doc("api-reference", "client"),
]

test("lists each document entity once and keeps the reader's edition", () => {
  const navigation = buildNavigation(all, buttonFr)
  assert.deepEqual(
    navigation.groups.map((group) => [group.label, group.items.map((item) => item.title)]),
    [
      ["Guide", ["start"]],
      ["Components", ["Bouton", "Dialogue"]],
      ["Api reference", ["client"]],
    ],
  )
  const components = navigation.groups[1]!.items
  assert.deepEqual(
    components.map((item) => item.current),
    [true, false],
  )
  assert.equal(components[1]!.route, dialogFr.route, "prefers fr and v2 over fr and v1")
  assert.deepEqual(
    navigation.editions.map((edition) => [edition.label, edition.current]),
    [
      ["en · v2", false],
      ["fr · v2", true],
    ],
  )
})

test("one switcher per dimension keeps the other dimensions, and lists a value without that edition unlinked", () => {
  const choices = (current: NavigableDocument, options = {}) =>
    buildNavigation(all, current, options).switchers.map((switcher) => [
      switcher.dimension,
      switcher.choices.map((choice) => [choice.value, choice.route ?? null, choice.current]),
    ])
  assert.deepEqual(
    choices(dialogEn),
    [
      [
        "version",
        [
          ["v1", null, false],
          ["v2", dialogEn.route, true],
        ],
      ],
      [
        "locale",
        [
          ["en", dialogEn.route, true],
          ["fr", dialogFr.route, false],
        ],
      ],
    ],
    "English has no v1, so v1 is listed without a link; switching to French keeps v2",
  )
  assert.deepEqual(choices(dialogFrV1), [
    [
      "version",
      [
        ["v1", dialogFrV1.route, true],
        ["v2", dialogFr.route, false],
      ],
    ],
    [
      "locale",
      [
        ["en", null, false],
        ["fr", dialogFrV1.route, true],
      ],
    ],
  ])
  assert.deepEqual(
    choices(dialogFr, { dimensions: ["locale", "version"] }).map(([dimension]) => dimension),
    ["locale", "version"],
    "the project's dimension order",
  )
  assert.deepEqual(
    choices(buttonFr),
    [
      [
        "version",
        [
          ["v1", null, false],
          ["v2", buttonFr.route, true],
        ],
      ],
      [
        "locale",
        [
          ["en", buttonEn.route, false],
          ["fr", buttonFr.route, true],
        ],
      ],
    ],
    "versions are the section's: Button has no v1, so v1 is listed unlinked",
  )
  assert.deepEqual(choices(guide), [], "a page without editions has no switcher")
  assert.deepEqual(buildNavigation(all, guide).switchers, [])
})

test("pages without editions get no switcher; unmatched dimensions fall back to the first edition", () => {
  const navigation = buildNavigation(all, guide, { labels: { guide: "Docs" } })
  assert.deepEqual(navigation.editions, [])
  assert.equal(navigation.groups[0]!.label, "Docs")
  assert.equal(navigation.groups[1]!.items[0]!.route, buttonEn.route)
  assert.equal(scopeLabel("sdk/api_reference"), "Api reference")
  assert.equal(editionLabel({ version: "v1", locale: "fr" }), "fr · v1")
})

test("the page outline lists titled sections, then the shallowest headings inside each", () => {
  const heading = (id: string, depth: number) => ({ id, text: id.toUpperCase(), depth })
  assert.deepEqual(
    pageOutline({
      sections: [
        {
          id: "body",
          artifacts: [
            { headings: [heading("a", 2), heading("a1", 3)] },
            { headings: [heading("b", 2)] },
          ],
        },
        {
          id: "props",
          title: "Props",
          artifacts: [{ headings: [heading("deep", 4), heading("deeper", 5)] }],
        },
        { id: "plain", title: "Plain", artifacts: [{}] },
      ],
    }),
    [
      { anchor: "a", text: "A", level: 1 },
      { anchor: "b", text: "B", level: 1 },
      { anchor: "props", text: "Props", level: 1 },
      { anchor: "deep", text: "DEEP", level: 2 },
      { anchor: "plain", text: "Plain", level: 1 },
    ],
  )
})

test("previous and next follow navigation order across groups, in the reader's edition", () => {
  const french = buildNavigation(all, buttonFr)
  assert.deepEqual(
    [french.previous?.title, french.next?.title],
    ["start", "Dialogue"],
    "the next page stays French",
  )
  const first = buildNavigation(all, guide)
  assert.deepEqual([first.previous, first.next?.title], [undefined, "Button"])
  const last = buildNavigation(all, all.at(-1)!)
  assert.deepEqual([last.previous?.title, last.next], ["Dialog", undefined])
  const outside = buildNavigation(all, doc("site", "404"))
  assert.deepEqual(
    [outside.previous, outside.next],
    [undefined, undefined],
    "a page off the navigation has neither",
  )
})

test("sections nest scopes by path, in first-appearance order, and mark the current page's path active", () => {
  const documents = [
    doc("guide", "start"),
    doc("reference/api/pets", "list"),
    doc("reference/cli", "build"),
    doc("reference/api/store", "order"),
    doc("reference/api/pets", "get"),
  ]
  const navigation = buildNavigation(documents, documents[4]!, {
    labels: { "reference/api": "HTTP API" },
  })
  const shape = (nodes: typeof navigation.sections): unknown =>
    nodes.map((node) => [
      node.scope,
      node.label,
      node.active,
      node.items.map((item) => item.title),
      shape(node.children),
    ])
  assert.deepEqual(shape(navigation.sections), [
    ["guide", "Guide", false, ["start"], []],
    [
      "reference",
      "Reference",
      true,
      [],
      [
        [
          "reference/api",
          "HTTP API",
          true,
          [],
          [
            ["reference/api/pets", "Pets", true, ["list", "get"], []],
            ["reference/api/store", "Store", false, ["order"], []],
          ],
        ],
        ["reference/cli", "Cli", false, ["build"], []],
      ],
    ],
  ])
  assert.deepEqual(
    navigation.groups.map((group) => group.scope),
    ["guide", "reference/api/pets", "reference/cli", "reference/api/store"],
    "groups are unchanged",
  )
})

test("scope breadcrumbs use navigation labels and edition routes, with plain labels for scopes without a landing page", () => {
  const english = doc("reference", "index", { locale: "en" })
  const french = doc("reference", "index", { locale: "fr" })
  const current = doc("reference/api/pets", "list", { locale: "fr" })
  const documents = [english, french, current]
  const options = { labels: { reference: "Référence", "reference/api": "API" } }
  assert.deepEqual(scopeBreadcrumbs(buildNavigation(documents, current, options).sections), [
    { scope: "reference", label: "Référence", route: french.route },
    { scope: "reference/api", label: "API" },
    { scope: "reference/api/pets", label: "Pets" },
  ])
  assert.deepEqual(
    scopeBreadcrumbs(buildNavigation(documents, doc("other", "missing"), options).sections),
    [],
  )
})

test("the edition policy offers its locales, falls back to the original, and sends a missing version to its entry page", () => {
  const homeV1Fr = doc("components", "index", { locale: "fr", version: "v1" }, "Accueil v1")
  const docs = [...all, homeV1Fr]
  const choices = (current: NavigableDocument, editions = {}) =>
    buildNavigation(docs, current, { editions }).switchers.map((switcher) => [
      switcher.dimension,
      switcher.choices.map((choice) => [choice.value, choice.route ?? null, choice.via ?? null]),
    ])
  const policy = { defaultLocale: "en", locales: ["en", "fr", "de"], fallbackToDefaultLocale: true }
  assert.deepEqual(
    choices(buttonFr, policy),
    [
      [
        "version",
        [
          ["v1", homeV1Fr.route, "entry"],
          ["v2", buttonFr.route, null],
        ],
      ],
      [
        "locale",
        [
          ["de", buttonEn.route, "fallback"],
          ["en", buttonEn.route, null],
          ["fr", buttonFr.route, null],
        ],
      ],
    ],
    "German is offered and opens the English original; v1 has no Button, so it opens the French v1 home",
  )
  assert.deepEqual(
    choices(buttonFr, { locales: ["en", "fr", "de"] })[1],
    [
      "locale",
      [
        ["de", null, null],
        ["en", buttonEn.route, null],
        ["fr", buttonFr.route, null],
      ],
    ],
    "without fallback, a missing translation is listed unlinked",
  )
  assert.deepEqual(choices(dialogFr, policy)[0], [
    "version",
    [
      ["v1", dialogFrV1.route, null],
      ["v2", dialogFr.route, null],
    ],
  ])
  assert.deepEqual(choices(buttonFr, { locales: ["en", "fr"] })[1], [
    "locale",
    [
      ["en", buttonEn.route, null],
      ["fr", buttonFr.route, null],
    ],
  ])
  // Button has no v1: the version switcher links v1 to that version's entry page in the reader's language.
  const entry = buildNavigation(
    [...docs, doc("components", "button", { locale: "en", version: "v1" }, "Button v1")],
    buttonFr,
  )
    .switchers.find((switcher) => switcher.dimension === "version")!
    .choices.find((choice) => choice.value === "v1")!
  assert.deepEqual(
    [entry.route, entry.via],
    [homeV1Fr.route, "entry"],
    "no French v1 Button, so v1 opens the French v1 home",
  )
})

test("a title per locale reads the page's locale, then its language, then the default locale, then the first given", async () => {
  const { localizedText, localizedTitles } = await import("@docs-sdk-dev/reader")
  const title = { en: "Guides", fr: "Guides pratiques", "fr-CA": "Guides (Canada)" }
  assert.deepEqual(
    [
      localizedText(title, "fr-CA"),
      localizedText(title, "fr-BE"),
      localizedText(title, "de", "en"),
      localizedText(title, "de"),
      localizedText("Guide", "fr"),
      localizedText(title, undefined, "fr"),
    ],
    ["Guides (Canada)", "Guides pratiques", "Guides", "Guides", "Guide", "Guides pratiques"],
  )
  assert.deepEqual(localizedTitles({ guide: title, api: "API" }, "fr"), {
    guide: "Guides pratiques",
    api: "API",
  })
  assert.equal(localizedTitles(undefined, "fr"), undefined)
  assert.equal(
    buildNavigation(all, buttonFr, {
      labels: localizedTitles({ components: { en: "Components", fr: "Composants" } }, "fr"),
    }).groups[1]!.label,
    "Composants",
  )
})
