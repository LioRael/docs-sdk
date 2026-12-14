---
dimensions: { locale: en }
description: "Store a shared release version in a JSON file and insert it in multiple Markdown pages. Keep one editable version number instead of copying it across guides."
---

# Use value.json to share values in Markdown prose

Share a release version across Markdown pages without copying it. Put the version in `content/value.json` and write `{{version}}` in the authored prose wherever a guide should display it. Use Value when one JSON field should populate text in several guides.

```json title="content/value.json"
{
  "version": "1.2.3",
  "registry": { "name": "npm" }
}
```

```markdown
Install version {{version}} from {{registry#name}}.
```

Rebuild after changing `version` and confirm both pages show the new version. Keep credentials out of Value files if you might render them in public output.

Use [the authoring guide](/site/authoring/#share-build-time-values) for folder and page-specific overrides, or [Include](/site/composition/#include-a-reusable-document) to reuse a whole passage instead of a single value.
