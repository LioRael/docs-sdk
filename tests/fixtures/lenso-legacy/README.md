# Lenso Docs regression slice

Four authored install editions, the root configuration and the Book Catalog OpenAPI inputs are copied from [Lenso Docs at 1d420089](https://github.com/LioRael/lenso-docs/tree/1d420089b0fcaa7166eb7f2d861f651c6800ae4b). The upstream MIT license is included. The pages live under the original docs paths. The upstream config is stored as text so its example dependencies are never imported by this workspace. The two API inputs originate at `packages/lenso-docs/examples/openapi/`.

`published-pages.json` selects the four install rows and their linked variants reference from the old built `dist/_docs/manifest.json`. The regression compares routes, identities, dimensions, titles and fragment IDs against these independently published rows.
