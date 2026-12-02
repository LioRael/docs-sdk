---
description: "Checkable promises about the documentation: complete reference pages, written descriptions and current translations."
---

# Contracts

Contracts are promises about the documentation that every build checks against the semantic model, such as complete reference pages and current translations. Each finding names the rule, the entity and the file, revision and line it comes from.

| Contract | Requires | Default |
| --- | --- | --- |
| `component-documented` | A generated section per extracted UI element | error |
| `component-has-example` | A demo for each of them | warning |
| `prop-has-description` | JSDoc text on every input | warning |
| `api-documented` | A generated section per OpenAPI operation | error |
| `field-has-description` | Text on every schema field | warning |
| `projection-complete` | Every output can express the section's content | warning |
| `translation-current` | Translations made from the source's current text | warning |
| `reference-current` | Pinned references at the entity's current revision | warning |
| `page-fields-known` | No misspelled frontmatter fields | warning |

## Severity and exceptions

The `contracts` setting changes a contract's severity to `error`, `warning` or `off`, or waives it for an entity. Every exception needs a reason, and one that no longer waives anything is reported so it can be removed:

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ contracts: {
  "prop-has-description": { severity: "error" },
  "component-has-example": { exceptions: [{ entity: "component:ui/internal", reason: "Not public." }] },
} })
```

An unwaived error fails the build with `DOCS_CONTRACT_FAILED` and the source line. Every build publishes the findings as `contracts.json` for agents.

## Check without building

```sh
bun run docs check
```

`check` runs every contract on the current project without building the site. `--changed` checks facts edited since the last build and the affected pages and translations. It checks a page's pinned references again when the target's facts or source evidence change. The command checks the full graph before the first build, with an older baseline that lacks comparison metadata, or after a policy change such as removing an exception. The report gives the scope and the reason for a full check. When a changed edition shares an exception with other editions, the check considers all covered editions before marking the exception stale. Both exit with status 1 on a failure. In code, `checkContracts(index, reader, { contracts, config, only })` runs the same checks, and custom ones.

To check a reviewed source snapshot, pass `--expected-snapshot <sha256>` from `docs validate`. To compare with a particular release, use `--against <dist-dir> --baseline-pin <sha256>` with the inventory revision from `docs verify` for that release. In MCP, `contracts_check` accepts `expectedSnapshot`, `against` and `baselinePin`. The report records the source snapshot and the baseline it compared. Project-defined rules still check the full graph.

## Read a large findings report

Run `docs check-page '{"limit":25}'` or call `contracts_check_page` in MCP. The findings, summary and exit status follow the regular check. The summary and total cover the whole report on every page. Continue with the same check options, the returned `snapshotRevision` as `expectedSnapshot`, and `nextCursor` as `cursor`. Stop when there is no next cursor. The `reportRevision` stays the same across pages. If the source snapshot or findings change, start a new check.

## Keep translations current

A translated edition names the edition it translates and the revision it was made from:

```ts
{ id: "disclosure", title: "Disclosure (français)", dimensions: { version: "v1", locale: "fr" },
  translation: { from: { locale: "en" }, revision: "71b13f94…" }, data: { … } }
```

`from` lists only the dimensions that differ. The revision is the source page's `authored` value, which `docs entity` shows. It covers the text people wrote and leaves out what is generated from code, so regenerated reference tables do not mark translations stale. When someone edits the English prose, `translation-current` warns on the French edition and gives the revision to set once the translation is reviewed.

## Check a documented value

Use a claim when readers rely on a particular value supplied by a provider. For example, if a provider exports the `setting:server` entity with a nested default port, declare the expected value in `docs.config.ts`.

```ts
import { defineClaim } from "@docs-sdk-dev/core/authoring"

export default {
  contractRules: [
    defineClaim({
      id: "server-port",
      ref: "setting:server",
      assert: { "defaults.port": 8080 },
    }),
  ],
}
```

Each edition of the subject must satisfy every field in the assertion. The number `8080` and the string `"8080"` are distinct. A missing subject, an absent field, a non-scalar field or a different value produces a finding. Run `docs check` to see the edition and its source evidence. This check reads semantic data. To verify that a service actually listens on that port, supply a separate runtime test.
