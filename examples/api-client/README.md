# Interactive API reference

Build the help example from the repository root with `bun run docs build --root examples/content`. Pass the returned inventory revision to the local console.

```sh
node --import tsx examples/api-client/src/server.ts examples/content/dist/site <inventoryRevision>
```

Open the printed loopback URL, expand `POST /session`, select **Try it out** and **Execute**. The demo endpoint returns HTTP 204. The server reads the published OpenAPI bytes through Core’s pinned Reader. Swagger UI provides the request editor and response display. Its script and stylesheet are served from the private workspace dependency.

Run `bunx playwright test tests/api-client.spec.ts` after `bun run check` to exercise the request and verify that modified specification bytes prevent startup.
