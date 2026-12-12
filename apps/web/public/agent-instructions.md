# Docs SDK agent instructions

For a known task, use the consuming package’s installed guide or request the specific guide with `Accept: text/markdown`. Match imports and flags to the installed version. Cite the canonical route, locale and relevant heading.

- Build a standalone site with [Installation](https://docs-sdk.dev/get-started/installation/).
- Embed a guide with [Hosts](https://docs-sdk.dev/framework/hosts/) or [Astro](https://docs-sdk.dev/framework/hosts/astro/). For Next.js append `?ctx.framework=react&ctx.integration=next` to the Hosts URL and verify the returned example uses `--framework next`.
- Read one section using [Reader](https://docs-sdk.dev/sdk/reader/). For product writing, choose the [matching Skill](https://docs-sdk.dev/agent/skills/).

For an unknown route search one index first, [Site](https://docs-sdk.dev/site/llms.txt), [Framework](https://docs-sdk.dev/framework/llms.txt), [SDK](https://docs-sdk.dev/sdk/llms.txt) or [Reference](https://docs-sdk.dev/reference/llms.txt). Use the [complete index](https://docs-sdk.dev/llms.txt) for cross-topic discovery and the [Documentation API](https://docs-sdk.dev/developers/) to enumerate documents.
