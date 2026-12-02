---
description: "Site search and agent search rank sections; a retrieval evaluation checks them on every build."
tags: [search]
---

# Search

Readers and agents search the same sections, through two indexes built from the same text. A retrieval evaluation checks, on every build, that known questions still reach the sections that answer them.

## The search box

Every page has a search box in the header. It opens with a click or Cmd/Ctrl+K, moves to the chosen section, and closes with Escape, returning focus to where it was. Search starts in the page’s language and edition. On a multilingual site, use **Search language** to query another language without losing your text. The filter keeps the other edition dimensions, such as the version. Pages without a language match any language. Without JavaScript the box is hidden rather than dead.

Results mark the words that matched, by the same rules as ranking: function words are not marked, camelCase parts match on their own, and a word of four or more letters marks the start of longer words, so "valid" marks "Valid" in "Validation". The marks are `<mark>` elements around plain text.

After the first query, the box can narrow results:

- **Section** keeps results from one top-level section of the navigation, under the navigation's label for it. It appears when the site has two or more sections.
- Tag buttons keep results from pages that declare any of the pressed tags. They appear when pages declare `tags` in their frontmatter:

  ```md
  ---
  tags: [agents, search]
  ---
  ```

Both work with the keyboard: Tab reaches them, arrow keys move between tag buttons, and Space or Enter presses one. Screen readers announce each tag's pressed state. The filters stay set while the box is open and reset when you move to another page. They apply only to the site's search box: `search.json`, `docs search` and `docs eval` ignore tags.

The box reads a static index that is split into shards, under `search/<locale>/`, or `search/all/` for a site in one language. A query fetches the chosen language’s dictionary and only the shards it needs. Opening the search box alone does not load a dictionary. The sections and tags the filters offer are stored in the index's manifest, which the first query reads anyway, so filters add no request, and a site without tags stores none. Titles count most, then headings, then descriptions and body text.

## Search for agents

Each build also writes `search.json`, a BM25 index over every section edition, which `docs search`, the `docs_search` MCP tool and the evaluation rank with. It stays whole, so agent results and the evaluation baseline do not depend on how the site's index is split.

Use `docs search "install" --limit 10` to request ten results. Page size defaults to five and accepts up to 20. When the response includes `nextCursor`, pass it as `--cursor <cursor>` with the same query and edition context. The MCP tool accepts `limit` and `cursor` directly. A different query, context, search index or published build invalidates the cursor with `DOCS_SEARCH_CURSOR`. To require a known build on the first page, pass `expectedBuildRevision` through `docs op docs.search` or MCP.

Both indexes rank whole sections. When a heading inside a section shares the most words with the query, the result links to that heading's anchor and names it, so a reader lands on the part that answers rather than the top of a long section. Some rules to write for:

- Question words do not count: a query leaves out the function words of its language, such as "how", "do" and "the" in English or "comment" and "la" in French. Negations and "have" stay, since they change the meaning.
- Words of four or more letters also match longer words at half weight, so "valid" finds "validation". Each query word counts once, at its best match in the section. There is no stemming beyond that, so a question is asked in its edition's language.
- Words split at camelCase, so "defaultOpen" also matches "default" and "open".
- A page's description counts toward its first section at twice the weight of body text. A description that says what the page answers helps page-level questions find it.

## Evaluate retrieval

`content/evals/retrieval.json` lists questions, each with the section that should answer it and, optionally, the source file that section must cite:

```json title="content/evals/retrieval.json"
{
  "schemaVersion": 1,
  "k": 3,
  "minimumRecall": 1,
  "questions": [
    {
      "id": "title-type",
      "question": "What type is the disclosure title?",
      "context": { "version": "v1", "locale": "en" },
      "expect": { "section": "section:components/disclosure#props", "source": "site/disclosure.tsx" }
    }
  ]
}
```

`docs eval` runs every question through the agent search and reports recall within the top `k`, mean reciprocal rank, and citation correctness, with each question's rank. It fails when recall drops below `minimumRecall` or a citation is wrong. The checks are deterministic: no model grades the answers, so the same content always scores the same. Run it after a build, as CI does:

```sh
bun run build
bun run docs eval
```

The report includes the SHA-256 of the exact dataset file (`datasetRevision`), the verified search index revision (`indexRevision`), and the publication that supplied it (`buildRevision`). To repeat a comparison with fixed inputs, pass the first two revisions to `docs op docs.eval` or the MCP tool `docs_eval`. Either pin can be used on its own. For example, pin just the dataset when comparing two indexes. A mismatch returns `DOCS_EVAL_REVISION` with the affected path.

## Reading a failure

A question that misses usually means the answer is there but uses different words from the question. The sample set's first run missed a question about keyboard use because the component's accessibility notes never said "keyboard"; the fix was in the content, not the search.

A question that slips from first to second place is worth reading too: a new page may quote the question's wording without answering it. Keep each question's wording out of pages other than the one that answers it, and add a question for each new page that only that page answers.

Chinese, Japanese and Korean content uses the platform's word segmenter when indexing and querying. The search language selects the dictionary. For example, searching for `權限` can reach the heading `管理用戶權限` in both the site search box and the Agent reader. Displayed titles and snippets retain the original text.

## Evaluate task answers

`docs eval --threshold 0.8 --fix` runs the project's retrieval dataset with a recall threshold and reports questions whose expected section or source was missing. The suggestions identify the question, expected evidence and actual matches. Edit the authoritative page and rerun the same dataset.

To test an answer separately from retrieval, add an `answer` assertion to a question's `expect` object. For example, `{"contains":["docs build"],"citations":["guide/installation#commands"]}` requires both the command text and that citation identifier. Supply answers with `docs eval --answers eval-answers.json`. The file contains `producer`, `version` and an `answers` object keyed by question ID. Each submitted answer has `text` and a `citations` array. The report pins the submitted bytes, identifies each missing literal or citation and reports answer checks separately from retrieval recall. These checks run offline and measure the declared assertions.
