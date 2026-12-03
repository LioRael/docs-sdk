import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { PublishedNavigation } from "@docs-sdk-dev/core/reader"
import { EditionNavigation, NavigationTree } from "@docs-sdk-dev/react/navigation"
import {
  createNavigationBehavior,
  createNavigationTreeModel,
  visibleNavigationSiblings,
} from "@docs-sdk-dev/web/navigation"
import {
  createDimensionSelectModel,
  editionSelectChoices,
  navigateToEdition,
} from "@docs-sdk-dev/web/dimension"

const view: PublishedNavigation = {
  name: "sidebar",
  context: {},
  reads: [],
  nodes: [
    {
      id: "first",
      title: "Manual",
      kind: "group",
      children: [
        {
          id: "intro",
          document: "start",
          title: "Introduction",
          kind: "document",
          route: "/start/",
        },
      ],
    },
    {
      id: "second",
      title: "Reference",
      kind: "group",
      children: [
        {
          id: "other-intro",
          document: "start",
          title: "Introduction",
          kind: "document",
          route: "/start/",
        },
        { id: "end", document: "end", title: "End", kind: "document", route: "/end/" },
        { id: "external", title: "External", kind: "link", route: "https://example.com/" },
      ],
    },
  ],
}

test("navigation models retain duplicate placements, exact active branches and browser-owned link actions", () => {
  const state = createNavigationBehavior(view, "start", "other-intro")
  const model = createNavigationTreeModel({ state })
  assert.equal(model.current, "other-intro")
  assert.deepEqual(model.expanded, ["second"])
  assert.equal(model.items[0]?.children?.[0]?.href, "/start/")
  assert.equal(model.route("other-intro"), "/start/")
  assert.deepEqual(
    visibleNavigationSiblings(state, view.nodes[1]!.children!, 1),
    view.nodes[1]!.children,
  )

  const calls: [string, string][] = []
  const navigate = (route: string, placement: string) => calls.push([route, placement])
  for (const fields of [
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { shiftKey: true },
    { button: 1 },
  ]) {
    const modified = Object.assign(new Event("click", { cancelable: true }), fields)
    model.activate("other-intro", modified, navigate)
    assert.equal(modified.defaultPrevented, false)
  }
  model.activate("second", undefined, navigate)
  const click = new Event("keydown", { cancelable: true })
  model.activate("other-intro", click, navigate)
  assert.equal(click.defaultPrevented, true)
  assert.deepEqual(calls, [["/start/", "other-intro"]])

  const html = renderToStaticMarkup(
    createElement(NavigationTree, { view, documentKey: "start", placement: "other-intro" }),
  )
  assert.equal(html.match(/href="\/start\/"/g)?.length, 2)
  assert.equal(html.match(/aria-current="page"/g)?.length, 1)
  assert.match(html, /<details class="nav-folder" open="" data-docs-nav-key="second"/)
})

test("edition links and native picker choices agree on labels, fallback targets and unavailable values", () => {
  const dimension = {
    dimension: "locale",
    choices: [
      { value: "en", current: true, route: "/guide/" },
      { value: "fr", current: false, route: "/guide/", via: "fallback" as const, fallback: "en" },
      { value: "de", current: false },
    ],
  }
  const model = createDimensionSelectModel(editionSelectChoices(dimension))
  const calls: string[] = []
  const select = (value: string) =>
    navigateToEdition(dimension, value, (route) => calls.push(route))
  model.select(null, select)
  model.select("missing", select)
  model.select("de", select)
  model.select("fr", select)
  assert.deepEqual(calls, ["/guide/"])
  assert.equal(model.value, "en")
  assert.deepEqual(model.items, [
    { value: "en", label: "English", disabled: false },
    { value: "fr", label: "Français (in English)", disabled: false },
    { value: "de", label: "Deutsch (unavailable)", disabled: true },
  ])
  const html = renderToStaticMarkup(
    createElement(EditionNavigation, { editions: [], switchers: [dimension] }),
  )
  assert.match(html, /href="\/guide\/" hrefLang="en">Français \(in English\)<\/a>/)
  assert.match(html, /data-unavailable="">Deutsch \(unavailable\)<\/span>/)
})
