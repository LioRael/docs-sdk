# Persist reading choices

Open the Core package's documentation index or the [persistence guide](https://docs-sdk.dev/sdk/persistence/). Confirm adapter and runtime types against the installed Core and Web entries. Identify the current Context key, any explicit Dimension binding, its semantic owner, and the host that reads it. Enable `persistence: "local"` for a durable browser preference. Omit persistence for temporary example state. Keep document and section IDs stable when changing routes.

Use the existing host's shared runtime for bindings and Edition controls. Choose URL synchronization independently. Verify that an explicit shared URL or fallback can change the value rendered without updating the stored preference. Test that a reset exposes the appropriate default or URL and clears the stored value. Check the same preference in a second tab if synchronization is enabled.

Register external adapters from an Extension or inject them from the host. Pass a stable project ID and an authenticated account namespace when appropriate. Test async reads with a concurrent selection and check that the last successful choice is restored after reload. When changing the stored schema, seed an old record and exercise the real migration.

Keep public SSG and ISR independent of cookies and credentials. For personalized SSR, use a request-local snapshot and private caching, then hydrate with the same snapshot. Verify two isolated clients and confirm that changing preference storage cannot grant access to protected content.
