import test from "node:test"
import assert from "node:assert/strict"
import { defaultEditionRedirects, editionPolicy } from "@docs-sdk-dev/core"

const page = (scope: string, id: string, dimensions: Record<string, string>, route: string) => ({
  route,
  identity: { scope, id, dimensions },
})

test("default editions answer at shorter URLs, without taking a page's or a declared redirect's URL", () => {
  const pages = [
    page("cli", "install", { version: "v2", locale: "en" }, "/cli/version/v2/locale/en/install/"),
    page("cli", "install", { version: "v2", locale: "fr" }, "/cli/version/v2/locale/fr/install/"),
    page("cli", "install", { version: "v1", locale: "en" }, "/cli/version/v1/locale/en/install/"),
    page("cli", "about", {}, "/cli/about/"),
  ]
  assert.deepEqual(defaultEditionRedirects(pages, { defaultVersion: "v2", defaultLocale: "en" }), [
    { from: "/cli/install/", to: "/cli/version/v2/locale/en/install/" },
    { from: "/cli/locale/en/install/", to: "/cli/version/v2/locale/en/install/" },
    { from: "/cli/locale/fr/install/", to: "/cli/version/v2/locale/fr/install/" },
    { from: "/cli/version/v1/install/", to: "/cli/version/v1/locale/en/install/" },
    { from: "/cli/version/v2/install/", to: "/cli/version/v2/locale/en/install/" },
  ])
  assert.deepEqual(
    defaultEditionRedirects(pages, { defaultLocale: "en" }, undefined, [
      "/cli/version/v1/install/",
    ]).map((redirect) => redirect.from),
    ["/cli/version/v2/install/"],
    "a declared redirect keeps its URL",
  )
  assert.deepEqual(defaultEditionRedirects(pages, {}), [], "no defaults, no shorter URLs")
})

test("the editions export is checked field by field", () => {
  assert.deepEqual(editionPolicy(undefined), {})
  assert.deepEqual(
    editionPolicy({ defaultLocale: "en", locales: ["en", "fr"], fallbackToDefaultLocale: true }),
    { defaultLocale: "en", locales: ["en", "fr"], fallbackToDefaultLocale: true },
  )
  for (const [input, field] of [
    [[], "editions"],
    [{ defaultLanguage: "en" }, "editions.defaultLanguage"],
    [{ defaultVersion: "v 2" }, "editions.defaultVersion"],
    [{ locales: ["en", "en"] }, "editions.locales"],
    [{ locales: [] }, "editions.locales"],
    [{ fallbackToDefaultLocale: true }, "editions.fallbackToDefaultLocale"],
    [{ defaultLocale: "de", locales: ["en", "fr"] }, "editions.defaultLocale"],
    [{ fallbackToDefaultLocale: "yes", defaultLocale: "en" }, "editions.fallbackToDefaultLocale"],
  ] as const)
    assert.throws(
      () => editionPolicy(input),
      (error: { code: string; location: { field: string } }) =>
        error.code === "DOCS_PROJECT_INVALID" && error.location.field === field,
      JSON.stringify(input),
    )
})
