# @docs-sdk-dev/solid/content/interactive

## Exports

Import from `@docs-sdk-dev/solid/content/interactive`. Inspect the installed entry’s TypeScript declarations for full signatures.

### FileTree

### MediaZoom

### ReferencePreview

### createFileTreeBehavior

Drives a tree from outside it: "Expand all" and "Collapse all" buttons, a
link to a file, or a test. Pass it as the `controller` option.

### createMediaZoomBehavior

Opens, closes and inspects a dialog from outside it: a menu item, a hotkey,
a test, or triggers anywhere on the page. Pass it as the `controller`
option. `open()` resolves once the dialog closes, with why and any return
value. `Payload` is the type of the data triggers and `open()` pass to the content.

### createReferencePreviewBehavior

Opens, closes and inspects a popover from outside it: a toolbar, a hotkey,
a test, or triggers outside the popover. Pass it as the `controller` option.
`Payload` is the type of the data triggers and `open()` pass to the content,
and `Result` the type of `close({ returnValue })`, which `open()` resolves with.
