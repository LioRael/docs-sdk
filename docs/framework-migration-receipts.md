# Tagged project migration receipts

Each source row lists its native output, the first located error of each kind with its occurrence count, or the skipped dependency that blocks it. Rebuild the JSON receipts for all diagnostic occurrences. These checks cover the selected content directories.

## mintlify

Tag `2025-11-25` at `38c84e9f93ad191d9eb26d92b945d17bd0efcaf3`, directory `docs`. 16/143 native pages and 16 old URLs checked. 124 pages have direct errors and 3 depend on a skipped page.

Plan `93df2d7b43331654eeb33f27098b721b33ec0b6f57e67e3f61d5764983c7a63e`. Built inventory `d9d5a7057d68bebd9d32aeb8187d95de93b718c39f0a96a58b0f4e0946092377`.

| Source file | Result |
| --- | --- |
| docs/about/index.mdx | MIGRATE_MDX ×37 (L7) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/clients.mdx | MIGRATE_MDX ×3 (L10) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×7 (L113) Link /docs/concepts/resources matches no migrated page. |
| docs/community/antitrust.mdx | /community/antitrust → /reference/community/antitrust/ |
| docs/community/communication.mdx | /community/communication → /reference/community/communication/ |
| docs/community/governance.mdx | /community/governance → /reference/community/governance/ |
| docs/community/sep-guidelines.mdx | /community/sep-guidelines → /reference/community/sep-guidelines/ |
| docs/community/working-interest-groups.mdx | /community/working-interest-groups → /reference/community/working-interest-groups/ |
| docs/development/roadmap.mdx | MIGRATE_MDX ×1 (L6) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/develop/build-client.mdx | MIGRATE_MDX ×7 (L362) <Frame> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/develop/build-server.mdx | MIGRATE_MDX ×24 (L12) <Frame> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/develop/connect-local-servers.mdx | MIGRATE_MDX ×30 (L10) <Frame> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/develop/connect-remote-servers.mdx | MIGRATE_MDX ×23 (L29) <Steps> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/getting-started/intro.mdx | MIGRATE_MDX ×7 (L12) <Frame> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/learn/architecture.mdx | MIGRATE_MDX ×9 (L108) <Tooltip> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/learn/client-concepts.mdx | /docs/learn/client-concepts → /reference/docs/learn/client-concepts/ |
| docs/docs/learn/server-concepts.mdx | MIGRATE_MDX ×3 (L16) <br> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/sdk.mdx | MIGRATE_MDX ×14 (L10) <Cards> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/tools/inspector.mdx | MIGRATE_MDX ×5 (L80) <Frame> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/tutorials/security/authorization.mdx | MIGRATE_MDX ×24 (L33) <Steps> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/docs/tutorials/use-local-mcp-server.mdx | /docs/tutorials/use-local-mcp-server → /reference/docs/tutorials/use-local-mcp-server/ |
| docs/examples.mdx | /examples → /reference/examples/ |
| docs/faqs.mdx | MIGRATE_MDX ×2 (L42) <Frame> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L64) Link /quickstart/server matches no migrated page. |
| docs/legacy/concepts/architecture.mdx | MIGRATE_LINK_UNKNOWN ×1 (L115) Link /specification/ matches no migrated page. |
| docs/legacy/concepts/elicitation.mdx | links to docs/specification/2025-06-18/client/elicitation.mdx, which is not migrated |
| docs/legacy/concepts/prompts.mdx | /legacy/concepts/prompts → /reference/legacy/concepts/prompts/ |
| docs/legacy/concepts/resources.mdx | /legacy/concepts/resources → /reference/legacy/concepts/resources/ |
| docs/legacy/concepts/roots.mdx | /legacy/concepts/roots → /reference/legacy/concepts/roots/ |
| docs/legacy/concepts/sampling.mdx | /legacy/concepts/sampling → /reference/legacy/concepts/sampling/ |
| docs/legacy/concepts/tools.mdx | /legacy/concepts/tools → /reference/legacy/concepts/tools/ |
| docs/legacy/concepts/transports.mdx | /legacy/concepts/transports → /reference/legacy/concepts/transports/ |
| docs/legacy/tools/debugging.mdx | MIGRATE_MDX ×4 (L39) <img> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×4 (L211) Link /legacy/tools/inspector matches no migrated page. |
| docs/sdk/java/mcp-client.mdx | MIGRATE_LINK_UNKNOWN ×1 (L34) Link /quickstart/client matches no migrated page. · MIGRATE_MDX ×1 (L256) <p> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/sdk/java/mcp-overview.mdx | MIGRATE_MDX ×1 (L53) Expression "/* ![MCP Stack Architecture](/images/java/mcp-stack.svg) */" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET ×2 (L65) Image /images/java/java-mcp-client-architecture.jpg comes from the Fumadocs app's public/ folder. Copy it to public/images/java/java-mcp-client-architecture.jpg here, or the build reports a broken image. |
| docs/sdk/java/mcp-server.mdx | MIGRATE_LINK_UNKNOWN ×1 (L30) Link /quickstart/server matches no migrated page. · MIGRATE_MDX ×80 (L127) <ul> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/snippets/snippet-intro.mdx | /snippets/snippet-intro → /reference/snippets/snippet-intro/ |
| docs/specification/2024-11-05/architecture/index.mdx | MIGRATE_LINK_UNKNOWN ×1 (L180) Link /specification/2024-11-05/client matches no migrated page. |
| docs/specification/2024-11-05/basic/index.mdx | MIGRATE_MDX ×8 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/basic/lifecycle.mdx | MIGRATE_MDX ×1 (L7) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/basic/messages.mdx | MIGRATE_MDX ×1 (L7) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/basic/transports.mdx | MIGRATE_MDX ×1 (L7) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/basic/utilities/cancellation.mdx | MIGRATE_MDX ×1 (L6) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/basic/utilities/ping.mdx | MIGRATE_MDX ×1 (L6) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/basic/utilities/progress.mdx | MIGRATE_MDX ×1 (L6) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/client/roots.mdx | MIGRATE_MDX ×1 (L7) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/client/sampling.mdx | MIGRATE_MDX ×1 (L7) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/index.mdx | MIGRATE_MDX ×6 (L121) <Cards> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×2 (L140) Link /specification/2024-11-05/client matches no migrated page. |
| docs/specification/2024-11-05/server/index.mdx | MIGRATE_MDX ×5 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/server/prompts.mdx | MIGRATE_MDX ×1 (L6) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L23) Image /specification/2024-11-05/server/slash-command.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/2024-11-05/server/slash-command.png here, or the build reports a broken image. |
| docs/specification/2024-11-05/server/resources.mdx | MIGRATE_MDX ×1 (L7) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L26) Image /specification/2024-11-05/server/resource-picker.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/2024-11-05/server/resource-picker.png here, or the build reports a broken image. |
| docs/specification/2024-11-05/server/tools.mdx | MIGRATE_MDX ×1 (L7) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/server/utilities/completion.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/server/utilities/logging.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2024-11-05/server/utilities/pagination.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/architecture/index.mdx | MIGRATE_LINK_UNKNOWN ×1 (L168) Link /specification/2025-03-26/client matches no migrated page. |
| docs/specification/2025-03-26/basic/authorization.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/basic/index.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/basic/lifecycle.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/basic/transports.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/basic/utilities/cancellation.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/basic/utilities/ping.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/basic/utilities/progress.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/changelog.mdx | links to docs/specification/2024-11-05/index.mdx, which is not migrated |
| docs/specification/2025-03-26/client/roots.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/client/sampling.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/index.mdx | MIGRATE_MDX ×6 (L123) <Cards> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×2 (L142) Link /specification/2025-03-26/client matches no migrated page. |
| docs/specification/2025-03-26/server/index.mdx | MIGRATE_MDX ×5 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/server/prompts.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L22) Image /specification/2025-03-26/server/slash-command.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/2025-03-26/server/slash-command.png here, or the build reports a broken image. |
| docs/specification/2025-03-26/server/resources.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L24) Image /specification/2025-03-26/server/resource-picker.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/2025-03-26/server/resource-picker.png here, or the build reports a broken image. |
| docs/specification/2025-03-26/server/tools.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/server/utilities/completion.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/server/utilities/logging.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-03-26/server/utilities/pagination.mdx | MIGRATE_MDX ×1 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/architecture/index.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L170) Link /specification/2025-06-18/client matches no migrated page. |
| docs/specification/2025-06-18/basic/authorization.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/basic/index.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/basic/lifecycle.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/basic/security_best_practices.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/basic/transports.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/basic/utilities/cancellation.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/basic/utilities/ping.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/basic/utilities/progress.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/changelog.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/client/elicitation.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/client/roots.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/client/sampling.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/index.mdx | MIGRATE_MDX ×7 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L146) Link /specification/2025-06-18/client matches no migrated page. |
| docs/specification/2025-06-18/schema.mdx | MIGRATE_MDX ×952 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/server/index.mdx | MIGRATE_MDX ×5 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/server/prompts.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L24) Image /specification/2025-06-18/server/slash-command.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/2025-06-18/server/slash-command.png here, or the build reports a broken image. |
| docs/specification/2025-06-18/server/resources.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L26) Image /specification/2025-06-18/server/resource-picker.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/2025-06-18/server/resource-picker.png here, or the build reports a broken image. |
| docs/specification/2025-06-18/server/tools.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/server/utilities/completion.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/server/utilities/logging.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-06-18/server/utilities/pagination.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/architecture/index.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L170) Link /specification/2025-11-25/client matches no migrated page. |
| docs/specification/2025-11-25/basic/authorization.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/basic/index.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/basic/lifecycle.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/basic/security_best_practices.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/basic/transports.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/basic/utilities/cancellation.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/basic/utilities/ping.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/basic/utilities/progress.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/basic/utilities/tasks.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/changelog.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/client/elicitation.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/client/roots.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/client/sampling.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/index.mdx | MIGRATE_MDX ×7 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×2 (L146) Link /specification/2025-11-25/client matches no migrated page. |
| docs/specification/2025-11-25/schema.mdx | MIGRATE_MDX ×1407 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/server/index.mdx | MIGRATE_MDX ×5 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/server/prompts.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L24) Image /specification/2025-11-25/server/slash-command.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/2025-11-25/server/slash-command.png here, or the build reports a broken image. |
| docs/specification/2025-11-25/server/resources.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L26) Image /specification/2025-11-25/server/resource-picker.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/2025-11-25/server/resource-picker.png here, or the build reports a broken image. |
| docs/specification/2025-11-25/server/tools.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L455) Link specification/2025-11-25/schema#calltoolrequest matches no migrated page. |
| docs/specification/2025-11-25/server/utilities/completion.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/server/utilities/logging.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/2025-11-25/server/utilities/pagination.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/architecture/index.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L170) Link /specification/draft/client matches no migrated page. |
| docs/specification/draft/basic/authorization.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/basic/index.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/basic/lifecycle.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/basic/security_best_practices.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/basic/transports.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/basic/utilities/cancellation.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/basic/utilities/ping.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/basic/utilities/progress.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/basic/utilities/tasks.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/changelog.mdx | MIGRATE_MDX ×1 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/client/elicitation.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/client/roots.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/client/sampling.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/index.mdx | MIGRATE_MDX ×7 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×2 (L142) Link /specification/draft/client matches no migrated page. |
| docs/specification/draft/schema.mdx | MIGRATE_MDX ×1407 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/server/index.mdx | MIGRATE_MDX ×5 (L5) <Callout> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/server/prompts.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L24) Image /specification/draft/server/slash-command.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/draft/server/slash-command.png here, or the build reports a broken image. |
| docs/specification/draft/server/resources.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L26) Image /specification/draft/server/resource-picker.png comes from the Fumadocs app's public/ folder. Copy it to public/specification/draft/server/resource-picker.png here, or the build reports a broken image. |
| docs/specification/draft/server/tools.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L455) Link specification/draft/schema#calltoolrequest matches no migrated page. |
| docs/specification/draft/server/utilities/completion.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/server/utilities/logging.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/draft/server/utilities/pagination.mdx | MIGRATE_MDX ×2 (L5) <div> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/specification/versioning.mdx | links to docs/specification/2025-06-18/basic/lifecycle.mdx, which is not migrated |
| docs/tutorials/building-a-client-node.mdx | MIGRATE_MDX ×1 (L1) <Tab> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/tutorials/building-mcp-with-llms.mdx | /tutorials/building-mcp-with-llms → /reference/tutorials/building-mcp-with-llms/ |

