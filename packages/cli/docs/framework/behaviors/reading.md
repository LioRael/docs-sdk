# Reading behaviors

## createReadingPreferences

Import from `@docs-sdk-dev/web/reading` or a framework reading entry. Provide a policy of named `values` with optional defaults and a host with `read()`, optional `change(name, value)`, `allowed(name, value)` and `subscribe(name, notify)`. `choices(name)` lists policy values. `current(name)` uses the host value or valid default and returns undefined for an unsupported explicit value. `available` checks membership and write permission. `select` calls the host only for permitted input and returns whether it did so.

Quick mode shows a summary. Detailed mode also shows which artifacts are published.

## createReadingProgressBehavior

Pass a marker within the article or supply explicit `article` and `viewport` getters. The callback receives rounded percentages when progress changes. A short article is complete once it fits within the reached viewport. The observer updates on resize and handles replacement of the current article. Use `observeReadingProgress` directly for a known element and stable viewport; use `destroy()` or a lifetime signal for the behavior around an evolving document.

```ts
import { createReadingProgressBehavior } from "@docs-sdk-dev/web/reading"

export function bindProgress(article: HTMLElement, output: HTMLOutputElement) {
  const behavior = createReadingProgressBehavior(article, (value) => {
    output.value = value + "%"
  })
  return behavior.destroy
}
```

Scroll the sample article to measure reading progress from 0 to 100.

## createFeedbackBehavior

Import from `@docs-sdk-dev/web/feedback` or a framework feedback entry. The host supplies an action-time `allowed(value)` and `submit(value)`. The behavior's action returns false for a rejected or currently pending value. It sets `pending` before calling the host, then `sent` or `error`; it rejects overlapping submissions and permits retry on error. Call the cleanup from `subscribe` when the surface is removed. If the host needs abortable submission, manage the request lifetime in the transport.

Helpful writes to the browser. Reject writes to display error and then retry.

## createAppearance

Import from `@docs-sdk-dev/web/appearance`. It returns the UI SDK color-scheme preference with the Docs SDK storage key and adds `select(value)` and `applyTo(root)`. System removes `data-docs-theme`, while Light and Dark set it on the target root. Keep a copy of the disposal callback returned by `applyTo`. The module also exports the bootstrap script, values, labels and icons. The preference can run before a theme switcher mounts; use the boot script when the stored choice must apply to the document's first paint.

Choose System, Light or Dark and inspect the stored appearance preference.
