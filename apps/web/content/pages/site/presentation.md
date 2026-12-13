---
dimensions: { locale: en }
description: "Show related links, properties and source details beside a page, and move them without rewriting the page."
---

# Related links and page details

Declare links and details as page data, and the Site places them. Related links appear as compact buttons under the description. Other details, such as properties, source or references, appear in the outline column between the table of contents and the page actions. Moving an item changes only the Web layout: Markdown, the manifest, Reader and agent output keep the same content.

## Add related links

List links in the page frontmatter under `links`:

```yaml title="content/pages/components/select.md"
---
title: Select
description: A control for selecting a value.
links:
  - label: Base UI
    href: https://base-ui.com/react/components/select
  - label: API reference
    href: /reference/api/select/
  - label: Source
    href: https://github.com/example/ui
    icon: github
---
```

Build the site and open the page. The three links appear in a row under the description and wrap on narrow screens. A link to another site opens in a new tab and shows an arrow. A page without `links` shows nothing extra.

| Field         | Use                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `label`       | The visible text. Required.                                                                                            |
| `href`        | An HTTP(S) or `mailto:` URL, a site path such as `/guide/`, or a path relative to the page. Other schemes are dropped. |
| `icon`        | `github`, or any name your theme's `NavigationIcon` renders.                                                           |
| `description` | A tooltip.                                                                                                             |
| `when`        | A [condition](/site/editions/) on the page's dimensions, such as `{ framework: react }`.                               |

Each edition can list its own links in its frontmatter. Use `when` when one page shows different links for different dimension values. Related links are separate from page actions such as **Open as Markdown**.

## Move or restyle an item

Each kind of detail is a presentation item with a stable ID. `links` reads the `links` field, and `metadata` shows the fields named in [`showMetadata`](/site/metadata/#set-and-display-custom-fields). Any other ID reads the custom field with the same name. Change where an item appears, or how, in `presentation.items`:

```yaml
---
title: Select
links: [...]
dependencies:
  "@ui-sdk/solid": 0.1.0
presentation:
  items:
    links: { region: outline.after, variant: list, label: Related }
    dependencies: { region: outline.after, label: Dependencies }
---
```

Changing `region` moves the item. You don't need to remove it from its old place. Set an item to `false` to hide it on one page, such as `links: false`.

| Field      | Value                                                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `region`   | Where the item appears. Items without a default appear in `outline.after`.                                                          |
| `variant`  | How it is shown. When omitted, the data chooses: a list of links shows `buttons`, an object `properties`, a list of strings `tags`. |
| `order`    | Position in the region. Items without an order follow in declaration order.                                                         |
| `label`    | A short heading above the item, useful in the outline column.                                                                       |
| `field`    | The custom field to read, when it differs from the item ID. Use it for an ID that is a reserved page field, such as `references`.   |
| `replaces` | A document section that the item stands for on the Web.                                                                             |

| Region           | Placement                                                                   |
| ---------------- | --------------------------------------------------------------------------- |
| `article.header` | Under the title and description. Default for `links` and `metadata`.        |
| `article.before` | Above the title.                                                            |
| `article.after`  | After the page navigation at the end of the article.                        |
| `outline.before` | At the top of the outline column.                                           |
| `outline.after`  | Between the table of contents and the page actions.                         |
| `content`        | Before or after a named section. Set `before` or `after` to the section ID. |

| Variant      | Shows                                                                   |
| ------------ | ----------------------------------------------------------------------- |
| `buttons`    | Links as a wrapping row of compact buttons.                             |
| `list`       | Links one per line, with the destination host for external links.       |
| `inline`     | Links as a line of text.                                                |
| `properties` | An object as label and value pairs. Values can be text, links or lists. |
| `tags`       | Strings as small chips.                                                 |
| `text`       | One string.                                                             |

## Set defaults for a site, directory or template

Settings for one item merge field by field, from the broadest layer to the page. A later `false` hides the item, and a later object brings it back with its default placement.

1. Built-in defaults, then theme and extension theme layers.
2. The site's `site.theme.presentation` in `docs.config.ts`.
3. The template that generated the page.
4. `defaults.presentation` in `_meta.json` or `_meta.ts`, from the content root down to the page's directory.
5. The page frontmatter.

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    theme: {
      presentation: {
        items: {
          links: { region: "article.header", variant: "buttons" },
          metadata: { region: "outline.after", label: "Details" },
        },
      },
    },
  },
})
```

```json title="content/pages/components/_meta.json"
{
  "defaults": {
    "presentation": { "items": { "links": { "variant": "list", "region": "outline.after" } } }
  }
}
```

A template sets defaults for every page it generates with `presentation: { items }`. An extended template inherits them and can change single fields.

## Show a section beside the outline

Template pages can move a section to an item. Name it with `replaces` and leave the item's own data empty:

```ts
import type { PresentationItems } from "@docs-sdk-dev/reader"

// Pass as `presentation: { items }` in the template definition.
export const items: PresentationItems = {
  install: { region: "outline.after", label: "Install", replaces: "install" },
}
```

The Web shows the `install` section in the outline column, leaves it out of the article and its table of contents, and keeps it in the published Markdown in reading order. If the item also has data in its field, the data is shown and the section is still left out of the Web article. [Skill pages](/site/skills/#change-the-skill-page) use this for references and source details. In Markdown and MDX pages, the body is one section, so `content` placements go before or after it.

## Render an item yourself

A theme can register renderers by variant name or item ID. The renderer receives the item, the page and the built-in rendering as `children`:

```tsx title="site/theme.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  presentation: {
    items: { dependencies: { region: "outline.after", variant: "packages" } },
    renderers: {
      packages: ({ item }) => (
        <ul>
          {Object.entries(item.value as Record<string, string>).map(([name, version]) => (
            <li>
              <code>{name}</code> {version}
            </li>
          ))}
        </ul>
      ),
    },
  },
})
```

The React `defineTheme` accepts the same `presentation` object. An extension theme layer can contribute items and renderers the same way, and later layers override earlier ones by ID.

## The outline column in Islands

The Islands outline column has three parts, in this order: the table of contents, supplemental items from `outline.after` and the `outline.after` slot, and the page actions. A part with nothing to show takes no space, and a page without a table of contents still shows its supplemental items and actions. On narrow screens, the same parts appear in the **On this page** menu. Each item appears in one region only.

## What other outputs include

Item data is custom metadata. The manifest and Reader publish it as `meta`, and the resolved settings as `presentation.items`. Published Markdown and search contain the page body, including sections that an item replaces on the Web. To give agents link text in the body, write it there as well.
