# Reader portal

The examples in `src/delivery.ts`, `node-server.ts` and `worker.ts` serve a pinned Docs SDK publication through Node or Workers. The host chooses which routes render with React and which serve their static artifacts.

For a private knowledge endpoint, build a separate publication containing the facts and documents available to each audience. Open each one with `openPinnedReader`, then pass an application-owned authorization callback to `createPrivateKnowledgeHandler` from `src/private-knowledge.ts`. The callback checks the current session and returns its allowed publication or null. The handler supports `GET /search?q=…` and `GET /trace?id=…` with an optional locale. Its ranking statistics and loaded shards belong to the selected publication. Keep the underlying artifacts in private storage.

Run `node --import tsx --test tests/private-knowledge.test.ts` after `bun run check` for the two-audience HTTP fixture.

For offline delivery, `saveOfflinePublication(databasePath, inventoryRevision, origin)` in `src/offline-publication.ts` stages one verified file at a time in SQLite. Only a complete revision becomes visible. Keep the externally retained inventory digest as the edition selector. Later, open the database with `new DatabaseSync(databasePath, { readOnly: true })` and pass it to `openOfflinePublication(db, inventoryRevision)`. The resulting reader works with the same React portal, even after the build directory is gone. The host owns database retention and access control.

For the Worker, bind `PUBLICATION` to the R2 bucket and `ASSETS` to the application's asset service. Upload a build's files with their relative paths under a fresh prefix such as `releases/<inventory SHA-256>/`. After uploading, configure `PUBLICATION_PREFIX` and `INVENTORY_SHA256` together for that deployment. To roll back, select the previous prefix and digest. An omitted prefix reads from the bucket root.

A warm isolate reuses verified routing metadata for the same bucket, prefix and digest. A document HEAD request then needs no R2 reads. Document GET requests still verify the requested content bytes. Cold or concurrent requests can reopen the metadata independently. Run `node --import tsx --test tests/worker-publication.test.ts` after building packages to exercise rotation, rollback and recovery from incomplete uploads.

For Vercel, run `bun run build && node examples/react/vercel/build.mjs` in a clean checkout. The second command packages the verified site into Vercel Build Output API v3 and adds a Node function at `/api/document?route=/guide/overview/`. A GET returns the published Markdown with its build revision in `X-Docs-Build-Revision`. HEAD returns the same headers. Missing routes return 404. The function bundles the inventory, manifest and document Markdown for that deployment so each deployment URL reads its own revision. The build script also accepts a published site directory and a fresh output directory as positional arguments.
