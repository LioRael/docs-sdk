---
dimensions: { locale: en }
description: "Choose how to publish an open-source manual, API documentation, translations or a protected handbook."
---

# Choose a publishing workflow

## Open-source manual

Start with a static [Site build](/site/deploy/#publish-static-files). Give public guides stable identities and descriptive titles. Publish Markdown and a sitemap with the HTML. For a major version with different instructions, add a [version dimension](/site/editions/) and retain the original public URLs or redirect them. Check the upgrade guide and at least one deeply linked command before deployment.

## API manual

Keep an OpenAPI document in project inputs and generate the surface reference from its operations. Write the authentication and first request guides separately. Reference stable operation IDs from those guides. For an API request example, configure the [interactive API reference example](https://github.com/LioRael/docs-sdk/tree/main/examples/api-client) against a controlled endpoint. Give examples disposable data and server-verified credentials. See [Generate reference documentation](/framework/generation/) for the producer setup.

## Translated manuals

Start with two editions of the same guide under `@locale=…` folders. Give them the same document identity and link to their actual editions. Add translation checks so a source edit becomes a review item. Verify that navigation and search lead to the requested locale and that canonical metadata describes the route visitors see.

## Private knowledge

Use a [request-time server](/site/deploy/#serve-the-site-at-request-time) and connect the application's session resolver to [document access](/site/access/). Keep server publication bytes in protected deployment storage. Exercise the same identity through HTML, Markdown, search and agent queries using both privileged and anonymous sessions. A sitemap and public index should expose only public routes.
