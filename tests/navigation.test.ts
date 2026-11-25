import test from "node:test"
import assert from "node:assert/strict"
import { buildNavigation, editionLabel, scopeLabel, type NavigableDocument } from "@docs-sdk-dev/core/reader"

const doc = (scope: string, id: string, dimensions: Record<string, string> = {}, title = id): NavigableDocument =>
  ({ key: JSON.stringify([scope, id, dimensions]), route: `/${scope}/${Object.values(dimensions).join("/")}/${id}/`, title, identity: { scope, id, dimensions } })
const guide = doc("guide", "start")
const buttonEn = doc("components", "button", { locale: "en", version: "v2" }, "Button")
const buttonFr = doc("components", "button", { locale: "fr", version: "v2" }, "Bouton")
const dialogEn = doc("components", "dialog", { locale: "en", version: "v2" }, "Dialog")
const dialogFrV1 = doc("components", "dialog", { locale: "fr", version: "v1" }, "Dialogue v1")
const dialogFr = doc("components", "dialog", { locale: "fr", version: "v2" }, "Dialogue")
const all = [guide, buttonEn, buttonFr, dialogEn, dialogFrV1, dialogFr, doc("api-reference", "client")]

test("lists each document entity once and keeps the reader's edition", () => {
  const navigation = buildNavigation(all, buttonFr)
  assert.deepEqual(navigation.groups.map(group => [group.label, group.items.map(item => item.title)]), [
    ["Guide", ["start"]], ["Components", ["Bouton", "Dialogue"]], ["Api reference", ["client"]],
  ])
  const components = navigation.groups[1]!.items
  assert.deepEqual(components.map(item => item.current), [true, false])
  assert.equal(components[1]!.route, dialogFr.route, "prefers fr and v2 over fr and v1")
  assert.deepEqual(navigation.editions.map(edition => [edition.label, edition.current]), [["en · v2", false], ["fr · v2", true]])
})

test("pages without editions get no switcher; unmatched dimensions fall back to the first edition", () => {
  const navigation = buildNavigation(all, guide, { labels: { guide: "Docs" } })
  assert.deepEqual(navigation.editions, [])
  assert.equal(navigation.groups[0]!.label, "Docs")
  assert.equal(navigation.groups[1]!.items[0]!.route, buttonEn.route)
  assert.equal(scopeLabel("sdk/api_reference"), "Api reference")
  assert.equal(editionLabel({ version: "v1", locale: "fr" }), "fr · v1")
})