## docusaurus

Tag `v3.9.2` at `abfbe5621b08407bc3dcbe6111ff118d4c22f7a1`, directory `website/docs`. 9/90 native pages and 9 old URLs checked. 56 pages have direct errors and 25 depend on a skipped page.

Plan `e6a14cf2b632f21a2c9e3bbb00a30940c418a764bfb491637085c837f06f21af`. Built inventory `d2e2e2b1454cd047c44ecc7df64eb47f83652eaf9a72f475bd871234696938b0`.

| Source file | Result |
| --- | --- |
| website/docs/advanced/architecture.mdx | MIGRATE_MDX ×1 (L13) <Zoom> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L15) Image /img/architecture.png comes from the Fumadocs app's public/ folder. Copy it to public/img/architecture.png here, or the build reports a broken image. |
| website/docs/advanced/client.mdx | links to website/docs/advanced/ssg.mdx, which is not migrated |
| website/docs/advanced/index.mdx | links to website/docs/api/plugin-methods/README.mdx, which is not migrated |
| website/docs/advanced/plugins.mdx | MIGRATE_LINK_UNKNOWN ×1 (L72) Link /__docusaurus/debug/metadata matches no migrated page. |
| website/docs/advanced/routing.mdx | MIGRATE_MDX ×7 (L86) <URLPath> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L227) Link /__docusaurus/debug/routes matches no migrated page. |
| website/docs/advanced/ssg.mdx | MIGRATE_MDX ×1 (L60) Import or export "import Tabs from '@theme/Tabs';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/docusaurus.config.js.mdx | MIGRATE_MDX ×2 (L9) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×2 (L221) Link /community/release-process matches no migrated page. · MIGRATE_ASSET ×1 (L833) Image /img/baseUrlIssueBanner.png comes from the Fumadocs app's public/ folder. Copy it to public/img/baseUrlIssueBanner.png here, or the build reports a broken image. |
| website/docs/api/misc/create-docusaurus.mdx | /docs/api/misc/create-docusaurus → /reference/api/misc/create-docusaurus/ |
| website/docs/api/misc/eslint-plugin/README.mdx | links to website/docs/api/misc/eslint-plugin/no-html-links.mdx, which is not migrated |
| website/docs/api/misc/eslint-plugin/no-html-links.mdx | MIGRATE_MDX ×1 (L7) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/misc/eslint-plugin/no-untranslated-text.mdx | MIGRATE_MDX ×1 (L7) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/misc/eslint-plugin/prefer-docusaurus-heading.mdx | links to website/docs/api/themes/theme-classic.mdx, which is not migrated |
| website/docs/api/misc/eslint-plugin/string-literal-i18n-messages.mdx | links to website/docs/i18n/i18n-introduction.mdx, which is not migrated |
| website/docs/api/misc/logger/logger.mdx | MIGRATE_ASSET_RELATIVE ×1 (L71) Image ./demo.png is relative to the page. Move it into public/ and link it by its site path, such as /images/demo.png. |
| website/docs/api/plugin-methods/README.mdx | links to website/docs/using-plugins.mdx, which is not migrated |
| website/docs/api/plugin-methods/extend-infrastructure.mdx | /docs/api/plugin-methods/extend-infrastructure → /reference/api/plugin-methods/extend-infrastructure/ |
| website/docs/api/plugin-methods/i18n-lifecycles.mdx | links to website/docs/cli.mdx, which is not migrated |
| website/docs/api/plugin-methods/lifecycle-apis.mdx | links to website/docs/docusaurus-core.mdx, which is not migrated |
| website/docs/api/plugin-methods/static-methods.mdx | /docs/api/plugin-methods/static-methods → /reference/api/plugin-methods/static-methods/ |
| website/docs/api/plugins/overview.mdx | links to website/docs/api/plugins/plugin-client-redirects.mdx, which is not migrated |
| website/docs/api/plugins/plugin-client-redirects.mdx | MIGRATE_MDX ×3 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-content-blog.mdx | MIGRATE_MDX ×13 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L10) Link blog.mdx matches no migrated page. |
| website/docs/api/plugins/plugin-content-docs.mdx | MIGRATE_MDX ×11 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-content-pages.mdx | MIGRATE_MDX ×2 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L10) Link guides/creating-pages.mdx matches no migrated page. |
| website/docs/api/plugins/plugin-css-cascade-layers.mdx | MIGRATE_MDX ×1 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-debug.mdx | MIGRATE_LINK_UNKNOWN ×1 (L38) Link /__docusaurus/debug matches no migrated page. |
| website/docs/api/plugins/plugin-google-analytics.mdx | MIGRATE_MDX ×1 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-google-gtag.mdx | MIGRATE_MDX ×2 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-google-tag-manager.mdx | MIGRATE_MDX ×1 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-ideal-image.mdx | MIGRATE_MDX ×1 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-pwa.mdx | MIGRATE_ASSET ×2 (L69) Image /img/pwa_install.gif comes from the Fumadocs app's public/ folder. Copy it to public/img/pwa_install.gif here, or the build reports a broken image. |
| website/docs/api/plugins/plugin-rsdoctor.mdx | MIGRATE_MDX ×1 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-sitemap.mdx | MIGRATE_MDX ×2 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-svgr.mdx | MIGRATE_MDX ×1 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/plugins/plugin-vercel-analytics.mdx | MIGRATE_MDX ×1 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/themes/overview.mdx | links to website/docs/api/plugins/plugin-content-blog.mdx, which is not migrated |
| website/docs/api/themes/theme-classic.mdx | MIGRATE_MDX ×2 (L8) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. |
| website/docs/api/themes/theme-configuration.mdx | MIGRATE_MDX ×23 (L10) Import or export "import APITable from '@site/src/components/APITable';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×2 (L251) Link static-assets.mdx matches no migrated page. |
| website/docs/api/themes/theme-live-codeblock.mdx | links to website/docs/guides/markdown-features/markdown-features-code-blocks.mdx, which is not migrated |
| website/docs/api/themes/theme-mermaid.mdx | /docs/api/themes/@docusaurus/theme-mermaid → /reference/api/themes/theme-mermaid/ |
| website/docs/api/themes/theme-search-algolia.mdx | links to website/docs/search.mdx, which is not migrated |
| website/docs/blog.mdx | MIGRATE_MDX ×14 (L7) Import or export "import Tabs from '@theme/Tabs';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×4 (L398) Link /tests/blog/2022/01/20/image-only-authors matches no migrated page. |
| website/docs/browser-support.mdx | /docs/browser-support → /reference/browser-support/ |
| website/docs/cli.mdx | links to website/docs/deployment.mdx, which is not migrated |
| website/docs/configuration.mdx | MIGRATE_MDX ×2 (L7) Import or export "import TOCInline from '@theme/TOCInline';" cannot run in Docs SDK content. Remove it. |
| website/docs/deployment.mdx | MIGRATE_MDX ×15 (L99) <details> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| website/docs/docusaurus-core.mdx | MIGRATE_MDX ×1 (L40) <ErrorBoundaryTestButton> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| website/docs/guides/creating-pages.mdx | MIGRATE_LINK_UNKNOWN ×1 (L84) Link /examples/markdownPageExample matches no migrated page. |
| website/docs/guides/docs/docs-create-doc.mdx | links to website/docs/api/plugins/plugin-content-docs.mdx, which is not migrated |
| website/docs/guides/docs/docs-introduction.mdx | links to website/docs/api/plugins/plugin-content-docs.mdx, which is not migrated |
| website/docs/guides/docs/docs-multi-instance.mdx | MIGRATE_LINK_UNKNOWN ×2 (L46) Link /docs matches no migrated page. |
| website/docs/guides/docs/sidebar/autogenerated.mdx | MIGRATE_MDX ×7 (L38) <details> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| website/docs/guides/docs/sidebar/index.mdx | MIGRATE_DIRECTIVE ×1 (L34) Convert the framework container to a documented Docs SDK block. |
| website/docs/guides/docs/sidebar/items.mdx | MIGRATE_LINK_UNKNOWN ×1 (L273) Link /docs/category/guides matches no migrated page. |
| website/docs/guides/docs/sidebar/multiple-sidebars.mdx | links to website/docs/guides/docs/sidebar/items.mdx, which is not migrated |
| website/docs/guides/docs/versioning.mdx | MIGRATE_MDX ×13 (L74) <dl> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| website/docs/guides/markdown-features/markdown-features-admonitions.mdx | MIGRATE_MDX ×3 (L9) Import or export "import BrowserWindow from '@site/src/components/BrowserWindow';" cannot run in Docs SDK content. Remove it. · MIGRATE_DIRECTIVE ×1 (L366) Convert the framework container to a documented Docs SDK block. |
| website/docs/guides/markdown-features/markdown-features-assets.mdx | MIGRATE_MDX ×11 (L9) Import or export "import BrowserWindow from '@site/src/components/BrowserWindow';" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET_RELATIVE ×1 (L77) Image ../../assets/docusaurus-asset-example-banner.png is relative to the page. Move it into public/ and link it by its site path, such as /images/docusaurus-asset-example-banner.png. · MIGRATE_LINK_UNKNOWN ×1 (L109) Link ../../assets/docusaurus-asset-example.docx matches no migrated page. · MIGRATE_ASSET ×2 (L212) Image /img/docusaurus_keytar.svg comes from the Fumadocs app's public/ folder. Copy it to public/img/docusaurus_keytar.svg here, or the build reports a broken image. |
| website/docs/guides/markdown-features/markdown-features-code-blocks.mdx | MIGRATE_MDX ×10 (L9) Import or export "import BrowserWindow from '@site/src/components/BrowserWindow';" cannot run in Docs SDK content. Remove it. |
| website/docs/guides/markdown-features/markdown-features-diagrams.mdx | /docs/markdown-features/diagrams → /reference/guides/markdown-features/markdown-features-diagrams/ |
| website/docs/guides/markdown-features/markdown-features-head-metadata.mdx | links to website/docs/docusaurus-core.mdx, which is not migrated |
| website/docs/guides/markdown-features/markdown-features-intro.mdx | MIGRATE_MDX ×5 (L9) Import or export "import BrowserWindow from '@site/src/components/BrowserWindow';" cannot run in Docs SDK content. Remove it. |
| website/docs/guides/markdown-features/markdown-features-links.mdx | links to website/docs/api/docusaurus.config.js.mdx, which is not migrated |
| website/docs/guides/markdown-features/markdown-features-math-equations.mdx | MIGRATE_MDX_SYNTAX ×1 (L49) Could not parse expression with acorn |
| website/docs/guides/markdown-features/markdown-features-plugins.mdx | MIGRATE_MDX ×5 (L51) <details> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| website/docs/guides/markdown-features/markdown-features-react.mdx | MIGRATE_MDX ×4 (L85) Expression "/* prettier-ignore */" cannot run in Docs SDK content. Remove it. |
| website/docs/guides/markdown-features/markdown-features-tabs.mdx | MIGRATE_MDX ×5 (L18) Expression "/* prettier-ignore */" cannot run in Docs SDK content. Remove it. |
| website/docs/guides/markdown-features/markdown-features-toc.mdx | MIGRATE_MDX ×3 (L7) Import or export "import BrowserWindow from '@site/src/components/BrowserWindow';" cannot run in Docs SDK content. Remove it. |
| website/docs/guides/whats-next.mdx | links to website/docs/blog.mdx, which is not migrated |
| website/docs/i18n/i18n-crowdin.mdx | MIGRATE_ASSET ×10 (L109) Image /img/crowdin/crowdin-create-project.png comes from the Fumadocs app's public/ folder. Copy it to public/img/crowdin/crowdin-create-project.png here, or the build reports a broken image. |
| website/docs/i18n/i18n-git.mdx | links to website/docs/i18n/i18n-tutorial.mdx, which is not migrated |
| website/docs/i18n/i18n-introduction.mdx | links to website/docs/api/docusaurus.config.js.mdx, which is not migrated |
| website/docs/i18n/i18n-tutorial.mdx | links to website/docs/api/docusaurus.config.js.mdx, which is not migrated |
| website/docs/installation.mdx | MIGRATE_MDX ×4 (L53) <details> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L188) Link /community/canary matches no migrated page. |
| website/docs/introduction.mdx | MIGRATE_LINK_UNKNOWN ×4 (L14) Link /showcase?tags=favorite matches no migrated page. · MIGRATE_ASSET ×1 (L18) Image /img/slash-introducing.svg comes from the Fumadocs app's public/ folder. Copy it to public/img/slash-introducing.svg here, or the build reports a broken image. · MIGRATE_MDX ×1 (L53) Expression "/* cSpell:ignore Yhyx Sksg */" cannot run in Docs SDK content. Remove it. |
| website/docs/migration/index.mdx | MIGRATE_MDX ×5 (L11) Import or export "import DocCardList from '@theme/DocCardList';" cannot run in Docs SDK content. Remove it. |
| website/docs/migration/v2/migration-automated.mdx | /docs/migration/v2/automated → /reference/migration/v2/migration-automated/ |
| website/docs/migration/v2/migration-manual.mdx | MIGRATE_MDX ×2 (L212) Import or export "import ColorGenerator from '@site/src/components/ColorGenerator';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L521) Link guides/creating-pages.mdx matches no migrated page. |
| website/docs/migration/v2/migration-overview.mdx | links to website/docs/migration/v2/migration-manual.mdx, which is not migrated |
| website/docs/migration/v2/migration-translated-sites.mdx | links to website/docs/i18n/i18n-crowdin.mdx, which is not migrated |
| website/docs/migration/v2/migration-versioned-sites.mdx | /docs/migration/v2/versioned-sites → /reference/migration/v2/migration-versioned-sites/ |
| website/docs/migration/v3.mdx | MIGRATE_LINK_UNKNOWN ×4 (L18) Link /blog/preparing-your-site-for-docusaurus-v3 matches no migrated page. · MIGRATE_MDX ×12 (L143) <details> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET_RELATIVE ×2 (L152) Image @site/blog/2023/09-29-preparing-your-site-for-docusaurus-v3/img/mdx2-playground-options.png is relative to the page. Move it into public/ and link it by its site path, such as /images/mdx2-playground-options.png. |
| website/docs/playground.mdx | /docs/playground → /reference/playground/ |
| website/docs/search.mdx | MIGRATE_LINK_UNKNOWN ×1 (L42) Link /blog/2021/11/21/algolia-docsearch-migration matches no migrated page. · MIGRATE_MDX ×5 (L68) <details> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_ASSET ×1 (L367) Image /img/docsearch-troubleshoot-index-facets.jpg comes from the Fumadocs app's public/ folder. Copy it to public/img/docsearch-troubleshoot-index-facets.jpg here, or the build reports a broken image. |
| website/docs/seo.mdx | MIGRATE_MDX ×2 (L11) Import or export "import BrowserWindow from '@site/src/components/BrowserWindow';" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET_RELATIVE ×1 (L165) Image ./assets/docusaurus-asset-example-banner.png is relative to the page. Move it into public/ and link it by its site path, such as /images/docusaurus-asset-example-banner.png. · MIGRATE_LINK_UNKNOWN ×1 (L202) Link /examples/noIndex matches no migrated page. |
| website/docs/static-assets.mdx | links to website/docs/guides/markdown-features/markdown-features-assets.mdx, which is not migrated |
| website/docs/styling-layout.mdx | MIGRATE_MDX ×7 (L5) Import or export "import ColorGenerator from '@site/src/components/ColorGenerator';" cannot run in Docs SDK content. Remove it. |
| website/docs/swizzling.mdx | MIGRATE_MDX ×7 (L18) <details> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×1 (L294) Link /community/support matches no migrated page. |
| website/docs/typescript-support.mdx | MIGRATE_MDX ×2 (L78) <details> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| website/docs/using-plugins.mdx | MIGRATE_LINK_UNKNOWN ×1 (L7) Link /community/resources#community-plugins matches no migrated page. |

