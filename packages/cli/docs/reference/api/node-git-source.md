# @docs-sdk-dev/node/git-source

## Exports

Import from `@docs-sdk-dev/node/git-source`. Inspect the installed entry’s TypeScript declarations for full signatures.

### GitSourceLock

### openGitSource

Open a restored mount offline. Every returned source is read-only and verified against the caller's lock.

### pinGitSource

Resolve a trusted local clone's ref once. The lock is portable between clones and contains no local paths.

### readGitHistory

Read immutable first-parent history. Shallow clones cannot establish that the requested history is complete.

### restoreGitSource

Restore the exact commit into a content-addressed cache without changing the upstream checkout or the lock.

### withFetchedGitSource

Fetch one ref or locked commit into a temporary bare repository. No upstream files are checked out.
