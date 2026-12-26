---
dimensions: { locale: en }
description: "Compare code with your guides, review a checked patch and apply or undo the exact files you inspected."
---

# Review changes with Docs Autopilot

Use Autopilot when an API, install command or public route changes. A run saves a local review. You decide which review to apply, then build or open a pull request. You can also use [Docs Studio](/site/studio/#review) for a visual diff.

## Review a release [#review]

In a trusted project, check that `docs --help` lists `autopilot`. Run the installed CLI from the documentation root. Use a tag or commit that exists in your checkout.

```sh
docs autopilot init
docs autopilot run --since HEAD^
docs autopilot history --limit 5
```

`init` creates `docs.autopilot.json` once. Check its mode and paths. Without `--since` or `--code`, a run checks the current documentation alone. With `--since`, it compares tracked files in the project to the Git revision, including uncommitted edits to tracked files. It skips new untracked code.

For example, if a public package moves from `1.0.0` to `1.1.0`, inspect the proposed update to `npm install my-kit@1.0.0`. Verify that the release is available in your registry. A removed TypeScript prop calls for a review of its mentions. Check the package exports before documenting a new file-level declaration. For OpenAPI or Swagger JSON, review the changed methods and paths.

Use the full review ID printed by the command. Read the diff and the checks before writing.

```sh
docs autopilot show "$review"
docs autopilot apply "$review"
git diff
```

Only `ready` can be applied. `review` has findings without a patch, `clear` has no findings, and `fail` means a required check did not pass. Fix the reported issue and run again. If the source, configuration or tracked code changed after review, inspect the current files and make a new review.

To undo the write while the files still match, run `docs autopilot revert "$review"`. Repeating a completed write reports `already_current`. Run `docs build` to publish the result locally in a Docs SDK project. Keep `.docs-sdk/` private and out of version control. Reviews and recovery journals can contain full source text.

## Confirm a reference is still correct [#references]

After comparing tracked code, open [Review in page](/site/studio/#in-page) or run `docs autopilot references "$review" --json`. Check each entry’s `locations` against the declaration. A call can still be correct when it omits a new optional argument.

If the page needs no change, set `finding` and `fingerprint` to the values from that same entry. The finding is a zero-based index in the saved report. Source lines and columns start at one.

```sh
docs autopilot acknowledge "$review" "$finding" "$fingerprint"
```

Add `--undo` to withdraw the decision. The command updates only `.docs-sdk/autopilot/decisions.json`. A later review can reuse a confirmation for the same file, code change and passages even if line numbers move. Each translation has its own decision. If a finding appears in `outdated`, check the current files and run the comparison again.

## Choose the inputs [#inputs]

Use `sdk` for a Docs SDK project. It checks the compiled pages, contracts and [derived editions](/site/editions/) and can repair links with verified redirects. A project with access rules disables automatic edits and agent requests. For a [semantic comparison](/agent/maintenance/), pass `--against <publication> --baseline-pin <inventory-digest>`. A Git comparison alone can skip this check if no unique publication is available.

Use `markdown` for an existing Markdown or MDX tree, including Fumadocs, Docusaurus or VitePress. The following example limits edits to files in `docs/` and registers a sibling checkout.

```json title="docs.autopilot.json"
{
  "schemaVersion": 1,
  "mode": "markdown",
  "include": ["docs"],
  "ignore": ["docs/history"],
  "repositories": ["../app"]
}
```

Run `docs autopilot run --code ../app --since HEAD^`. Repeat `--code` for more repositories with the same baseline name. Omit `--since` to inventory the selected code. A run accepts up to 500 supported files per code source. Use smaller directories or a newer baseline for larger projects.

Paths under `include` and `ignore` are files or directory prefixes. Markdown mode checks relative links ending in `.md` or `.mdx`. Use the host's own build for generated routes, component imports and rendering. To run a trusted check in a temporary copy of the candidate, add `"checks": [["npm", "run", "build"]]` and pass `--allow-execute`. The check needs its dependencies available. Skipping a configured check blocks application.

## Supply a proposal [#proposal]

You can use a coding agent outside the CLI and pass its proposed changes without configuring a service. In this example, the original sentence must occur exactly once.

```sh
docs autopilot run --proposal '{"summary":"Update the preview command","edits":[{"file":"docs/start.md","find":"Run npm start.","replace":"Run npm run dev.","reason":"The project now declares the dev script."}]}'
```

Edits use unique, non-overlapping text matches after automatic repairs. An empty `find` is valid only for a new `.md` file. Supply one edit with the full contents. Review new paths in `git status` as well as the file diff.

To ask Autopilot for a proposal, configure exactly one provider and pass `--agent`. Use `--request` to describe what changed for readers. Without `--agent`, the request is a note in the review.

- Set `agent.command` to an argument array such as `["my-docs-adapter", "suggest"]`. A trusted local program reads one JSON object with `system` and `evidence` on stdin and writes only the proposal JSON on stdout. It runs in a temporary directory with your process permissions.
- Or set `agent.model` to your model name and `DOCS_AUTOPILOT_ENDPOINT` to a trusted chat completions URL. Use HTTPS or loopback HTTP. Supply `DOCS_AUTOPILOT_API_KEY` through the environment if required.

Review the selected paths and code sources first. The provider receives complete selected pages, the request and supporting evidence. Narrow the scope to exclude private material. The default input limit is 256 KiB per attempt. The review lists the pages sent, omitted count, attempts and input bytes. A failed candidate check can trigger one more attempt.

## Check examples and feedback [#checks]

For a Docs SDK site, `--examples --allow-execute` runs trusted [example checks](/agent/validation/) on the current project. To turn reviewed feedback into regression questions, pass `--insights feedback.json` with an [Insights batch](/agent/insights/) for the active build. Read the dataset in `feedback.dataset` with `--json`.

Run `docs guide --topic autopilot` for the operation names. A local MCP client using `docs mcp --topic autopilot --no-project-code` can list and inspect existing reviews, including full file contents. Grant write access only to a trusted client when you need it to plan or apply changes.

The [GitHub Actions example](https://github.com/LioRael/docs-sdk/blob/main/examples/autopilot/github-actions.yml) runs a read-only checkout of a trusted npm project, verifies the proposed patch in a separate job and opens a draft pull request. Review the allowed paths and permissions before enabling it. Restrict access to workflow summaries and artifacts. The workflow never merges a pull request.
