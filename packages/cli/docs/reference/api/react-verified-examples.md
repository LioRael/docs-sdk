# @docs-sdk-dev/react/verified-examples

## Exports

Import from `@docs-sdk-dev/react/verified-examples`. Inspect the installed entry’s TypeScript declarations for full signatures.

### VerifiedExamplesOptions

Options shared by the Solid and React verified examples plugins.

### exampleOutcome

The outcome across an example's variants: one failure fails it, and every variant must pass for it to pass.

### verifiedExamplesTheme

A badge after each example a verifier checked, naming the checks and the exact software versions they ran with,
with the same markup and stylesheet as the Site plugin. The publication carries the recorded checks, so build it
with `docs verify-examples` reports in the project: `defineTheme({ extends: verifiedExamplesTheme() })`.
