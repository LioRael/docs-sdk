---
dimensions: { locale: en }
description: "Review changes across Site, Framework and SDK releases and choose an upgrade check."
---

# Release notes and compatibility

Use the version in the consuming application's lockfile. Consult the [runtime matrix](/reference/compatibility/) and the installed package's public exports before copying an example from the website.

| Release | What changed                                                                  | What to check                                                                                                                                                         |
| ------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.8.1   | Edition menus stay beside their triggers. Adjacent sidebar links form groups. | Switch languages on desktop and mobile and verify links from shared pages.                                                                                            |
| 0.8.0   | Navigation and edition controls can be placed independently in theme slots.   | If a directory sidebar disappears, set `site.theme.navigationPreset` to `"sidebar"` or [place a named view](/site/navigation/#place-navigation-and-edition-controls). |
| 0.7.1   | Callout alignment, spacing and theme colors changed.                          | Review any custom Callout spacing and colors in both themes.                                                                                                          |
| 0.7.0   | New standalone projects include a landing page.                               | Keep existing entry routes and opt in to entrance motion only where needed.                                                                                           |
| 0.6.0   | Removed `defineView` and `values.providers`.                                  | Use `defineSourceView` for source records, `defineDocumentView` for published documents and `values.computed` for calculations.                                       |
| 0.5.0   | Site gained the React renderer and Astro gained a host adapter.               | Check peer versions and [host boundaries](/framework/hosts/) before changing renderers.                                                                               |

## Choose a compatibility check

Use the documented public package entry points for applications. Internal entries, development tools and experimental options may change independently. While on a pre-1.0 release, pin exact package versions together and review minor releases before merging upgrades.

For a built site, retain the previous inventory digest and [review the change](/agent/maintenance/). For a software package with documentation exports, [compare the two installations](/sdk/upgrade-guide/). Keep the old deployment available until its routes, links and essential workflows pass on the candidate.

[All releases on GitHub](https://github.com/LioRael/docs-sdk/releases) · [Site changelog](https://github.com/LioRael/docs-sdk/blob/main/packages/site/CHANGELOG.md) · [Core changelog](https://github.com/LioRael/docs-sdk/blob/main/packages/core/CHANGELOG.md)
