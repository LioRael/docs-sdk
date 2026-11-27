# Reader portal

The examples in `src/delivery.ts`, `node-server.ts` and `worker.ts` serve a pinned Docs SDK publication through Node or Workers. The host chooses which routes render with React and which serve their static artifacts.

For a private knowledge endpoint, build a separate publication containing the facts and documents available to each audience. Open each one with `openPinnedReader`, then pass an application-owned authorization callback to `createPrivateKnowledgeHandler` from `src/private-knowledge.ts`. The callback checks the current session and returns its allowed publication or null. The handler supports `GET /search?q=…` and `GET /trace?id=…` with an optional locale. Its ranking statistics and loaded shards belong to the selected publication. Keep the underlying artifacts in private storage.

Run `node --import tsx --test tests/private-knowledge.test.ts` after `bun run check` for the two-audience HTTP fixture.
