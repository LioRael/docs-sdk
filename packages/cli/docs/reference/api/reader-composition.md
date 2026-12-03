# @docs-sdk-dev/reader/composition

## Exports

Import from `@docs-sdk-dev/reader/composition`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AnnotationProjection

### BlockOrigin

Owner of content, including the caller that supplied a slot override.

### BlockProjection

### ContentBlock

### ContentProjections

### ContentRenderGroup

### ContentTree

### DocumentView

### FragmentInclude

### LiteralBlock

### OverlayReceipt

### SlotOverlay

A host-selected overlay supplies a semantic content entity for a named slot of a pinned upstream view.

### ViewDependency

### ViewPlacement

A location chosen by a consuming application. Embedded placements can omit a route.

### affectedViews

Re-resolve recorded reads to catch removed, changed, ambiguous and newly more-specific variants.

### blockLosses

### composeContent

Resolve a directly authored tree with the same reference and projection rules as an included fragment.

### composeOverlays

Resolve team overlays first, then feed the resulting includes to the ordinary view materializer.

### composePublishedOverlays

Compose only public exports the host opened. Retain the exact upstream and team releases in the overlay lock.

### composeView

Materialize an independently placed document. Includes and custom blocks read the same context-pinned index.

### detachFragment

Copy the resolved instance into locally owned literal blocks, retaining a receipt for the original reads.

### readFactScalar

Resolve the same scalar selector for JSON blocks and authored MDX.

### selectFactValue
