# Edit, persist and verify content

Start with [reader and storage](https://docs-sdk.dev/sdk/reader-storage/) and [contracts](https://docs-sdk.dev/sdk/contracts/). Check which entry owns validation before implementing a storage adapter or editor.

- Use an Edit Session to review patch candidates against a known revision. Keep source bytes and expected revisions alongside the request. Treat the review as stale when the source or an affected resource changes. Confirm accepted changes through the producer and rebuild or publish separately. Read the candidate through the normal Reader so the check exercises stored canonical content.
- Use a ContentStore at the capture boundary and a PublicationStore for published inventory and artifacts. Verify a custom adapter with the official verification entry for its role. Exercise a second write or restart, a stale revision or missing pin, and a failure during writes. Preserve valid older publications after a failed update.
- Contracts assert semantic facts. Preserve the claim, source evidence and effective context in reports. Check a success, a missing claim and an unsupported edition. A documented exception needs a reason. Keep importance and policy decisions separate from missing evidence.
- Surface original diagnostics with their locations and affected identities. Verify the portable projection when a native renderer adds structure and report any intended loss.
