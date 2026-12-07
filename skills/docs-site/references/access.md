# Configure access control

Read the [official access guide](https://docs-sdk.dev/site/access/) for authoring and deployment. For an embedded host, also read the [framework hosts guide](https://docs-sdk.dev/framework/hosts/). Check the installed exports before implementing access on an older release.

1. Resolve the host’s authenticated session in the server-side `defineAccess` context. Derive roles, subscriptions and tenant membership from that trusted session. Use Dimensions only to select content.
2. Write a named rule at the narrowest content boundary that owns the restriction. A parent rule still applies. Verify actual authored Markdown, MDX, JSON or TypeScript declarations, and verify transclusion sources and attachment paths.
3. Build a Site with `docs build --ssr` or prepare a Framework publication with `docs prepare-web --private-output .docs-sdk/private-publication.json`. Keep the server-only file or server directory outside the public asset root. A restricted Site must fail a plain static build.
4. Test anonymous, allowed, denied and revoked sessions on the deployed handler. Verify HTML, Markdown, search, semantic lookup, Agent/MCP and attachments. Check that titles, URLs and distinctive private text stay out of public files, including JavaScript and search shards. Protected responses must use `private, no-store`.

Use local `docs check` for developer-side source validation. Use the protected HTTP endpoints for a caller’s published view. Avoid configuring a public link to an attachment or external resource that requires its own authorization.
