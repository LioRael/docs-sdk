---
dimensions: { locale: en }
description: "Edit source files, preview the site at different widths and review proposed changes in one local workspace."
---

# Edit with Docs Studio

Use Studio in a trusted Docs SDK project with Site installed. Check that `docs --help` lists `studio`, then run the project's CLI.

```sh
docs studio --port 4173
```

Open the Studio URL printed in the terminal, normally `http://localhost:4173/__docs/studio`. Studio runs project code on your machine and accepts edits on loopback. Keep it local. No account or model is required.

## Edit a page [#pages]

1. In **Pages**, choose an authored page and edit the source. **Download source** saves a copy of the draft.
2. Select **Preview changes**. Check the original, the proposed text and the rendered result. If a check fails, correct the source and preview again.
3. Select **Save reviewed changes**. Inspect the file in your editor or use `git diff`. If someone edited the same file in the meantime, keep your draft, reopen the page and review the combined changes.

For a new guide, select **New page**, enter `guide/next` and a title, then choose **Review files** and **Create page**. In the default project, look for `content/pages/guide/next.md`. A generated page can have a separate source. Follow it back to the template or data file.

Use **Move page** to update references. Keep **Redirect the old URL** selected when readers still need an existing public link. **Archive page** lists the routes that would disappear and checks for broken links. Confirming removal deletes the source file and leaves a recovery copy in `.docs-sdk/`. **Archived pages** can restore the file if the path is still free. Use version control for long-term recovery.

## Check the layout [#design]

Choose **Visual editor** or open **Design**. Change the preview between **Fit**, **Desktop**, **Tablet** and **Phone**. The preview scales to fit the workspace while the site lays out at the selected CSS width. Use **Full size** for an unscaled view.

Open **Theme** to try a font, color or corner radius. **Layout** opens the site's configuration editor. Use **Config source** to inspect the file. Save or discard the changes before leaving. **Edit page** is available when the project enables inline editing.

## Review a run [#review]

From **Overview**, choose **New run**. Enter a Git baseline such as `HEAD^` to compare tracked code, or leave it empty to check the current documentation. Choose **Start review**.

- **Inbox** counts errors and warnings. Open it to see all findings, including informational notes. Filter by severity or search for a file or symbol. **Open page** selects the reported line when a local source and line number are available. Check the text before editing if the file has changed since the run.
- **Coverage**, **Examples** and **Translations** group related findings. **Knowledge** links back to the project's pages and inspection tools.
- **Changes** shows checks and file diffs. For a ready review, choose **Apply changes**, then **Write files**. **Runs** reopens an earlier review. Use **Revert changes** while its inputs still match.
- **Insights** shows reviewed feedback when you supplied a [batch](/agent/insights/). Download the proposed regression questions and review them before adding them to your evaluation.

Check **Settings** before enabling [Autopilot](/agent/autopilot/#proposal). Start Studio with `--agent` to offer the configured provider, or `--allow-execute` to offer example verification and project checks. Select the option again for each run. If the configuration changes, review it and restart the server to renew those permissions.

## Build locally [#build]

Choose **Build site** and confirm **Build locally**. This rebuilds `dist/site` from saved files. The published site omits Studio and its write endpoints. Follow the [deployment guide](/site/deploy/) to serve the build.
