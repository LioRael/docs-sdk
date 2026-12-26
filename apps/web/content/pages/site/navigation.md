---
dimensions: { locale: en }
description: "Order a manual, name its sections, and preserve inbound links when a page moves."
---

# Organize pages and navigation

A folder under `content/` groups related pages. Pages join their folder's navigation automatically. Add metadata when you want to name the folder or place particular pages ahead of the rest.

```ts title="content/handbook/_meta.ts"
import { defineMeta, nav } from "@docs-sdk-dev/site/config"

export default defineMeta({
  title: "Operations handbook",
  pages: ["backup", nav.auto({ sort: "title" }), "faq"],
})
```

File names and subfolders can occupy named positions. Generated pages participate using their document IDs. The automatic segment receives everything else. Use `sort: "path"` to sort by name, or `sort: "order"` to use a page's frontmatter order followed by its title. Without an automatic segment, unlisted items follow explicit positions. `_meta.json` accepts the same fields and uses `"..."` for the automatic segment.

Nested folders create nested navigation groups. A page's title can change independently of its filename. Set frontmatter `id` explicitly when a translated filename must share another edition's identity. Set `navigation: { hidden: true }` in a page's frontmatter to omit it from automatic navigation while keeping its route.

## Set a sidebar for a directory or page

Add `navigation.ts` or `navigation.json` beside the pages that should share a sidebar. A nested directory can provide its own file. A page can use a different sidebar from a matching companion such as `backup.navigation.ts`. An explicit `presentation.sidebar` in page or folder metadata takes precedence. Set it to `false` to hide the sidebar.

A folder's `pages` can mix filenames and navigation nodes. Use the same `nav` builders as `navigation.ts`, or write the same JSON nodes in `_meta.json`. A page companion can still select its own sidebar. A build reports a conflict if the same directory declares both metadata navigation nodes and a separate navigation file.

```ts title="content/handbook/operations/_meta.ts"
import { defineMeta, nav } from "@docs-sdk-dev/site/config"

export default defineMeta({
  pages: [
    "index",
    nav.group("Operations", [nav.document("handbook/operations/backup")]),
    nav.separator("More topics"),
    nav.auto(),
  ],
})
```

A JSON navigation file accepts the same tree as `defineNavigation`. For example, save this as `content/handbook/navigation.json` to list the handbook pages in a single group while omitting the internal directory.

```json
[
  {
    "kind": "directory",
    "path": "handbook",
    "flatten": true,
    "exclude": ["internal"]
  }
]
```

`flatten` and `exclude` apply to automatic entries. Explicit placements in `children` stay where you place them.

Use `index` to put a landing page before a directory's other entries. Groups and directories accept `defaultOpen: true` to start expanded and `collapsible: false` to keep their links visible. The folder containing the current page opens automatically.

```ts title="content/handbook/navigation.ts"
import { defineNavigation, nav } from "@docs-sdk-dev/core"

export default defineNavigation([
  nav.directory("handbook", {
    index: "handbook/index",
    defaultOpen: true,
    children: [nav.separator("Operations"), nav.auto()],
  }),
])
```

A separator adds a label between links without adding a route. For an unlabeled rule, use `nav.separator(undefined, { id: "operations" })`. Set `icon: "book"` on a navigation entry and supply `NavigationIcon({ name })` in your Solid or React theme to render it in the default desktop and mobile navigation. Return `null` for names your theme does not recognize. A custom Framework navigation tree can supply its own `icon` callback.

Add an anchor to a document ID to link to one of its headings, such as `nav.document("handbook/operations/backup#restore")`. Each edition links to the anchor on its own page. Without a `title`, the entry uses that edition's heading text. The build reports an edition that does not have the anchor, so give a translated heading the same ID with `## 恢复 [#restore]`. A URL in `nav.link` stays the same in every edition.

## Move a published page and preserve the old URL [#move-a-published-page]

