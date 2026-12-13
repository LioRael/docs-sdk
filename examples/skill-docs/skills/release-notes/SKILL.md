---
name: release-notes
description: Draft release notes from merged pull requests. Use when preparing a changelog entry or a release announcement.
license: MIT
metadata:
  owner: docs-team
---

# Release Notes

Collect the merged pull requests since the previous tag, then group them by reader impact.

1. Read the [writing guide](references/style.md) before drafting.
2. Check [breaking changes](references/style.md#breaking-changes) first.
3. Run `scripts/collect.sh` to list merged pull requests. The script is shown, never run, by the documentation site.

Values such as {{context.version}} and directives such as `:::example` stay literal text.
