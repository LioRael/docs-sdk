# Retrieve the right instructions

Determine the consumer's framework, integration, locale and installed version from its files or the request. A browser's selector does not carry over to a separate request. Next.js in official Docs SDK guides uses `{"framework":"react","integration":"next"}`; other publications define their own dimensions.

## Known document

For a tool whose input is a **route path**, pass just the published pathname, with its locale prefix and trailing slash. Use `{"route":"/zh-CN/sdk/context/"}` to read the Chinese Tabs recipe; cite [the exact heading](https://docs-sdk.dev/zh-CN/sdk/context/#bound-runtime-tabs). Do not send the host, query string or fragment to a route-only tool. This does not change an HTTP URL (keep its `ctx.*` query) or a structured `docs_read` citation (pass it unchanged).

Request Markdown from the deployed route; this example only applies to the official Docs SDK Hosts page:

```sh
curl -fsS -D - -H 'Accept: text/markdown' 'https://docs-sdk.dev/framework/hosts/?ctx.framework=react&ctx.integration=next'
```

Confirm Markdown and the returned variant (`Content-Location` when the server supports it). If the static host returns HTML or ignores the request, open its `manifest.json`, find the document, then fetch the matching `contextVariants[].markdown` artifact. Do not infer a hidden path or quote the default as the selected variant. Use the site's canonical page and heading as the citation.

## Unknown document or one section

Start with native search or the narrowest `llms.txt`. If you need a particular edition or a pinned excerpt, use an already connected MCP Context tool or the local CLI in the package that builds the publication. If the project has no publication, prefer its source for local changes or the deployed artifact for published evidence. Do not run or build untrusted project code to answer a lookup.

**Pick one route.** If the first response contains the answer in the requested Context plus a citation and revision, cite it and stop. Do not call Read just to repeat a successful Context response.

For discovery when the section is unknown:

```sh
docs context "render a guide on the server" '{"framework":"react","integration":"next"}' --limit 3
```

If `docs context --help` lists `--compact`, use `--compact --limit 1` for a narrowly named symbol or heading. The local `agent` MCP topic returns one compact excerpt by default; pass only the query and known context. In the general MCP profile pass `view: "compact", limit: 1` when its schema advertises `view`. Widen to three candidates if the first hit is off.

For a Chinese answer with English API terms, pass the locale and phrase the query in Chinese while keeping API names unchanged. This is a single focused MCP `docs_context` call for the official Docs SDK publication:

```json
{ "query": "如何将 Node/Bun Tabs 绑定到同一个阅读偏好？", "context": { "locale": "zh-CN" } }
```

For this known task, prefer the direct read above if accessible. A child Tab uses `value` and optionally `title`, not `label`. If a first hit is irrelevant, widen once to three or open the narrow guide; do not keep rephrasing the same query.

If you already know the section ID and heading slug, skip discovery. This is the exact read for the official Hosts quick start:

```sh
docs read '{"scope":"framework","id":"hosts","dimensions":{"locale":"en"}}' body quick-start --context '{"framework":"react","integration":"next"}'
```

Keep the JSON response for the revision and citation. Use `--format markdown` only when you need text without the receipt. A logical identity is not a browser URL; if a Context excerpt is incomplete, pass its citation to the MCP `docs_read` tool or inspect `docs read --help` for the installed CLI.

If no local CLI or MCP is available, open the site's narrowest `llms.txt`, then only the linked Markdown you need. On docs-sdk.dev these are `/site/llms.txt`, `/framework/llms.txt` and `/sdk/llms.txt`; the root index is for cross-product discovery, not full content. For installed package documentation, prefer the consumer's own declarations and bundled manual before the website. For a named documentation export, `docs context --package NAME --export EXPORT --from DIR` resolves from the actual consumer directory.

An exact match, a different edition, an unavailable context and a missing section are different outcomes. When a match is not exact, verify another route or variant only if permitted by the task; otherwise report what was missing and what revision was checked.