When moving or renaming a page, preserve the document ID and add a redirect for the old URL. Check a bookmarked heading link as well as the page itself. Add its replacement to the project's configuration and update internal links to the new destination.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  redirects: [{ from: "/guide/recovery/", to: "/handbook/recovery/" }],
})
```

Run `docs impact` against the previous build to review removed routes before publishing. Run `docs validate` to check page and heading links.

For large manuals, set `site.navigation.sidebar` to `"window"` to limit the number of neighboring links in the generated HTML. Page outlines come from the headings in the document. A host can read and filter the same outline through the [Reader API](/reference/api/reader/).

## Group a site by product

Give the published navigation view the name `products` to use product navigation in the default Site and React themes, including the Next.js starter. Place product groups at the top, section groups beneath them, and ordinary sidebar groups beneath each section. The app's Navigation Builder resolves documents by identity in each edition context. It uses the first document in a product or section as its entry link.

```ts title="content/navigation/products.navigation.ts"
import { defineNavigation, nav } from "@docs-sdk-dev/core"

export default defineNavigation([
  nav.group("Acme Cloud", [nav.directory("cloud/guides", { role: "section" })], {
    id: "cloud",
    role: "product",
  }),
  nav.group("Acme SDK", [nav.directory("sdk/clients", { role: "section" })], {
    id: "sdk",
    role: "product",
  }),
])
```

Docs SDK discovers the file and derives its view ID, `products`. A directory placement uses the folder's `_meta` title and ordering, including localized titles and nested folders. It includes published documents under that directory for the active edition. Pages can join this view by being added to the folder.

Use `children` to mix explicit placements with a directory's automatic entries. Place `nav.auto()` where the remaining pages and folders belong. A named view can also be supplied through `site.navigation.views` or by an installed Extension. A directory path is relative to the content page root and excludes edition folders such as `@locale=fr`.

The first placement of a page determines the product and section shown on direct visits. Use distinct group IDs and keep the first route in each product and section useful on its own. A page outside the view uses the first visible product and its first section. Groups with no accessible document links are omitted from the product and section pickers. The sidebar and adjacent page links are scoped to the selected section.

The Site renders the product switcher and section bar from the view when you choose the products preset. On narrow screens they sit inside the navigation drawer. When the visible product names start with the same word, that word becomes a separate home link in the brand. The switcher shows each product's optional localized `description`. Product and section links work in static HTML. With JavaScript, the brand menu supports arrow keys and typeahead. Search starts in the current product, and readers can turn off that filter to search all allowed documents. To remember explicit product choices across visits, declare a `product` reading preference using `fromNavigation("products", { role: "product" })` and local persistence. Custom themes and other hosts can consume the same placements through `reader.navigation(identity, "products")`.

A navigation placement can organize a document with pages from other scopes. Its identity, URL, edition policy, and access rules stay with the document. Use `nav.collection("release-notes")` inside a group when generated pages should join the same navigation.

## Place controls by region

### Edit the layout in place

In the default Solid Site layout, run `docs dev --workbench`, enter Edit mode, and use the region’s **Add item** control. If a region has no add control on the current page, open the header’s add control and choose it under **Placement**. Choose a dimension or navigation view and its presentation, or enter a link. Drag a control between rows to reorder it, or onto another region’s add control to move it there. Open an item’s menu to edit a link, dimension selector or navigation view in place. You can also move or remove the item there. Layout edits update `site.theme.chrome.regions` and reopen Edit mode after the site rebuilds. Save or discard text edits before changing the layout. For regions assembled in code, edit `docs.config.ts` directly.

The **Add item** row below the table of contents adds links and page actions. In Solid Site, the corresponding `regions.outlineActions` array accepts links and the action names `markdown`, `edit`, `back-to-top`, `copy`, `chatgpt`, and `claude`. An explicit empty array hides the built-in actions. Assistant actions need a public page and `site.url`.

### Configure regions in code

In Solid Site and React Site, set `site.theme.chrome.selectors: ["platform"]` to show a picker for an existing preference. The name can refer to a site or page dimension. Its `when` determines availability and `persistence` determines how to remember a choice. Declaring a preference alone adds no global picker.

Both Site renderers accept the same regions. Set `site.renderer` to `"react"` or `"solid"` without changing the navigation configuration. To keep the title and add a separate branch picker, place the brand item later in the array or give it a `when` condition. To replace the title, change the first brand item below to `{ view: "library", presentation: "brand" }` for the active branch switcher. Keep the single tab row in `primary` and the `tree`. Each can read a different depth without assigning product or section roles. Use `{ href: "/tablet/", label: "Tablet", when: { platform: "Tablet" } }` to show a link for one choice. Hiding a link does not restrict access to its destination.

For multiple levels, define a view in `content/library.navigation.ts`. Suppose it groups documents by environment, then task, and the site has a `/community/` page. This configuration places an environment picker beside the brand and task links below it. The sidebar tree starts at the current task’s children.

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: {
    platform: {
      kind: "preference",
      values: ["Desktop", "Tablet", "Phone"],
      default: "Desktop",
      persistence: "local",
    },
  },
  site: {
    theme: {
      chrome: {
        header: "hidden",
        tree: { view: "library", depth: 2 },
        regions: {
          brand: [{ view: "library", presentation: "picker", label: "Environment" }],
          primary: [{ view: "library", depth: 1, presentation: "tabs" }],
          before: [{ dimension: "platform", presentation: "segmented" }],
          after: [{ href: "/community/", label: "Community" }],
        },
      },
    },
  },
})
```

