# Docs SDK Web Foundation

Read the [installed guides](docs/index.md) for this release. The package declarations give the exact API signatures.

Shared document presentation, browser behavior and theme styles used by the native Docs SDK adapters. Install the adapter for your host to get this package.

## Use a behavior in your own view

Import just the behavior you need. Each entry works without a site, theme or framework adapter.

- `@docs-sdk-dev/web/copy-primitive` exports `createCopyPrimitive(name)`. Use your own slot prefix and supply the text, success message and failure message. The button exposes `data-copy-status` and resets when the text changes.
- `@docs-sdk-dev/web/reading-observer` exports `observeReadingProgress(article, notify, options)`. Pass an abort signal and a callback that accepts a percentage. For an embedded viewport, set `bookmark` with a unique session storage key and a CSS selector for the reading anchors. Abort when the pane closes to save its position.
- `@docs-sdk-dev/web/feedback-state` exports `createFeedbackBehavior(host)`. Supply `allowed` and `submit`, then call `send(answer)`. A failed submission can be retried while the answer is still allowed. Pass a signal to ignore late responses after disposal.
- `@docs-sdk-dev/web/text-ranges` exports `splitTextRanges(offset, length, ranges)`. It returns runs with absolute UTF-16 offsets, an exclusive end and the original annotations in input order.
