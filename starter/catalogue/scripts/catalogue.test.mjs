import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  parseEntry,
  readCatalogue,
  renderEntries,
  updateReadme,
} from "./catalogue.mjs";

const template = await readFile(
  new URL("../CONTRIBUTING.md", import.meta.url),
  "utf8",
);
const example = template.match(/```markdown\n([\s\S]+?)```/)[1];

test("the exact contribution example passes validation", () => {
  const entry = parseEntry("your-project.md", example);
  assert.equal(entry.category, "libraries");
  assert.deepEqual(entry.frameworks, ["react"]);
  assert.deepEqual(
    parseEntry("your-project.md", example.replace("frameworks: [react]\n", ""))
      .frameworks,
    [],
  );
});

test("bad filenames, categories, frameworks and URLs report the field", () => {
  for (const [file, body, pattern] of [
    ["different.md", example, /invalid or missing id/],
    [
      "your-project.md",
      example.replace("libraries", "constructor"),
      /invalid or missing category/,
    ],
    [
      "your-project.md",
      example.replace("[react]", "[react, react]"),
      /invalid or missing frameworks/,
    ],
    [
      "your-project.md",
      example.replace(
        "https://example.com/",
        "https://user:password@example.com/",
      ),
      /without credentials/,
    ],
  ])
    assert.throws(() => parseEntry(file, body), pattern);
});

test("one Markdown entry updates both listings, and only the marked README block", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "catalogue-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, "your-project.md"), example);
  await writeFile(join(directory, "index.md"), "# Generated index");
  const entries = await readCatalogue(directory);
  assert.equal(entries.length, 1);
  assert.match(
    renderEntries(entries, (e) => `/resources/${e.id}`),
    /\(\/resources\/your-project\)/,
  );
  const start =
    "intro\n<!-- catalogue:start -->\nold\n<!-- catalogue:end -->\nfooter";
  const list = renderEntries(entries, (e) => e.website);
  const output = updateReadme(start, list);
  assert.match(output, /\[Your Project\]\(https:\/\/example\.com\/\)/);
  assert.ok(output.startsWith("intro\n"));
  assert.ok(output.endsWith("\nfooter"));
  assert.equal(updateReadme(output, list), output);
  assert.throws(() => updateReadme("no markers", list), /exactly one/);
  await writeFile(
    join(directory, "duplicate.md"),
    example.replace("id: your-project", "id: duplicate"),
  );
  await assert.rejects(readCatalogue(directory), /duplicate website/);
});