## starlight

Tag `@astrojs/starlight@0.36.2` at `27e8b6caa1756e23da10bc88867976c73e09bf50`, directory `docs/src/content/docs`. 14/391 native pages and 14 old URLs checked. 250 pages have direct errors and 127 depend on a skipped page.

Plan `be1350f57415860512b0914b3bd5414de56c99b3fb8a294207046dfb5977f5aa`. Built inventory `e8f21c88a7dda8d67466f70522196efeff78c148a3e890d06aea88f5931a579e`.

| Source file | Result |
| --- | --- |
| docs/src/content/docs/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/components/asides.mdx | MIGRATE_MDX ×17 (L6) Import or export "import { Aside } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/badges.mdx | MIGRATE_MDX ×21 (L6) Import or export "import { Badge } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/card-grids.mdx | MIGRATE_MDX ×21 (L8) Import or export "import { Card, CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/code.mdx | MIGRATE_MDX ×11 (L6) Import or export "import { Code } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/file-tree.mdx | MIGRATE_MDX ×15 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/icons.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Icon } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/link-buttons.mdx | MIGRATE_MDX ×12 (L6) Import or export "import { LinkButton } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/link-cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/steps.mdx | MIGRATE_MDX ×6 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/tabs.mdx | MIGRATE_MDX ×24 (L11) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/components/using-components.mdx | links to docs/src/content/docs/components/cards.mdx, which is not migrated |
| docs/src/content/docs/da/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/da/guides/project-structure.mdx | MIGRATE_LINK_UNKNOWN ×1 (L15) Link /da/guides/i18n/ matches no migrated page. |
| docs/src/content/docs/da/index.mdx | MIGRATE_LAYOUT ×1 (L7) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×7 (L22) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/de/components/asides.mdx | MIGRATE_MDX ×17 (L6) Import or export "import { Aside } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/badges.mdx | MIGRATE_MDX ×21 (L6) Import or export "import { Badge } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/card-grids.mdx | MIGRATE_MDX ×21 (L8) Import or export "import { Card, CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/code.mdx | MIGRATE_MDX ×11 (L6) Import or export "import { Code } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/file-tree.mdx | MIGRATE_MDX ×15 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/icons.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Icon } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/link-buttons.mdx | MIGRATE_MDX ×12 (L6) Import or export "import { LinkButton } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/link-cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/steps.mdx | MIGRATE_MDX ×6 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/tabs.mdx | MIGRATE_MDX ×24 (L11) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/components/using-components.mdx | links to docs/src/content/docs/de/components/cards.mdx, which is not migrated |
| docs/src/content/docs/de/environmental-impact.md | /de/environmental-impact → /reference/de/environmental-impact/ |
| docs/src/content/docs/de/getting-started.mdx | links to docs/src/content/docs/de/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/de/guides/authoring-content.mdx | MIGRATE_MDX ×4 (L159) Expression "icon=\"heart\"" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L317) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/guides/customization.mdx | links to docs/src/content/docs/de/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/de/guides/i18n.mdx | MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/guides/overriding-components.mdx | links to docs/src/content/docs/de/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/de/guides/pages.mdx | links to docs/src/content/docs/de/guides/authoring-content.mdx, which is not migrated |
| docs/src/content/docs/de/guides/project-structure.mdx | links to docs/src/content/docs/de/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/de/guides/route-data.mdx | links to docs/src/content/docs/de/guides/overriding-components.mdx, which is not migrated |
| docs/src/content/docs/de/guides/sidebar.mdx | MIGRATE_MDX ×17 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/guides/site-search.mdx | links to docs/src/content/docs/de/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/de/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/manual-setup.mdx | links to docs/src/content/docs/de/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/de/reference/configuration.mdx | MIGRATE_MDX ×6 (L251) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/de/reference/frontmatter.md | links to docs/src/content/docs/de/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/de/reference/icons.mdx | MIGRATE_MDX ×2 (L32) Import or export "import IconsList from '~/components/icons-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/reference/overrides.md | links to docs/src/content/docs/de/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/de/reference/plugins.md | links to docs/src/content/docs/de/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/de/reference/route-data.mdx | links to docs/src/content/docs/de/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/de/resources/community-content.mdx | MIGRATE_MDX ×25 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/resources/plugins.mdx | MIGRATE_MDX ×49 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/de/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/de/resources/themes.mdx | MIGRATE_MDX ×2 (L13) Import or export "import ThemeGrid from '~/components/theme-grid.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/environmental-impact.md | /environmental-impact → /reference/environmental-impact/ |
| docs/src/content/docs/es/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/es/components/asides.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Aside } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/badges.mdx | MIGRATE_MDX ×21 (L6) Import or export "import { Badge } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/card-grids.mdx | MIGRATE_MDX ×21 (L8) Import or export "import { Card, CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/code.mdx | MIGRATE_MDX ×11 (L6) Import or export "import { Code } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/file-tree.mdx | MIGRATE_MDX ×15 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/icons.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Icon } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/link-buttons.mdx | MIGRATE_MDX ×12 (L6) Import or export "import { LinkButton } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/link-cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/steps.mdx | MIGRATE_MDX ×6 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/tabs.mdx | MIGRATE_MDX ×24 (L11) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/components/using-components.mdx | MIGRATE_MDX ×1 (L36) Expression "/* TODO: Actualizar esta liga cuando los docs en español de Astro incluyan el fr" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/environmental-impact.md | /es/environmental-impact → /reference/es/environmental-impact/ |
| docs/src/content/docs/es/getting-started.mdx | links to docs/src/content/docs/es/components/using-components.mdx, which is not migrated |
| docs/src/content/docs/es/guides/authoring-content.mdx | MIGRATE_MDX ×3 (L200) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/es/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L258) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/guides/customization.mdx | links to docs/src/content/docs/es/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/es/guides/i18n.mdx | MIGRATE_MDX ×3 (L177) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/guides/overriding-components.mdx | links to docs/src/content/docs/es/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/es/guides/pages.mdx | links to docs/src/content/docs/es/guides/authoring-content.mdx, which is not migrated |
| docs/src/content/docs/es/guides/project-structure.mdx | links to docs/src/content/docs/es/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/es/guides/route-data.mdx | links to docs/src/content/docs/es/guides/overriding-components.mdx, which is not migrated |
| docs/src/content/docs/es/guides/sidebar.mdx | MIGRATE_MDX ×16 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/guides/site-search.mdx | links to docs/src/content/docs/es/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/es/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/manual-setup.mdx | links to docs/src/content/docs/es/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/es/reference/configuration.mdx | MIGRATE_MDX ×3 (L246) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/es/reference/frontmatter.md | links to docs/src/content/docs/es/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/es/reference/icons.mdx | MIGRATE_MDX ×2 (L17) Import or export "import IconsList from '~/components/icons-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/reference/overrides.md | links to docs/src/content/docs/es/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/es/reference/plugins.md | links to docs/src/content/docs/es/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/es/reference/route-data.mdx | links to docs/src/content/docs/es/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/es/resources/community-content.mdx | MIGRATE_MDX ×19 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/resources/plugins.mdx | MIGRATE_MDX ×27 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/es/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/es/resources/themes.mdx | MIGRATE_MDX ×2 (L13) Import or export "import ThemeGrid from '~/components/theme-grid.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/fr/components/asides.mdx | MIGRATE_MDX ×17 (L6) Import or export "import { Aside } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/badges.mdx | MIGRATE_MDX ×21 (L6) Import or export "import { Badge } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/card-grids.mdx | MIGRATE_MDX ×21 (L8) Import or export "import { Card, CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/code.mdx | MIGRATE_MDX ×11 (L6) Import or export "import { Code } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/file-tree.mdx | MIGRATE_MDX ×15 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/icons.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Icon } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/link-buttons.mdx | MIGRATE_MDX ×12 (L6) Import or export "import { LinkButton } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/link-cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/steps.mdx | MIGRATE_MDX ×6 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/tabs.mdx | MIGRATE_MDX ×24 (L11) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/components/using-components.mdx | links to docs/src/content/docs/fr/components/cards.mdx, which is not migrated |
| docs/src/content/docs/fr/environmental-impact.md | /fr/environmental-impact → /reference/fr/environmental-impact/ |
| docs/src/content/docs/fr/getting-started.mdx | links to docs/src/content/docs/fr/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/fr/guides/authoring-content.mdx | MIGRATE_MDX ×4 (L159) Expression "icon=\"heart\"" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L317) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/guides/customization.mdx | links to docs/src/content/docs/fr/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/fr/guides/i18n.mdx | MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/guides/overriding-components.mdx | links to docs/src/content/docs/fr/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/fr/guides/pages.mdx | links to docs/src/content/docs/fr/guides/authoring-content.mdx, which is not migrated |
| docs/src/content/docs/fr/guides/project-structure.mdx | links to docs/src/content/docs/fr/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/fr/guides/route-data.mdx | links to docs/src/content/docs/fr/guides/overriding-components.mdx, which is not migrated |
| docs/src/content/docs/fr/guides/sidebar.mdx | MIGRATE_MDX ×17 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/guides/site-search.mdx | links to docs/src/content/docs/fr/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/fr/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/manual-setup.mdx | links to docs/src/content/docs/fr/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/fr/reference/configuration.mdx | MIGRATE_MDX ×6 (L249) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/fr/reference/frontmatter.md | links to docs/src/content/docs/fr/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/fr/reference/icons.mdx | MIGRATE_MDX ×2 (L30) Import or export "import IconsList from '~/components/icons-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/reference/overrides.md | links to docs/src/content/docs/fr/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/fr/reference/plugins.md | links to docs/src/content/docs/fr/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/fr/reference/route-data.mdx | links to docs/src/content/docs/fr/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/fr/resources/community-content.mdx | MIGRATE_MDX ×25 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/resources/plugins.mdx | MIGRATE_MDX ×49 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/fr/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/fr/resources/themes.mdx | MIGRATE_MDX ×2 (L13) Import or export "import ThemeGrid from '~/components/theme-grid.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/getting-started.mdx | links to docs/src/content/docs/guides/customization.mdx, which is not migrated |
| docs/src/content/docs/guides/authoring-content.mdx | MIGRATE_MDX ×4 (L159) Expression "icon=\"heart\"" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L175) Link / matches no migrated page. |
| docs/src/content/docs/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L305) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/guides/customization.mdx | MIGRATE_LINK_UNKNOWN ×1 (L117) Link / matches no migrated page. |
| docs/src/content/docs/guides/i18n.mdx | MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/guides/overriding-components.mdx | links to docs/src/content/docs/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/guides/pages.mdx | links to docs/src/content/docs/guides/authoring-content.mdx, which is not migrated |
| docs/src/content/docs/guides/project-structure.mdx | links to docs/src/content/docs/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/guides/route-data.mdx | links to docs/src/content/docs/guides/overriding-components.mdx, which is not migrated |
| docs/src/content/docs/guides/sidebar.mdx | MIGRATE_MDX ×17 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/guides/site-search.mdx | links to docs/src/content/docs/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/hi/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/hi/environmental-impact.md | /hi/environmental-impact → /reference/hi/environmental-impact/ |
| docs/src/content/docs/hi/getting-started.mdx | MIGRATE_LINK_UNKNOWN ×4 (L88) Link /hi/guides/pages/ matches no migrated page. |
| docs/src/content/docs/hi/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L256) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/hi/guides/customization.mdx | MIGRATE_LINK_UNKNOWN ×9 (L29) Link /hi/reference/configuration/#logo matches no migrated page. |
| docs/src/content/docs/hi/guides/i18n.mdx | MIGRATE_LINK_UNKNOWN ×3 (L14) Link /hi/reference/configuration/#locales matches no migrated page. · MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/hi/guides/overriding-components.md | MIGRATE_LINK_UNKNOWN ×6 (L21) Link /hi/reference/overrides/ matches no migrated page. |
| docs/src/content/docs/hi/guides/project-structure.mdx | links to docs/src/content/docs/hi/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/hi/guides/sidebar.mdx | MIGRATE_MDX ×13 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×7 (L54) Link /hi/reference/configuration/#sidebar matches no migrated page. |
| docs/src/content/docs/hi/guides/site-search.mdx | MIGRATE_LINK_UNKNOWN ×2 (L16) Link /hi/reference/frontmatter/#pagefind matches no migrated page. |
| docs/src/content/docs/hi/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/hi/manual-setup.mdx | MIGRATE_LINK_UNKNOWN ×2 (L61) Link /hi/reference/configuration/ matches no migrated page. |
| docs/src/content/docs/id/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/id/environmental-impact.md | /id/environmental-impact → /reference/id/environmental-impact/ |
| docs/src/content/docs/id/getting-started.mdx | MIGRATE_LINK_UNKNOWN ×2 (L88) Link /id/guides/pages/ matches no migrated page. |
| docs/src/content/docs/id/guides/authoring-content.md | links to docs/src/content/docs/id/getting-started.mdx, which is not migrated |
| docs/src/content/docs/id/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L258) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/id/guides/customization.mdx | links to docs/src/content/docs/id/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/id/guides/i18n.mdx | MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L281) Link /id/reference/plugins/#injecttranslations matches no migrated page. |
| docs/src/content/docs/id/guides/overriding-components.md | MIGRATE_LINK_UNKNOWN ×5 (L23) Link /id/reference/overrides/ matches no migrated page. |
| docs/src/content/docs/id/guides/project-structure.mdx | links to docs/src/content/docs/id/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/id/guides/sidebar.mdx | MIGRATE_MDX ×16 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L194) Link /id/reference/route-data/#slug matches no migrated page. |
| docs/src/content/docs/id/guides/site-search.mdx | links to docs/src/content/docs/id/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/id/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/id/manual-setup.mdx | links to docs/src/content/docs/id/getting-started.mdx, which is not migrated |
| docs/src/content/docs/id/reference/configuration.mdx | MIGRATE_MDX ×3 (L245) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×4 (L587) Link /id/reference/overrides/ matches no migrated page. |
| docs/src/content/docs/id/reference/frontmatter.md | links to docs/src/content/docs/id/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/index.mdx | MIGRATE_ROOT_PLACEMENT ×1 (L1) Choose the Site home placement to preserve the upstream root URL. · MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/it/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/it/environmental-impact.md | /it/environmental-impact → /reference/it/environmental-impact/ |
| docs/src/content/docs/it/getting-started.mdx | MIGRATE_LINK_UNKNOWN ×1 (L94) Link /it/components/using-components/ matches no migrated page. |
| docs/src/content/docs/it/guides/authoring-content.md | links to docs/src/content/docs/it/getting-started.mdx, which is not migrated |
| docs/src/content/docs/it/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L256) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/it/guides/customization.mdx | links to docs/src/content/docs/it/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/it/guides/i18n.mdx | MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/it/guides/overriding-components.mdx | links to docs/src/content/docs/it/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/it/guides/pages.mdx | links to docs/src/content/docs/it/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/it/guides/project-structure.mdx | links to docs/src/content/docs/it/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/it/guides/sidebar.mdx | MIGRATE_MDX ×15 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/it/guides/site-search.mdx | links to docs/src/content/docs/it/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/it/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/it/manual-setup.mdx | links to docs/src/content/docs/it/getting-started.mdx, which is not migrated |
| docs/src/content/docs/it/reference/configuration.mdx | MIGRATE_MDX ×3 (L245) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/it/reference/frontmatter.md | links to docs/src/content/docs/it/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/it/reference/overrides.md | links to docs/src/content/docs/it/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/it/reference/plugins.md | links to docs/src/content/docs/it/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/it/resources/community-content.mdx | MIGRATE_MDX ×19 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/it/resources/plugins.mdx | MIGRATE_MDX ×24 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/it/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/ja/components/asides.mdx | MIGRATE_MDX ×17 (L6) Import or export "import { Aside } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/badges.mdx | MIGRATE_MDX ×21 (L6) Import or export "import { Badge } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/card-grids.mdx | MIGRATE_MDX ×21 (L8) Import or export "import { Card, CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/code.mdx | MIGRATE_MDX ×11 (L6) Import or export "import { Code } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/file-tree.mdx | MIGRATE_MDX ×15 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/icons.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Icon } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/link-buttons.mdx | MIGRATE_MDX ×12 (L6) Import or export "import { LinkButton } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/link-cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/steps.mdx | MIGRATE_MDX ×6 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/tabs.mdx | MIGRATE_MDX ×24 (L11) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/components/using-components.mdx | links to docs/src/content/docs/ja/components/cards.mdx, which is not migrated |
| docs/src/content/docs/ja/environmental-impact.md | /ja/environmental-impact → /reference/ja/environmental-impact/ |
| docs/src/content/docs/ja/getting-started.mdx | links to docs/src/content/docs/ja/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/ja/guides/authoring-content.mdx | MIGRATE_MDX ×1 (L198) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/ja/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L254) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/guides/customization.mdx | links to docs/src/content/docs/ja/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/ja/guides/i18n.mdx | MIGRATE_MDX ×4 (L147) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/guides/overriding-components.mdx | links to docs/src/content/docs/ja/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/ja/guides/pages.mdx | links to docs/src/content/docs/ja/guides/authoring-content.mdx, which is not migrated |
| docs/src/content/docs/ja/guides/project-structure.mdx | links to docs/src/content/docs/ja/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/ja/guides/route-data.mdx | MIGRATE_LINK_UNKNOWN ×3 (L11) Link /ja/reference/route-data/ matches no migrated page. |
| docs/src/content/docs/ja/guides/sidebar.mdx | MIGRATE_MDX ×13 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/guides/site-search.mdx | links to docs/src/content/docs/ja/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/ja/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/manual-setup.mdx | links to docs/src/content/docs/ja/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ja/reference/configuration.mdx | MIGRATE_MDX ×3 (L242) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/ja/reference/frontmatter.md | links to docs/src/content/docs/ja/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/ja/reference/icons.mdx | MIGRATE_MDX ×2 (L29) Import or export "import IconsList from '~/components/icons-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/reference/overrides.md | links to docs/src/content/docs/ja/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ja/reference/plugins.md | links to docs/src/content/docs/ja/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ja/resources/community-content.mdx | MIGRATE_MDX ×17 (L10) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/resources/plugins.mdx | MIGRATE_MDX ×16 (L18) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/ja/resources/showcase.mdx | MIGRATE_MDX ×2 (L14) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ja/resources/themes.mdx | MIGRATE_MDX ×2 (L13) Import or export "import ThemeGrid from '~/components/theme-grid.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/ko/components/asides.mdx | MIGRATE_MDX ×17 (L6) Import or export "import { Aside } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/badges.mdx | MIGRATE_MDX ×21 (L6) Import or export "import { Badge } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/card-grids.mdx | MIGRATE_MDX ×21 (L8) Import or export "import { Card, CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/code.mdx | MIGRATE_MDX ×11 (L6) Import or export "import { Code } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/file-tree.mdx | MIGRATE_MDX ×15 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/icons.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Icon } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/link-buttons.mdx | MIGRATE_MDX ×12 (L6) Import or export "import { LinkButton } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/link-cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/steps.mdx | MIGRATE_MDX ×6 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/tabs.mdx | MIGRATE_MDX ×25 (L11) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/components/using-components.mdx | links to docs/src/content/docs/ko/components/cards.mdx, which is not migrated |
| docs/src/content/docs/ko/environmental-impact.md | /ko/environmental-impact → /reference/ko/environmental-impact/ |
| docs/src/content/docs/ko/getting-started.mdx | links to docs/src/content/docs/ko/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/ko/guides/authoring-content.mdx | MIGRATE_MDX ×4 (L161) Expression "icon=\"heart\"" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L300) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/guides/customization.mdx | links to docs/src/content/docs/ko/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/ko/guides/i18n.mdx | MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/guides/overriding-components.mdx | links to docs/src/content/docs/ko/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/ko/guides/pages.mdx | links to docs/src/content/docs/ko/guides/authoring-content.mdx, which is not migrated |
| docs/src/content/docs/ko/guides/project-structure.mdx | links to docs/src/content/docs/ko/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/ko/guides/route-data.mdx | links to docs/src/content/docs/ko/guides/overriding-components.mdx, which is not migrated |
| docs/src/content/docs/ko/guides/sidebar.mdx | MIGRATE_MDX ×17 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/guides/site-search.mdx | links to docs/src/content/docs/ko/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/ko/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/manual-setup.mdx | links to docs/src/content/docs/ko/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ko/reference/configuration.mdx | MIGRATE_MDX ×6 (L248) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/ko/reference/frontmatter.md | links to docs/src/content/docs/ko/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/ko/reference/icons.mdx | MIGRATE_MDX ×2 (L30) Import or export "import IconsList from '~/components/icons-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/reference/overrides.md | links to docs/src/content/docs/ko/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ko/reference/plugins.md | links to docs/src/content/docs/ko/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/ko/reference/route-data.mdx | links to docs/src/content/docs/ko/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ko/resources/community-content.mdx | MIGRATE_MDX ×25 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/resources/plugins.mdx | MIGRATE_MDX ×49 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/ko/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ko/resources/themes.mdx | MIGRATE_MDX ×2 (L13) Import or export "import ThemeGrid from '~/components/theme-grid.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/manual-setup.mdx | links to docs/src/content/docs/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/pt-br/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/pt-br/environmental-impact.md | /pt-br/environmental-impact → /reference/pt-br/environmental-impact/ |
| docs/src/content/docs/pt-br/getting-started.mdx | MIGRATE_LINK_UNKNOWN ×1 (L94) Link /pt-br/components/using-components/ matches no migrated page. |
| docs/src/content/docs/pt-br/guides/authoring-content.md | links to docs/src/content/docs/pt-br/getting-started.mdx, which is not migrated |
| docs/src/content/docs/pt-br/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L256) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/pt-br/guides/customization.mdx | links to docs/src/content/docs/pt-br/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/pt-br/guides/i18n.mdx | MIGRATE_MDX ×2 (L144) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/pt-br/guides/overriding-components.md | links to docs/src/content/docs/pt-br/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/pt-br/guides/pages.mdx | links to docs/src/content/docs/pt-br/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/pt-br/guides/project-structure.mdx | links to docs/src/content/docs/pt-br/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/pt-br/guides/sidebar.mdx | MIGRATE_MDX ×13 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/pt-br/guides/site-search.mdx | links to docs/src/content/docs/pt-br/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/pt-br/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×7 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/pt-br/manual-setup.mdx | links to docs/src/content/docs/pt-br/getting-started.mdx, which is not migrated |
| docs/src/content/docs/pt-br/reference/configuration.mdx | MIGRATE_MDX ×3 (L211) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/pt-br/reference/frontmatter.md | links to docs/src/content/docs/pt-br/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/pt-br/reference/overrides.md | links to docs/src/content/docs/pt-br/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/pt-br/reference/plugins.md | links to docs/src/content/docs/pt-br/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/pt-br/resources/community-content.mdx | MIGRATE_MDX ×17 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/pt-br/resources/plugins.mdx | MIGRATE_MDX ×22 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/pt-br/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/pt-pt/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/pt-pt/environmental-impact.md | /pt-pt/environmental-impact → /reference/pt-pt/environmental-impact/ |
| docs/src/content/docs/pt-pt/getting-started.mdx | MIGRATE_LINK_UNKNOWN ×7 (L42) Link /pt-pt/guides/project-structure/ matches no migrated page. |
| docs/src/content/docs/pt-pt/index.mdx | MIGRATE_LAYOUT ×1 (L16) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L31) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/pt-pt/manual-setup.mdx | MIGRATE_MDX ×4 (L19) <Tabs> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×3 (L47) Link /pt-pt/reference/configuration/ matches no migrated page. |
| docs/src/content/docs/pt-pt/resources/community-content.mdx | MIGRATE_MDX ×19 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/pt-pt/resources/plugins.mdx | MIGRATE_LINK_UNKNOWN ×1 (L15) Link /pt-pt/reference/plugins/ matches no migrated page. · MIGRATE_MDX ×33 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/pt-pt/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/reference/configuration.mdx | MIGRATE_MDX ×6 (L249) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/reference/frontmatter.md | links to docs/src/content/docs/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/reference/icons.mdx | MIGRATE_MDX ×2 (L30) Import or export "import IconsList from '~/components/icons-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/reference/overrides.md | links to docs/src/content/docs/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/reference/plugins.md | links to docs/src/content/docs/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/reference/route-data.mdx | links to docs/src/content/docs/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/resources/community-content.mdx | MIGRATE_MDX ×25 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/resources/plugins.mdx | MIGRATE_MDX ×49 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/resources/themes.mdx | MIGRATE_MDX ×2 (L13) Import or export "import ThemeGrid from '~/components/theme-grid.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/ru/components/asides.mdx | MIGRATE_MDX ×17 (L6) Import or export "import { Aside } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/badges.mdx | MIGRATE_MDX ×21 (L6) Import or export "import { Badge } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/card-grids.mdx | MIGRATE_MDX ×21 (L8) Import or export "import { Card, CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/code.mdx | MIGRATE_MDX ×11 (L6) Import or export "import { Code } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/file-tree.mdx | MIGRATE_MDX ×15 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/icons.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Icon } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/link-buttons.mdx | MIGRATE_MDX ×12 (L6) Import or export "import { LinkButton } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/link-cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/steps.mdx | MIGRATE_MDX ×6 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/tabs.mdx | MIGRATE_MDX ×24 (L11) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/components/using-components.mdx | links to docs/src/content/docs/ru/components/cards.mdx, which is not migrated |
| docs/src/content/docs/ru/environmental-impact.md | /ru/environmental-impact → /reference/ru/environmental-impact/ |
| docs/src/content/docs/ru/getting-started.mdx | links to docs/src/content/docs/ru/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/ru/guides/authoring-content.mdx | MIGRATE_MDX ×4 (L159) Expression "icon=\"heart\"" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L305) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/guides/customization.mdx | links to docs/src/content/docs/ru/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/ru/guides/i18n.mdx | MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/guides/overriding-components.mdx | links to docs/src/content/docs/ru/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/ru/guides/pages.mdx | links to docs/src/content/docs/ru/guides/authoring-content.mdx, which is not migrated |
| docs/src/content/docs/ru/guides/project-structure.mdx | links to docs/src/content/docs/ru/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/ru/guides/route-data.mdx | links to docs/src/content/docs/ru/guides/overriding-components.mdx, which is not migrated |
| docs/src/content/docs/ru/guides/sidebar.mdx | MIGRATE_MDX ×17 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/guides/site-search.mdx | links to docs/src/content/docs/ru/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/ru/index.mdx | MIGRATE_LAYOUT ×1 (L16) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L31) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/manual-setup.mdx | links to docs/src/content/docs/ru/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ru/reference/configuration.mdx | MIGRATE_MDX ×6 (L249) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/ru/reference/frontmatter.md | links to docs/src/content/docs/ru/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/ru/reference/icons.mdx | MIGRATE_MDX ×2 (L30) Import or export "import IconsList from '~/components/icons-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/reference/overrides.md | links to docs/src/content/docs/ru/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ru/reference/plugins.md | links to docs/src/content/docs/ru/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/ru/reference/route-data.mdx | links to docs/src/content/docs/ru/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/ru/resources/community-content.mdx | MIGRATE_MDX ×25 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/resources/plugins.mdx | MIGRATE_MDX ×47 (L20) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/ru/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/ru/resources/themes.mdx | MIGRATE_MDX ×2 (L13) Import or export "import ThemeGrid from '~/components/theme-grid.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/tr/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/tr/environmental-impact.md | /tr/environmental-impact → /reference/tr/environmental-impact/ |
| docs/src/content/docs/tr/getting-started.mdx | MIGRATE_LINK_UNKNOWN ×4 (L88) Link /tr/guides/pages/ matches no migrated page. |
| docs/src/content/docs/tr/guides/authoring-content.md | MIGRATE_LINK_UNKNOWN ×3 (L24) Link /tr/reference/frontmatter/ matches no migrated page. |
| docs/src/content/docs/tr/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L256) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/tr/guides/customization.mdx | MIGRATE_LINK_UNKNOWN ×9 (L29) Link /tr/reference/configuration/#logo matches no migrated page. |
| docs/src/content/docs/tr/guides/project-structure.mdx | MIGRATE_LINK_UNKNOWN ×1 (L15) Link /tr/guides/i18n/ matches no migrated page. |
| docs/src/content/docs/tr/guides/sidebar.mdx | MIGRATE_MDX ×13 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×6 (L57) Link /tr/reference/configuration/#sidebar matches no migrated page. |
| docs/src/content/docs/tr/index.mdx | MIGRATE_LAYOUT ×1 (L10) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L25) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/tr/manual-setup.mdx | MIGRATE_LINK_UNKNOWN ×2 (L61) Link /tr/reference/configuration/ matches no migrated page. |
| docs/src/content/docs/tr/resources/community-content.mdx | MIGRATE_MDX ×17 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/tr/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/uk/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/uk/getting-started.mdx | MIGRATE_LINK_UNKNOWN ×7 (L42) Link /uk/guides/project-structure/ matches no migrated page. |
| docs/src/content/docs/uk/index.mdx | MIGRATE_LAYOUT ×1 (L16) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L31) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/uk/manual-setup.mdx | MIGRATE_MDX ×4 (L19) <Tabs> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. · MIGRATE_LINK_UNKNOWN ×3 (L47) Link /uk/reference/configuration/ matches no migrated page. |
| docs/src/content/docs/zh-cn/404.md | MIGRATE_LAYOUT ×1 (L6) The source layout contributes content or behavior that needs a host projection. |
| docs/src/content/docs/zh-cn/components/asides.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Aside } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/badges.mdx | MIGRATE_MDX ×21 (L6) Import or export "import { Badge } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/card-grids.mdx | MIGRATE_MDX ×21 (L8) Import or export "import { Card, CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/code.mdx | MIGRATE_MDX ×11 (L6) Import or export "import { Code } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/file-tree.mdx | MIGRATE_MDX ×15 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/icons.mdx | MIGRATE_MDX ×14 (L6) Import or export "import { Icon } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/link-buttons.mdx | MIGRATE_MDX ×12 (L6) Import or export "import { LinkButton } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/link-cards.mdx | MIGRATE_MDX ×10 (L8) Import or export "import { LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/steps.mdx | MIGRATE_MDX ×6 (L10) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/tabs.mdx | MIGRATE_MDX ×24 (L11) Import or export "import Preview from '~/components/component-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/components/using-components.mdx | links to docs/src/content/docs/zh-cn/components/cards.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/environmental-impact.md | /zh-cn/environmental-impact → /reference/zh-cn/environmental-impact/ |
| docs/src/content/docs/zh-cn/getting-started.mdx | links to docs/src/content/docs/zh-cn/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/guides/authoring-content.mdx | MIGRATE_MDX ×3 (L200) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/zh-cn/guides/css-and-tailwind.mdx | MIGRATE_MDX ×4 (L259) Import or export "import ThemeDesigner from '~/components/theme-designer.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/guides/customization.mdx | links to docs/src/content/docs/zh-cn/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/guides/i18n.mdx | MIGRATE_MDX ×3 (L178) Import or export "import LanguagesList from '~/components/languages-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/guides/overriding-components.mdx | links to docs/src/content/docs/zh-cn/guides/css-and-tailwind.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/guides/pages.mdx | links to docs/src/content/docs/zh-cn/guides/authoring-content.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/guides/project-structure.mdx | links to docs/src/content/docs/zh-cn/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/guides/route-data.mdx | links to docs/src/content/docs/zh-cn/guides/overriding-components.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/guides/sidebar.mdx | MIGRATE_MDX ×16 (L7) Import or export "import SidebarPreview from '~/components/sidebar-preview.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/guides/site-search.mdx | links to docs/src/content/docs/zh-cn/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/index.mdx | MIGRATE_LAYOUT ×1 (L16) The source layout contributes content or behavior that needs a host projection. · MIGRATE_MDX ×20 (L31) Import or export "import { CardGrid, Card } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/manual-setup.mdx | links to docs/src/content/docs/zh-cn/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/reference/configuration.mdx | MIGRATE_MDX ×6 (L244) <code> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/zh-cn/reference/frontmatter.md | links to docs/src/content/docs/zh-cn/guides/sidebar.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/reference/icons.mdx | MIGRATE_MDX ×2 (L30) Import or export "import IconsList from '~/components/icons-list.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/reference/overrides.md | links to docs/src/content/docs/zh-cn/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/reference/plugins.md | links to docs/src/content/docs/zh-cn/guides/i18n.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/reference/route-data.mdx | links to docs/src/content/docs/zh-cn/reference/configuration.mdx, which is not migrated |
| docs/src/content/docs/zh-cn/resources/community-content.mdx | MIGRATE_MDX ×23 (L11) Import or export "import { CardGrid, LinkCard } from '@astrojs/starlight/components';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/resources/plugins.mdx | MIGRATE_MDX ×40 (L19) <CardGrid> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/src/content/docs/zh-cn/resources/showcase.mdx | MIGRATE_MDX ×2 (L15) Import or export "import ShowcaseSites from '~/components/showcase-sites.astro';" cannot run in Docs SDK content. Remove it. |
| docs/src/content/docs/zh-cn/resources/themes.mdx | MIGRATE_MDX ×2 (L13) Import or export "import ThemeGrid from '~/components/theme-grid.astro';" cannot run in Docs SDK content. Remove it. |

## vitepress

Tag `v1.6.4` at `1fc537b78cda287fa23c1129a815ad9455fd8106`, directory `docs/en`. 4/36 native pages and 4 old URLs checked. 10 pages have direct errors and 22 depend on a skipped page.

Plan `e970f1656b3f51e4c5a63a03864597c0ef4779de8d5ca17cbe5569ea8cb9b4f4`. Built inventory `2588792b0a891b269a16ba61a7b972b32bc0ef190f85eb76b40fb992d3654ae8`.

| Source file | Result |
| --- | --- |
| docs/en/guide/asset-handling.md | links to docs/en/guide/routing.md, which is not migrated |
| docs/en/guide/cms.md | MIGRATE_RUNTIME ×2 (L47) This Vue expression or source include needs a captured static projection. |
| docs/en/guide/custom-theme.md | links to docs/en/guide/extending-default-theme.md, which is not migrated |
| docs/en/guide/data-loading.md | links to docs/en/guide/routing.md, which is not migrated |
| docs/en/guide/deploy.md | links to docs/en/guide/asset-handling.md, which is not migrated |
| docs/en/guide/extending-default-theme.md | MIGRATE_ASSET ×1 (L297) Image /appearance-toggle-transition.webp comes from the Fumadocs app's public/ folder. Copy it to public/appearance-toggle-transition.webp here, or the build reports a broken image. |
| docs/en/guide/frontmatter.md | links to docs/en/reference/runtime-api.md, which is not migrated |
| docs/en/guide/getting-started.md | MIGRATE_DIRECTIVE ×4 (L18) Convert the framework container to a documented Docs SDK block. · MIGRATE_RUNTIME ×1 (L90) This Vue expression or source include needs a captured static projection. |
| docs/en/guide/i18n.md | links to docs/en/reference/default-theme-search.md, which is not migrated |
| docs/en/guide/markdown.md | MIGRATE_RUNTIME ×6 (L644) This Vue expression or source include needs a captured static projection. · MIGRATE_DIRECTIVE ×2 (L726) Convert the framework container to a documented Docs SDK block. |
| docs/en/guide/migration-from-vitepress-0.md | links to docs/en/reference/default-theme-home-page.md, which is not migrated |
| docs/en/guide/migration-from-vuepress.md | links to docs/en/guide/asset-handling.md, which is not migrated |
| docs/en/guide/mpa-mode.md | /guide/mpa-mode → /reference/guide/mpa-mode/ |
| docs/en/guide/routing.md | MIGRATE_LINK_UNKNOWN ×1 (L110) Link /pure.html matches no migrated page. |
| docs/en/guide/sitemap-generation.md | links to docs/en/reference/default-theme-last-updated.md, which is not migrated |
| docs/en/guide/ssr-compat.md | links to docs/en/guide/custom-theme.md, which is not migrated |
| docs/en/guide/using-vue.md | MIGRATE_RUNTIME ×6 (L25) This Vue expression or source include needs a captured static projection. · MIGRATE_DIRECTIVE ×3 (L175) Convert the framework container to a documented Docs SDK block. |
| docs/en/guide/what-is-vitepress.md | links to docs/en/guide/getting-started.md, which is not migrated |
| docs/en/index.md | MIGRATE_ROOT_PLACEMENT ×1 (L1) Choose the Site home placement to preserve the upstream root URL. · MIGRATE_LAYOUT ×1 (L7) The source layout contributes content or behavior that needs a host projection. · MIGRATE_RUNTIME ×1 (L40) This Vue expression or source include needs a captured static projection. |
| docs/en/reference/cli.md | links to docs/en/guide/getting-started.md, which is not migrated |
| docs/en/reference/default-theme-badge.md | /reference/default-theme-badge → /reference/reference/default-theme-badge/ |
| docs/en/reference/default-theme-carbon-ads.md | /reference/default-theme-carbon-ads → /reference/reference/default-theme-carbon-ads/ |
| docs/en/reference/default-theme-config.md | links to docs/en/reference/default-theme-search.md, which is not migrated |
| docs/en/reference/default-theme-edit-link.md | links to docs/en/reference/runtime-api.md, which is not migrated |
| docs/en/reference/default-theme-footer.md | links to docs/en/guide/extending-default-theme.md, which is not migrated |
| docs/en/reference/default-theme-home-page.md | MIGRATE_LINK_UNKNOWN ×1 (L3) Link ../ matches no migrated page. |
| docs/en/reference/default-theme-last-updated.md | links to docs/en/reference/default-theme-config.md, which is not migrated |
| docs/en/reference/default-theme-layout.md | links to docs/en/guide/markdown.md, which is not migrated |
| docs/en/reference/default-theme-nav.md | links to docs/en/guide/custom-theme.md, which is not migrated |
| docs/en/reference/default-theme-prev-next-links.md | /reference/default-theme-prev-next-links → /reference/reference/default-theme-prev-next-links/ |
| docs/en/reference/default-theme-search.md | MIGRATE_ASSET ×1 (L25) Image /search.png comes from the Fumadocs app's public/ folder. Copy it to public/search.png here, or the build reports a broken image. · MIGRATE_RUNTIME ×1 (L385) This Vue expression or source include needs a captured static projection. |
| docs/en/reference/default-theme-sidebar.md | links to docs/en/reference/default-theme-config.md, which is not migrated |
| docs/en/reference/default-theme-team-page.md | MIGRATE_RUNTIME ×1 (L1) This Vue expression or source include needs a captured static projection. |
| docs/en/reference/frontmatter-config.md | links to docs/en/reference/default-theme-home-page.md, which is not migrated |
| docs/en/reference/runtime-api.md | links to docs/en/guide/routing.md, which is not migrated |
| docs/en/reference/site-config.md | links to docs/en/guide/routing.md, which is not migrated |

## nextra

Tag `nextra@4.6.1` at `9c33703b305bf9a8ed5daa40d0ad826dbb921684`, directory `docs/app`. 5/53 native pages and 5 old URLs checked. 48 pages have direct errors and 0 depend on a skipped page.

Plan `5101662f9b7083fbff6521538c2acdbd420eb1c50df5251c9d2ce5284f59ae00`. Built inventory `c0d06db711f8e0a4cc53801df5374a9443ab2b0854f174f947486d7f3d04eced`.

| Source file | Result |
| --- | --- |
| docs/app/about/page.mdx | MIGRATE_MDX ×2 (L8) Import or export "import { Image } from 'nextra/components'" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET_RELATIVE ×1 (L70) Image ../icon.svg is relative to the page. Move it into public/ and link it by its site path, such as /images/icon.svg. · MIGRATE_ASSET ×2 (L71) Image /logo.svg comes from the Fumadocs app's public/ folder. Copy it to public/logo.svg here, or the build reports a broken image. |
| docs/app/api/page.mdx | MIGRATE_MDX ×2 (L1) Import or export "import { Callout, Cards } from 'nextra/components'" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L10) Link /docs/built-ins/tsdoc matches no migrated page. |
| docs/app/blog/page.mdx | MIGRATE_MDX ×3 (L8) Import or export "import { Link } from 'nextra-theme-docs'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/advanced/customize-the-cascade-layers/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import { Steps } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/advanced/latex/page.mdx | MIGRATE_MDX ×11 (L5) Import or export "import { compileMdx } from 'nextra/compile'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/advanced/mermaid/page.mdx | MIGRATE_MDX ×3 (L5) Import or export "import { compileMdx } from 'nextra/compile'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/advanced/npm2yarn/page.mdx | MIGRATE_MDX ×3 (L5) Import or export "import { compileMdx } from 'nextra/compile'" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L14) Link /docs/built-ins/tabs matches no migrated page. |
| docs/app/docs/advanced/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import {" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/advanced/remote/page.mdx | MIGRATE_MDX ×4 (L5) Import or export "import fs from 'node:fs/promises'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/advanced/table/page.mdx | MIGRATE_LINK_UNKNOWN ×1 (L39) Link /docs/built-ins/table matches no migrated page. |
| docs/app/docs/advanced/tailwind-css/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import { Steps } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/advanced/twoslash/page.mdx | MIGRATE_MDX ×2 (L9) Expression "/* prettier-ignore */" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/advanced/typescript/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import { Steps } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/blog-theme/get-posts-and-tags/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import { ExampleCode } from 'components/example-code'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/blog-theme/page.mdx | MIGRATE_MDX ×2 (L6) Import or export "import {" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/blog-theme/posts/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import { ExampleCode } from 'components/example-code'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/blog-theme/rss/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import { ExampleCode } from 'components/example-code'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/blog-theme/start/page.mdx | MIGRATE_MDX ×7 (L5) Import or export "import InstallNextraTheme from '@components/install-nextra-theme.mdx'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/blog-theme/tags/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import { ExampleCode } from 'components/example-code'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/built-ins/page.mdx | MIGRATE_MDX ×3 (L6) Import or export "import {" cannot run in Docs SDK content. Remove it. · MIGRATE_LINK_UNKNOWN ×1 (L22) Link /docs/built-ins/tsdoc matches no migrated page. |
| docs/app/docs/custom-theme/old.mdx | /docs/custom-theme/old → /reference/docs/custom-theme/old/ |
| docs/app/docs/custom-theme/page.mdx | MIGRATE_MDX ×11 (L1) Import or export "import { ExampleCode } from 'components/example-code'" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET ×1 (L70) Image /assets/docs/custom-theme.png comes from the Fumadocs app's public/ folder. Copy it to public/assets/docs/custom-theme.png here, or the build reports a broken image. |
| docs/app/docs/docs-theme/api/page.mdx | MIGRATE_LINK_UNKNOWN ×1 (L6) Link /docs/docs-theme/theme-configuration matches no migrated page. · MIGRATE_MDX ×2 (L13) <APIDocs> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/app/docs/docs-theme/built-ins/footer/page.mdx | MIGRATE_MDX ×3 (L5) Import or export "import { ToggleVisibilitySection } from 'components/toggle-visibility-section'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/docs-theme/built-ins/layout/old.mdx | /docs/docs-theme/built-ins/layout/old → /reference/docs/docs-theme/built-ins/layout/old/ |
| docs/app/docs/docs-theme/built-ins/layout/page.mdx | MIGRATE_MDX ×25 (L5) Import or export "import { ToggleVisibilitySection } from 'components/toggle-visibility-section'" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET ×2 (L146) Image /assets/docs/navigation.png comes from the Fumadocs app's public/ folder. Copy it to public/assets/docs/navigation.png here, or the build reports a broken image. · MIGRATE_LINK_UNKNOWN ×1 (L181) Link /docs/docs-theme/page-configuration#separators matches no migrated page. |
| docs/app/docs/docs-theme/built-ins/navbar/page.mdx | MIGRATE_MDX ×7 (L5) Import or export "import { ToggleVisibilitySection } from 'components/toggle-visibility-section'" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET ×2 (L19) Image /assets/docs/logo.png comes from the Fumadocs app's public/ folder. Copy it to public/assets/docs/logo.png here, or the build reports a broken image. · MIGRATE_LINK_UNKNOWN ×1 (L87) Link /docs/docs-theme/page-configuration#navbar-items matches no migrated page. |
| docs/app/docs/docs-theme/built-ins/not-found/page.mdx | MIGRATE_MDX ×1 (L11) <APIDocs> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component. |
| docs/app/docs/docs-theme/built-ins/page.mdx | MIGRATE_MDX ×2 (L7) Import or export "import { OverviewPage } from '../../../_components/overview-page'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/docs-theme/page.mdx | MIGRATE_MDX ×2 (L8) Import or export "import { BoxIcon, ChevronRightIcon } from '@components/icons'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/docs-theme/start/page.mdx | MIGRATE_MDX ×5 (L6) Import or export "import InstallNextraTheme from '@components/install-nextra-theme.mdx'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/file-conventions/content-directory/page.mdx | MIGRATE_MDX ×13 (L10) Import or export "import fs from 'node:fs/promises'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/file-conventions/mdx-components-file/page.mdx | MIGRATE_LINK_UNKNOWN ×1 (L18) Link /api/usemdxcomponents matches no migrated page. |
| docs/app/docs/file-conventions/meta-file/page.mdx | MIGRATE_MDX ×85 (L9) Import or export "import { ContentAndAppFileTee } from 'components/content-and-app-file-tree'" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET ×2 (L30) Image /assets/routing@1x.png comes from the Fumadocs app's public/ folder. Copy it to public/assets/routing@1x.png here, or the build reports a broken image. |
| docs/app/docs/file-conventions/page.mdx | MIGRATE_MDX ×2 (L10) Import or export "import { FileIcon, FolderIcon, MdxIcon } from 'nextra/icons'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/file-conventions/page-file/page.mdx | MIGRATE_MDX ×10 (L11) Import or export "import { FileTree } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/file-conventions/src-directory/page.mdx | MIGRATE_MDX ×12 (L10) Import or export "import { FileTree } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/custom-css/page.mdx | /docs/guide/custom-css → /reference/docs/guide/custom-css/page/ |
| docs/app/docs/guide/github-alert-syntax/page.mdx | MIGRATE_MDX ×2 (L62) Import or export "import { Steps } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/i18n/page.mdx | MIGRATE_MDX ×3 (L5) Import or export "import { ExampleCode } from '@components/example-code'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/image/page.mdx | MIGRATE_ASSET ×1 (L43) Image /opengraph-image.jpeg comes from the Fumadocs app's public/ folder. Copy it to public/opengraph-image.jpeg here, or the build reports a broken image. |
| docs/app/docs/guide/link/page.mdx | /docs/guide/link → /reference/docs/guide/link/page/ |
| docs/app/docs/guide/markdown/page.mdx | MIGRATE_MDX ×4 (L5) Import or export "import { Shadow } from '@components/shadow'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/page.mdx | MIGRATE_MDX ×2 (L5) Import or export "import {" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/search/ai/page.mdx | MIGRATE_MDX ×2 (L1) Import or export "import { Steps } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/search/page.mdx | MIGRATE_MDX ×5 (L1) Import or export "import { Steps, Tabs } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/ssg/page.mdx | MIGRATE_MDX ×3 (L5) Import or export "import { compileMdx } from 'nextra/compile'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/static-exports/page.mdx | MIGRATE_MDX ×2 (L1) Import or export "import { Steps } from 'nextra/components'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/syntax-highlighting/page.mdx | MIGRATE_MDX ×8 (L5) Import or export "import { OptionTable } from 'components/_table'" cannot run in Docs SDK content. Remove it. |
| docs/app/docs/guide/turbopack/page.mdx | /docs/guide/turbopack → /reference/docs/guide/turbopack/page/ |
| docs/app/docs/page.mdx | MIGRATE_MDX ×15 (L8) Import or export "import { Cards, Image } from 'nextra/components'" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET ×2 (L31) Image /assets/docs-theme.png comes from the Fumadocs app's public/ folder. Copy it to public/assets/docs-theme.png here, or the build reports a broken image. · MIGRATE_LINK_UNKNOWN ×1 (L60) Link /docs/guide/tailwind-css matches no migrated page. |
| docs/app/showcase/page.mdx | MIGRATE_MDX ×50 (L8) Import or export "import { Cards, Image } from 'nextra/components'" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET_RELATIVE ×46 (L17) Image ./_logos/react-flow.jpg is relative to the page. Move it into public/ and link it by its site path, such as /images/react-flow.jpg. |
| docs/app/sponsors/page.mdx | MIGRATE_MDX ×9 (L7) Import or export "import { Button, Cards, Image } from 'nextra/components'" cannot run in Docs SDK content. Remove it. · MIGRATE_ASSET_RELATIVE ×2 (L27) Image ../showcase/_logos/inkeep.png is relative to the page. Move it into public/ and link it by its site path, such as /images/inkeep.png. |

