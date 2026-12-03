# @docs-sdk-dev/cli/store

## Exports

Import from `@docs-sdk-dev/cli/store`. Inspect the installed entry’s TypeScript declarations for full signatures.

### createFileContentStore

A trusted application-owned directory. Writers cooperate via an exclusive lock; readers see atomic pointer updates.

### recoverFileContentRelease

Recover the selected immutable release into a fresh writable store under an existing parent directory.
