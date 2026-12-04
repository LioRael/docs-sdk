# @docs-sdk-dev/site/plugins/image-zoom

## Exports

Import from `@docs-sdk-dev/site/plugins/image-zoom`. Inspect the installed entry’s TypeScript declarations for full signatures.

### imageZoom

Let readers enlarge content images. The default theme does not; compose this into a project theme:
`defineTheme({ extends: imageZoomTheme() })`. Each image is wrapped in a marker the Site client turns into a control
that opens the image in a dialog; without JavaScript the image is unchanged.
