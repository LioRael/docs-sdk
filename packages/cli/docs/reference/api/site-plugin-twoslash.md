# @docs-sdk-dev/site/plugins/twoslash

## Exports

Import from `@docs-sdk-dev/site/plugins/twoslash`. Inspect the installed entry’s TypeScript declarations for full signatures.

### twoslash

A theme plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Readers point at an
identifier to see its type, and see queried types and the errors a block declares under their line. Types come
from Twoslash at build time, so pages ship no compiler. A block with an error it does not declare fails the build.
Needs `@docs-sdk-dev/typescript` installed next to this package.
