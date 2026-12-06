# Docs SDK in Next.js App Router

Run `bun install --frozen-lockfile` and `bun run build:packages` from the repository root. In this directory, run `bun run build` and `bun run start`. Visit `/guide/start`.

- `/guide/start`, `/guide/reference` and `/guide/preview` are prerendered and use a 60-second revalidation policy.
- `/private/guide/confidential` requires a member session. `/private/guide/releases` adds a section and attachment for paid members. `/private/guide/operations` requires an internal staff session.
- `/private/north/handbook` and `/private/south/handbook` use the verified session's organization. The same request-scoped Reader backs pages, Markdown, search, Agent excerpts, semantic facts, and the MCP handler at `/api/mcp`.
- `/guide/preview` loads its Solid, Vue or Svelte runtime and module when the corresponding island is activated. Vue and Svelte source files are compiled to JavaScript by the example's Next loaders.
- `/guide/runtime` binds authored tabs and a separate content variant to the document's Context. Its URL accepts `?ctx.runtime=bun`.
- `/guide/native-author/` combines a Server Component, an interactive counter, and a Server Action that reads a selected guide from the published Docs SDK artifacts.
- `/guide/field-console/` combines a project-owned native page and layout with a portable article projection. `/private/members/calibration` exposes the same member-only fixture through the page and `/api/agent/private/members/calibration`.
- `/guide/reference` selects the named view in `content/outlines/reference.outline.ts`. Its nested heading remains a direct fragment link before hydration.
- `/guide/profiles` previews two Build Profiles. Activation loads the selected entry and its styles, and opening the source loads the captured file.

## Try a protected route

The example reads an application-owned fixture session store from an absolute path set in `DOCS_FIXTURE_SESSIONS_FILE`. Create the file outside the application and use a test-only opaque key.

```json
{
  "demo-token": { "organization": "north", "tier": "pro", "staff": true }
}
```

Start the app with that environment variable. Send `Cookie: docs-session=demo-token` to `/private/guide/releases`, `/api/markdown/private/guide/releases`, or `/protected-assets/release-window.txt`. Remove the record and make the same requests to verify revocation. Replace the fixture resolver with your application's existing session lookup in a deployed project. Configure `DOCS_PUBLIC_ORIGIN` with its origin.

The standalone browser acceptance test copies the deployment outside the repository, starts the production server, and verifies public ISR, private access, and revocation. The production wrapper checks canonical heading anchors in Next's emitted HTML. For a Vercel preview, set the root to `examples/next`, include files outside that directory in the build, and use Node.js 22. The example's `vercel.json` installs the workspace, builds the SDK packages and compiles the public and server-only publications. Without a session store, protected routes return 404.
