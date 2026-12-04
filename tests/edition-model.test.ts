import test from "node:test"
import assert from "node:assert/strict"
import { createEditions, editionParts, englishEditionText, languageName } from "@docs-sdk-dev/core"
import { type NavigableDocument } from "@docs-sdk-dev/reader"

const doc = (scope: string, id: string, dimensions: Record<string, string>): NavigableDocument => ({
  key: `${scope}/${id}@${JSON.stringify(dimensions)}`,
  title: id,
  identity: { scope, id, dimensions },
  route: `/${scope}/${Object.entries(dimensions)
    .map(([key, value]) => `${key}/${value}`)
    .join("/")}/${id}/`,
})
const installV2En = doc("cli", "install", { version: "v2", locale: "en" })
const installV2Fr = doc("cli", "install", { version: "v2", locale: "fr" })
const installV1En = doc("cli", "install", { version: "v1", locale: "en" })
const homeV1Fr = doc("cli", "index", { version: "v1", locale: "fr" })
const configureV2En = doc("cli", "configure", { version: "v2", locale: "en" })
const documents = [installV2En, installV2Fr, installV1En, homeV1Fr, configureV2En]
const policy = {
  defaultVersion: "v2",
  defaultLocale: "en",
  locales: ["en", "fr", "de"],
  fallbackToDefaultLocale: true,
}

test("Editions resolves a reader's context without a browser: exact, defaults, fallback, entry, unavailable", () => {
  const editions = createEditions(documents, { editions: policy })
  const resolve = (context: Record<string, string>, id = "install") => {
    const result = editions.resolve({ scope: "cli", id }, context)
    return "available" in result
      ? [result.status, result.available.length]
      : [result.status, result.document.route]
  }
  assert.deepEqual(resolve({ version: "v1", locale: "en" }), ["exact", installV1En.route])
  assert.deepEqual(
    resolve({ locale: "fr" }),
    ["exact", installV2Fr.route],
    "an unset version takes the default",
  )
  assert.deepEqual(resolve({}), ["exact", installV2En.route], "nothing set: the default edition")
  assert.deepEqual(
    resolve({ version: "v2", locale: "de" }),
    ["fallback", installV2En.route],
    "German falls back to the English original",
  )
  assert.deepEqual(
    resolve({ version: "v1", locale: "fr" }),
    ["fallback", installV1En.route],
    "no French v1 install: v1's English original",
  )
  assert.deepEqual(
    resolve({ version: "v1", locale: "fr" }, "configure"),
    ["entry", homeV1Fr.route],
    "no v1 configure page at all: v1's home in French",
  )
  assert.deepEqual(
    resolve({ version: "v3" }),
    ["unavailable", 3],
    "a version nobody publishes is unavailable, with what exists",
  )
  assert.deepEqual(
    createEditions(documents).resolve(
      { scope: "cli", id: "install" },
      { version: "v2", locale: "de" },
    )[`status`],
    "unavailable",
    "without fallbackToDefaultLocale, a missing translation is never another language",
  )
  assert.deepEqual(editions.resolve({ scope: "cli", id: "missing" }, {}), {
    status: "unavailable",
    available: [],
  })
  assert.deepEqual(
    editions.of(installV2Fr).map((edition) => edition.key),
    [installV2En.key, installV2Fr.key, installV1En.key],
  )
})

test("Editions state and switch: one dimension changes, the others stay", () => {
  const editions = createEditions(documents, { editions: policy })
  const state = editions.state(installV2Fr)
  assert.deepEqual(state.current, { version: "v2", locale: "fr" })
  assert.deepEqual(
    state.dimensions.map((switcher) => [
      switcher.dimension,
      switcher.choices.map((choice) => [
        choice.value,
        choice.route ?? null,
        choice.via ?? null,
        choice.current,
      ]),
    ]),
    [
      [
        "version",
        [
          ["v1", installV1En.route, "fallback", false],
          ["v2", installV2Fr.route, null, true],
        ],
      ],
      [
        "locale",
        [
          ["de", installV2En.route, "fallback", false],
          ["en", installV2En.route, null, false],
          ["fr", installV2Fr.route, null, true],
        ],
      ],
    ],
  )
  assert.deepEqual(editions.switch(installV2Fr, "locale", "en"), {
    value: "en",
    current: false,
    route: installV2En.route,
  })
  assert.equal(state.editions.filter((edition) => edition.current).length, 1)
  // The switcher and resolve agree: for every choice, resolving the same context reaches the same page.
  for (const switcher of state.dimensions)
    for (const choice of switcher.choices.filter((item) => item.route)) {
      const resolved = editions.resolve(installV2Fr.identity, {
        ...state.current,
        [switcher.dimension]: choice.value,
      })
      assert.equal(
        "document" in resolved && resolved.document.route,
        choice.route,
        `${switcher.dimension}=${choice.value}`,
      )
    }
})

