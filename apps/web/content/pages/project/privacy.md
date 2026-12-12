---
route: "/privacy/"
dimensions: { locale: en }
description: "How reading preferences and requests work on the official Docs SDK documentation site."
---

# Privacy on docs-sdk.dev

You can read the public manual and call its read-only Documentation API without creating an account or sending an API key. The site uses browser storage to remember choices such as language, framework and package manager. Clear this site's data in your browser if you want to remove its saved preferences.

The site is hosted by Vercel, which processes requests to deliver the site. See [Vercel's privacy notice](https://vercel.com/legal/privacy-notice) for information about its handling of request and usage data. The public issue tracker is hosted by GitHub. Before submitting a report, review the guidance on the [contact page](/contact/) and remove any information you do not want to make public.

The Documentation API keeps a temporary per-IP request counter in the serving instance’s memory to enforce its quota. The application does not write this counter to persistent storage.
