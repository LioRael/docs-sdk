---
dimensions: { locale: en }
description: "Compare installed documentation exports and locate new TypeScript diagnostics before upgrading."
---

# Review an upgrade in your application

Keep two installations in separate directories under one workspace. Install the old and new versions of the same package, each with a published [documentation module](/sdk/package-guides/). Keep the same consumer files in both directories so unrelated edits do not change the comparison.

```sh
docs upgrade-guide widgets --before baseline --after candidate --format markdown
docs upgrade-guide widgets --before baseline --after candidate --file src/app.ts --migration migration --example setup --json
```

Install `@docs-sdk-dev/linker` alongside the CLI. For `--file`, also install `@docs-sdk-dev/typescript` and use a trusted workspace. Give each path relative to both installations. Repeat the option for additional files. The check uses strict NodeNext compilation with React JSX and skips library checks. Run the application's own type check too, especially if it configures aliases or another JSX runtime.

## Read the evidence

Start with new diagnostics and uses that the checker can tie to an exported declaration. Review stale references and removed editions. An unchecked change needs a manual review. A change with no matching use is scoped to the supplied files. Dynamic access and unmatched declarations limit that conclusion.

Use `--context '{"locale":"en"}'` to request a specific edition. Choose migration and example names from the package's public exports. JSON includes both inventory digests. To repeat a review with independently retained pins, pass `--before-pin` and `--after-pin`. A mismatch stops the comparison. The command reads local installations and leaves both trees untouched.
