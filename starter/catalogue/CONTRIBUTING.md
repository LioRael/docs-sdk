# Add a resource

Add **one** file: `content/pages/resources/<id>.md`. Copy this example:

```markdown
---
id: your-project
title: Your Project
description: One sentence describing what people can do with it.
website: https://example.com/
category: libraries
frameworks: [react]
---

Optional: explain when to use the project, or link to a useful example.
```

- Always required: `id`, `title`, `description`, `website`. Match the
  filename to the ID (lowercase kebab-case; `index` is reserved) and use the
  project's public HTTPS link.
- Check `catalogue.config.mjs` for this directory's dimensions. This starter
  requires `category` and allows `frameworks`; a directory with neither
  dimension needs neither field. Only use values listed in that configuration.
- The Markdown body is optional. Omit optional metadata you cannot verify.
- Submit the one file. Do not edit the README, assign an order, or add a route.
  For a local check, run `npm test && npm run build`.
