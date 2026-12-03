import test from "node:test"
import assert from "node:assert/strict"
import { englishLabels, fill, labelsFor } from "../packages/site/assets/labels.ts"

test("labels come from the project's overrides, then the built-in language, then English", () => {
  assert.equal(labelsFor("en").onThisPage, "On this page")
  assert.equal(labelsFor("fr").onThisPage, "Sur cette page")
  assert.equal(
    labelsFor("fr-CA").onThisPage,
    "Sur cette page",
    "a regional locale uses its language",
  )
  assert.equal(labelsFor("de").onThisPage, "On this page", "no built-in German: English")
  const german = labelsFor("de", { de: { onThisPage: "Auf dieser Seite" } })
  assert.deepEqual([german.onThisPage, german.search], ["Auf dieser Seite", "Search"])
  assert.equal(
    labelsFor("fr-CA", { fr: { search: "Chercher" }, "fr-CA": { search: "Trouver" } }).search,
    "Trouver",
  )
  assert.deepEqual(
    Object.keys(labelsFor("fr")),
    Object.keys(englishLabels),
    "every built-in language is complete",
  )
})

test("unknown labels and empty text are configuration errors; placeholders fill in", () => {
  assert.throws(
    () => labelsFor("en", { en: { onThisPag: "x" } }),
    /site\.labels\.en\.onThisPag is not a label/,
  )
  assert.throws(
    () => labelsFor("en", { fr: { search: " " } }),
    /site\.labels\.fr\.search must be non-empty text/,
  )
  assert.equal(
    fill(labelsFor("fr").searchNoResults, { query: "x" }),
    "Aucune section ne correspond à « x ».",
  )
})
