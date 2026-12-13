import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { PublishedNavigation } from "@docs-sdk-dev/reader"
import {
  AdjacentPages,
  Breadcrumb,
  EditionNavigation,
  NavigationTree,
  Pagination,
} from "@docs-sdk-dev/react/navigation"
import { createContextStore, defineContextKey } from "@docs-sdk-dev/core/context"
import {
  createNavigationBehavior,
  createNavigationTreeModel,
  visibleNavigationSiblings,
} from "@docs-sdk-dev/web/navigation"
import {
  contextDimensionChoices,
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
  assert.equal(html.match(/<li><a href="\/start\/"/g)?.length, 2)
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

test("React composes a named navigation view with route links, breadcrumbs and pagination without JavaScript", () => {
  const input = {
    navigation: { views: { sidebar: view } },
    name: "sidebar",
    documentKey: "start",
    placement: "other-intro",
  }
  const html = renderToStaticMarkup(
    createElement(
      "main",
      null,
      createElement(NavigationTree, { ...input, windowSize: 1 }),
      createElement(Breadcrumb, input),
      createElement(Pagination, input),
    ),
  )
  assert.match(
    html,
    /aria-label="Breadcrumb" data-docs-breadcrumb=""><ol><li><span>Reference<\/span><\/li><li><a href="\/start\/" aria-current="page">Introduction/,
  )
  assert.match(
    html,
    /aria-label="Adjacent pages"[^>]* data-docs-pagination=""><a href="\/start\/" rel="prev">Introduction<\/a><a href="\/end\/" rel="next">End/,
  )
  assert.match(html, /href="https:\/\/example.com\/"/)
  assert.equal(
    renderToStaticMarkup(createElement(NavigationTree, { ...input, name: "missing" })),
    "",
  )
  assert.equal(
    renderToStaticMarkup(createElement(NavigationTree, { ...input, name: "constructor" })),
    "",
  )
  const mobile = renderToStaticMarkup(
    createElement(NavigationTree, { ...input, mobile: true, menuLabel: "Chapters" }),
  )
  assert.equal(mobile.match(/data-slot="docs-sidebar"/g)?.length, 1)
  assert.match(mobile, /<div class="nav-desktop" data-docs-nav="sidebar">/)
  assert.match(
    mobile,
    /<details class="nav-mobile"><summary role="button"><span class="visually-hidden">Chapters/,
  )
  const pager = renderToStaticMarkup(
    createElement(AdjacentPages, {
      navigation: {
        next: { entity: "end", title: "End", route: "/end/", current: false },
      },
    }),
  )
  assert.match(
    pager,
    /class="page-nav pager"><a href="\/end\/" rel="next"><span>Next<\/span><span class="pager-title">End/,
  )
})

test("context-backed dimension choices respect explicit grants and locked scopes", () => {
  const root = createContextStore([
    defineContextKey({ id: "language", default: "en", values: ["en", "fr"] }),
  ])
  const readOnly = root.bridge({ read: ["language"] })
  const writable = root.bridge({ read: ["language"], write: ["language"] })
  const locked = root.scope({ values: { language: "fr" }, locked: ["language"] })
  const choices = (context: typeof readOnly) =>
    contextDimensionChoices(context, "language", context.get("language"))
  assert.deepEqual(
    choices(readOnly).map((choice) => choice.available),
    [false, false],
  )
  assert.deepEqual(
    choices(writable).map((choice) => choice.available),
    [true, true],
  )
  assert.deepEqual(
    choices(locked).filter((choice) => choice.current),
    [{ value: "fr", label: "fr", current: true, available: false }],
  )
  writable.set("language", "fr")
  assert.equal(choices(writable).find((choice) => choice.current)?.value, "fr")
  root.dispose()
})
