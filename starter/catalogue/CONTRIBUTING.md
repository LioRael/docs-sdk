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

- Required: `id`, `title`, `description`, `website`, `category`. Match
  the filename to the ID (lowercase kebab-case; `index` is reserved) and use
  the project's public HTTPS link.
- Optional: `frameworks` and the Markdown body. Omit frameworks you cannot
  verify; the entry still appears in the unfiltered catalogue.
- Pick existing category and framework IDs from `catalogue.config.mjs`.
- Submit the one file. Do not edit the README, assign an order, or add a route.
  For a local check, run `npm test && npm run build`.