test("edition parts are elements, attributes and text that any framework renders", () => {
  const editions = createEditions(documents, { editions: policy })
  const parts = editionParts(editions.state(installV2Fr))
  assert.deepEqual(parts.root, { "data-slot": "editions" })
  const [version, locale] = parts.dimensions
  assert.deepEqual(
    [version!.label, version!.attrs],
    [
      "Version",
      { "data-slot": "edition-dimension", "data-dimension": "version", "aria-label": "Version" },
    ],
  )
  assert.deepEqual(locale!.choices[0], {
    element: "a",
    text: "Deutsch (in English)",
    attrs: {
      "data-slot": "edition-choice",
      href: installV2En.route,
      "aria-current": undefined,
      hreflang: "en",
      "data-via": "fallback",
    },
  })
  assert.deepEqual(locale!.choices[2]!.attrs["aria-current"], "page")
  const unavailable = editionParts(createEditions(documents).state(configureV2En))
  assert.deepEqual(
    unavailable.dimensions[0]!.choices[0],
    {
      element: "span",
      attrs: { "data-slot": "edition-choice", "data-unavailable": "" },
      text: "v1 (unavailable)",
    },
    "no v1 configure page and no v1 home in English: plain text",
  )
  assert.deepEqual(
    parts.list!.items.map((item) => item.text),
    [
      "Version: v2 · Language: English",
      "Version: v2 · Language: Français",
      "Version: v1 · Language: English",
    ],
  )
  assert.deepEqual(
    [
      languageName("fr"),
      languageName("zz-invalid-tag!"),
      englishEditionText.dimension("framework"),
    ],
    ["Français", "zz-invalid-tag!", "Framework"],
  )
})

test("strict resolution and navigation explain specificity, ambiguous preferences and explicit fallback", async () => {
  const { createReader } = await import("@docs-sdk-dev/reader")
  const generic = doc("cli", "install", {})
  const french = doc("cli", "install", { locale: "fr" })
  const versioned = doc("cli", "install", { version: "v1" })
  const pages = [generic, french, versioned].map((page) => ({
    ...page,
    mode: "markdown" as const,
    markdown: "page.md",
    provenance: [],
    sections: [],
  }))
  const reader = createReader(
    { schemaVersion: 1, buildRevision: "sample", documents: pages },
    async () => "",
  )
  const editions = createEditions(pages)
  const key = { scope: "cli", id: "install" }
  const dimensions = { version: "v1", locale: "fr", audience: "visitor" }
  assert.equal(reader.resolve({ ...key, dimensions }).status, "unsupported-context")
  const strict = reader.resolveCompatible({ ...key, dimensions })
  assert.equal(strict.status, "ambiguous")
  const explained = editions.explain(key, dimensions)
  assert.deepEqual(explained.strict, strict)
  assert.equal(explained.attempts[0]?.selectedByOrder, false)
  assert.equal(explained.resolution.status, "ambiguous")
  const onlyLocale = reader.resolveCompatible({
    ...key,
    dimensions: { locale: "fr", audience: "visitor" },
  })
  assert.ok(onlyLocale.status === "exact" && onlyLocale.value.key === french.key)
  const missing = createEditions(documents, { editions: policy }).explain(key, {
    version: "v2",
    locale: "de",
  })
  assert.equal(missing.strict.status, "unsupported-context")
  assert.deepEqual(
    missing.attempts.map((attempt) => attempt.policy),
    ["requested", "default-locale"],
  )
  assert.equal(missing.resolution.status, "fallback")
})
