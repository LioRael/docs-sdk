---
dimensions: { locale: en }
description: "Test a tutorial’s actual code blocks and replay one interaction across Solid and React examples."
---

# Verify a tutorial

Mark the code blocks readers follow. Run the Markdown file with the project’s installed CLI and Site. A normal build only publishes the instructions. Only run this check in a trusted project.

## Test the published result [#tutorial]

Save the following blocks in `publish.md` at the project root. Include the markers on the opening fences.

````md
Create a guide for restoring a backup.

```md title="content/pages/guide/restore.md" docs-write
# Restore a backup

Verify the checksum before restoring the archive.
```

Check links, then build the site.

```sh docs-run
docs validate
```

```sh docs-run
docs build
```

Check the same instruction in both formats.

```json docs-expect
{ "file": "guide/restore/index.html", "contains": "Verify the checksum" }
```

```json docs-expect
{ "file": "content/guide/restore/index.md", "contains": "Verify the checksum" }
```
````

Run the guide and check for `status: "pass"`.

```sh
docs verify-guide publish.md --allow-execute --json
```

The CLI creates a fresh project under `.docs-sdk/` and removes it after the run. It accepts top-level Markdown fences in source order. A write replaces one Markdown page under `content/` in that project. Each run fence accepts exactly one of the two commands above. No shell runs and no dependencies are installed. Each expectation checks a literal substring in a verified HTML, Markdown or JSON artifact relative to the temporary publication. Rebuild after changing a page.

A failure returns a nonzero exit code. Find the first failed step by its source line. Later steps are marked skipped. The report includes the guide digest, Node and CLI versions and build revisions. To require the same guide on a later run, pass its SHA-256 as `--expected-digest`. Review the project and its dependencies separately.

## Offer the exercise in a browser [#browser]

Try [the three-page handbook](/site/tutorial/). To author a similar exercise, define the starter files, instructions and checks once. Test the reference solution before publishing.

```ts
import {
  checkTutorial,
  defineTutorial,
  tutorialGuide,
  tutorialSolution,
} from "@docs-sdk-dev/core/tutorial"

const file = "content/pages/index.md"
export const exercise = defineTutorial({
  id: "backup",
  revision: "1",
  title: "Write a recovery guide",
  files: { [file]: "# Restore a backup\n" },
  steps: [
    {
      id: "checksum",
      title: "Check the archive",
      instruction: "Ask the reader to verify the checksum before restoring.",
      file,
      solution: "# Restore a backup\n\nVerify the checksum before restoring.\n",
      checks: [{ contains: "Verify the checksum" }],
    },
  ],
})

const report = await checkTutorial(exercise, tutorialSolution(exercise))
if (!report.passed) throw new Error("Check the reference solution")
export const markdown = tutorialGuide(exercise)
```

Use `content/pages/index.md` or a page in a subfolder. Start with a title and omit frontmatter. Each check matches literal text in the published Markdown by default. Set `output: "html"` to check an anchor or link in the rendered article. A missing local target or duplicate heading ID fails the owning page. Run `docs verify-guide` on the exported Markdown to test the full Site build.

In a Solid island, import `TutorialWorkspace` from `@docs-sdk-dev/solid/tutorial` and `@docs-sdk-dev/web/tutorial.css`. Pass `tutorial={exercise}`. Offer opt-in saving with a project-specific `storageKey` and bump `revision` when you replace the exercise. The default download is the current guide. Supply `archive(files, guide)` to return a ZIP as a Blob. For a custom host, use `createTutorialSession` from `@docs-sdk-dev/web/tutorial` and dispose it on unmount. Keep the step instructions available in the [Markdown projection](/site/content-components/).

## Replay one scenario across frameworks [#interactions]

Use the [executable guides example](https://github.com/LioRael/docs-sdk/tree/main/examples/executable-guides) for a runnable pair of Solid and React tabs. Install Playwright and Chromium in the workspace. From the example directory, build the current site and run its behavior guide.

```sh
docs build
docs verify-guide behavior.md --allow-execute --json
```

A `json docs-interact` fence names a registered example and checks every variant on the project's published routes. A minimal scenario looks like this.

```json
{
  "example": "audience-tabs",
  "actions": [
    { "action": "click", "role": "tab", "name": "Author" },
    { "action": "text", "role": "tabpanel", "value": "Edit a source page" }
  ]
}
```

Actions target an accessible role inside the mounted example. Supply an exact accessible name to disambiguate. Use `click`, `press` with a keyboard key or `fill` with a string. Assert `visible`, `hidden`, `focused` or `text` with a substring. Include at least one visible, focused or text assertion. Rebuild if the project changed. Inspect `steps[].variants` for each framework's source, context, browser version and outcome. A missing mount or skipped browser check fails the scenario.
