---
dimensions: { locale: en }
description: "Tune headings and descriptions against real reader questions and measure retrieval."
---

# Help readers find an answer

Search indexes published sections. Readers can open the site's search control, type the words they know, and follow a result to its heading. The CLI searches the publication without opening a browser.

```sh
docs build
docs search "restore a backup" --limit 5
docs context "Which checksum should I verify?"
```

Use the second command to inspect ranking. The third returns context suitable for answering a question, including where the answer came from. When a relevant result is missing, read its heading, description and first paragraph. An article called “Operations” that never mentions restoring a backup gives search little evidence.

## Keep a regression question

Put questions and expected section IDs in `content/evals/retrieval.json`. Choose the section that actually answers each question in the built publication. Run `docs eval` after a build and inspect recall, ranks and citations. Use a locale or version context for questions whose answer varies by edition.

This evaluates retrieval over the publication. To verify that an agent can install the SDK and change a real project, the task needs a separate execution and build.

## Configure the publication

In Site configuration, use `site.searchCode: "exclude"` when source words from long code snippets consistently hide more relevant headings. Rebuild and evaluate questions that depend on a literal error, flag or symbol before publishing the change. Add that phrase to the explanatory prose when readers need it to find the page.

Search results carry their document identities and anchors. The Site resolves published editions and can filter by its navigation placement. A placement changes where a result is found, while its link still addresses the published edition. Use a custom [Framework search interface](/framework/hosts/#share-a-theme-across-hosts) when an application supplies its own route mapping or backend. Return only results from the request's authorized view in private applications.
