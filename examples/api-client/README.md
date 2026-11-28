# Interactive API reference

Build the help example from the repository root with `bun run docs build --root examples/content`. Pass the returned inventory revision to the local console.

```sh
node --import tsx examples/api-client/src/server.ts examples/content/dist/site <inventoryRevision>
```

Open the printed loopback URL, expand `POST /session` and select **Execute**. The console reads the operation from the verified specification and shows the response status. The local demo endpoint returns HTTP 204. UI SDK Collapsible and Button handle keyboard input and pending requests.

**Open in Swagger UI** opens the upstream distribution at `/swagger/`. Its HTML, scripts and styles come from `swagger-ui-dist`. The host supplies its specification URL and limits execution to POST. Third-party clients can read the same document at `/openapi.json`. The browser test opens that separate Swagger UI consumer, executes the same POST, and verifies that changed specification bytes prevent the host from starting. Run `bunx playwright test tests/api-client.spec.ts` after `bun run check`.
