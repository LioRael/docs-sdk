# Host sessions with Docs Site

From the Docs SDK checkout, build and serve the example with Node:

```sh
bun run docs build --ssr --root examples/access-site
DOCS_DEMO_PASSWORD=local-only bun run docs start --host 127.0.0.1 --port 4180 --root examples/access-site
```

The example uses a small in-memory session fixture. It exists to exercise access rules against a trusted host session. Production projects bring their existing authentication and session store.

```sh
curl -i http://127.0.0.1:4180/guide/welcome/
curl -i -c /tmp/docs-site-demo.cookies -X POST http://127.0.0.1:4180/session \
  -H 'Authorization: Bearer local-only' -H 'Content-Type: application/json' \
  -d '{"account":"pro"}'
curl -i -b /tmp/docs-site-demo.cookies http://127.0.0.1:4180/guide/pro/
curl -i -b /tmp/docs-site-demo.cookies 'http://127.0.0.1:4180/api/docs/search?q=calibration'
curl -i -b /tmp/docs-site-demo.cookies -X DELETE http://127.0.0.1:4180/session
```

Use `member`, `pro`, `internal` or `orchid` as the account to change the policy results. To exercise a whole-site login gate, build again with `DOCS_DEMO_PRIVATE=1`. Keep the process loopback-only when running this fixture.
