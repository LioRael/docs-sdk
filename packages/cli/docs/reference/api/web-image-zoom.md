# @docs-sdk-dev/web/image-zoom

## Exports

Import from `@docs-sdk-dev/web/image-zoom`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ImageZoomLabels

Turn each content image a theme marked with `data-docs-image-zoom` into a control that opens it in a modal dialog.
Linked images keep their link. Escape, the close button or a click anywhere closes the dialog and returns focus to
the image. Without JavaScript the image is unchanged.

### mountImageZoom

Enable zoom for every marked image in the document, including images this call has not seen before. Calls share
one dialog; it is removed and the images restored when every caller's signal has aborted.
