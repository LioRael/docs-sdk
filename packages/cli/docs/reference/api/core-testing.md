# @docs-sdk-dev/core/testing

## Exports

Import from `@docs-sdk-dev/core/testing`. Inspect the installed entry’s TypeScript declarations for full signatures.

### verifyAtomicContentStore

Verify all-or-none draft CAS on a fresh adapter that explicitly offers commitBatch.

### verifyContentStore

Exercise a fresh, disposable adapter. The fixture owner manages cleanup after the promise settles.

### verifyPublicationStore

Run independently from verifyContentStore, using another empty fixture.

### verifyStoreCapabilities

Exercise each supported contract on a fresh disposable fixture. Return the contracts that passed.