`depth` starts at zero and follows the current page’s path. Change `header` to `"top"` to move the brand and tasks to the top bar. Each region follows array order. You can also place controls in `actions`, `article`, and `outline`. Move the repository link with `{ action: "repository" }` or render your theme’s `chromeComponents.status` with `{ component: "status" }`. For a custom action, register the control as `chromeComponents.feedback` in the theme and place `{ action: "feedback" }` in one region. An unregistered name fails the build.

Preference controls hide a single available value by default. Set `showSingle: true` to keep it visible. Use `presentation: "list"` to stack choices or `"picker"` to save space. If a menu disappears on a page, check that the view includes the page and that its path reaches the chosen depth.

## Place navigation and edition controls

The default Site theme renders a named `header` view in the header and a named `sidebar` view in the sidebar. Folder navigation that explicitly selects a sidebar also works. Add a view only where readers need navigation. Directory names by themselves leave these regions empty.

Use the theme's slots to choose a view's position and presentation. `navigationView(name, options)` renders a tree, a row of links, or a picker for the named view. A tree preserves the hierarchy authored in the view, and a picker or row of links opens each top-level entry. A group without its own URL opens its first link. Call the helper for each level you want to display.

```tsx title="site/theme.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  slots: {
    "header.navigation": ({ navigationView }) =>
      navigationView?.("sections", { presentation: "links", label: "Sections" }),
    "header.dimensions": ({ dimensionControls }) =>
      dimensionControls?.("header", "locale", { presentation: "picker" }),
    "navigation.drawer": ({ dimensionControls }) =>
      dimensionControls?.("drawer", "locale", { presentation: "picker" }),
    "article.before": ({ dimensionControls }) =>
      dimensionControls?.("article", "version", { presentation: "links", unavailable: "hide" }),
  },
})
```

Use `navigation.desktop` and `navigation.mobile` to replace the contents of the desktop sidebar and mobile drawer independently. Each helper can also be called from a custom region or layout. Edition pickers use the same resolved routes as the links and work before JavaScript loads. A language choice resolves within the current release. Set `unavailable: "disable"` to show unavailable choices in a picker, or configure an edition fallback when readers should follow a published alternative. Call `editionList?.()` in a slot to give readers direct links to all published combinations.

On an unversioned page, a version picker can open a published edition of a designated entry document. Pass `entry: { document: { scope: "guide", id: "setup" }, currentLabel: "Shared" }` with `presentation: "picker"`. The default Site resolves the entry in the current language for each version. Use the same options in `header.dimensions` and `navigation.drawer` to expose the same choices on desktop and mobile.

Set `site.theme.navigationPreset: "sidebar"` for a sidebar generated from the directory. The starter uses this preset. Set `"products"` for a layout backed by an authored `products` view.
