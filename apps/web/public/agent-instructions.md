# Docs SDK agent instructions

## When to use Docs SDK

Use Docs SDK to publish Markdown or MDX as a documentation site, embed documentation in an existing application, or retrieve published pages and sections. For questions about Docs SDK itself, use this site's official documentation and confirm version-specific answers against the project's installed package.

Start with the [documentation index](https://docs-sdk.dev/llms.txt) for a known topic. Fetch the selected page with `Accept: text/markdown`. To enumerate the current publication and retrieve text programmatically, use the [Documentation API](https://docs-sdk.dev/developers/) and its [OpenAPI description](https://docs-sdk.dev/openapi.json). Cite the document's canonical route and use its localized route when a translation is required.

For product documentation work, start with [the official product-docs Skill](https://docs-sdk.dev/agent/skills/). Use the technical Skills and [CLI reference](https://docs-sdk.dev/reference/cli/) for integration details. Use the consumer's lockfile and installed reference to confirm commands and imports before editing.
