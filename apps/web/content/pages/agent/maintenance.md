---
dimensions: { locale: en }
description: "Review changed software facts, assign evidence-based documentation repairs and verify the next published revision."
---

# Review documentation changes

Keep the baseline revision's publication directory and its trusted artifact inventory digest. From the current project, run a review using both.

```sh
docs review --against /path/to/base/site --baseline-pin "$inventory_digest" --json
docs review --against /path/to/base/site --baseline-pin "$inventory_digest" --format markdown
```

The JSON report includes the current source snapshot, semantic impact, contract findings, and maintenance tasks. A task names a document variant plus affected sections or dependency causes, a route that needs to remain available, or a contract finding with source evidence. Follow generated reference sections back to their owning source. Review independently authored prose, examples, translations, and citations where the impact or contract report identifies a change.

Use the report's snapshot revision as a precondition for later checks. When an edit is supported as a structured operation, use that operation's preview and review before applying. For an authored repair, show the diff to the maintainer. Run the example checks where applicable, then rerun the review against the same baseline. An approved build publishes the next revision. Verify it in its delivery host and retain the inventory digest for the next change. Reproduce reader feedback against the reported revision and include the resulting evidence in the next review.

## Review editions that follow a source

Query `docs derivations --source <document> --status stale --json` when a source guide or Extension fact changes. Compare the affected edition with the published baseline and review any other sources it follows. Edit the owning content, validate, and [confirm the reviewed plan](/site/editions/). Commit the updated acknowledgement along with the changed editions.

## Configure a CI quality gate

Use `--gate report` for an advisory report and `--gate errors` for a check that fails on contract errors. `--gate strict` also fails on contract warnings, removed public routes and conservative impact coverage. Failing policy checks still produce the report and exit unsuccessfully. Invalid or mismatched baselines fail before review.

In GitHub Actions, the repository's `.github/actions/docs-impact` composite action can build the PR's base commit and invoke `docs review`. Set its `review` input to the project command and its `gate` input to the desired policy. Enable `upload-review` only if artifact readers may read the entire report and its source evidence.
