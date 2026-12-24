---
dimensions: { locale: en }
description: "Edit a page on your local site with DevTools, check the layout and review Autopilot changes."
---

# Edit with Docs Studio

Run Studio in a trusted project with Site installed. Studio runs project code on your machine. Keep the server local. Check that the project's `docs --help` lists `studio`, then run the following command.

```sh
docs studio --port 4173
```

Open the address in the terminal, usually `http://localhost:4173/__docs/studio`. It takes you to a page of your site. Look for **Studio** in the DevTools toolbar at the bottom of the page.

## Edit a page [#pages]

If the project includes the private `@docs-sdk-dev/editor` package, Studio opens an authored Markdown page in **Edit** mode. Click a paragraph, type a change and choose **Save** or press ⌘S on macOS or Ctrl+S on Windows or Linux. Check the updated page and the file in `git diff`. Edit mode stays on when you save or follow a page link. Turn off **Edit** to return to reading.

The public Starter includes the DevTools source panel. To preview changes before saving the source, follow these steps.

1. Open **Studio** → **Page** → **View source**. Use **Download source** to keep a copy of your draft.
2. Edit the file and choose **Preview changes**. Check the diff and the rendered Markdown.
3. Choose **Save reviewed changes**. Close Studio to see the updated site. If a conflicting edit blocks the save, download your draft before reloading the source. Merge the changes and preview again.

To create a guide, open **Page** → **New page**, enter `guide/next` and a title, then choose **Review files** and **Create page**. Studio opens the new page. To trace a generated page to its inputs, search for the page in **Page** and follow **Evidence**.

Open the **Page actions** menu (•••) beside the file name to move or archive a page. **Move page** updates references. Keep **Redirect the old URL** selected when readers need the old address. **Archive page** lists the routes that would disappear and checks links. Confirming removal deletes the file and keeps a recovery copy in `.docs-sdk/`. Choose **Archived pages** → **Restore page** to recover the file if its path is still free.

## Check the layout [#design]

In **Page** → **Preview sizes**, switch between **Fit**, **Desktop**, **Tablet** and **Phone**. The saved page lays out at the selected CSS width and scales to fit. Choose **Full size** for an unscaled view.

Close Studio and turn off **Edit** to open [Theme](/site/appearance/) or **Config** in DevTools. Preview changes on your site before saving. In Edit mode, use the [layout controls](/site/navigation/) on the page. For navigation or layout assembled in code, edit the original configuration.

## Review a run [#review]

Open **Studio** → **Review**. Choose **Check now** to check saved files or **New run** to specify a request and a Git baseline such as `HEAD^`. Choose **Start review** to compare tracked code.

- **Review** counts errors and warnings. **Findings** also includes informational notes. Search by file or symbol, or filter by severity. **Open page** takes you to the document and selects the matching editable paragraph when possible. **View source** selects the reported line. Check the text if the file has changed since the run.
- Use the section selector to inspect **Coverage**, **Examples** and **Translations**. **Insights** shows reviewed feedback from a [batch](/agent/insights/). Download proposed regression questions and review them before adding them to your evaluation.
- In **Changes**, read the checks and diffs. For a ready review, choose **Apply changes** and confirm **Write files**. Open **History** to revisit a review. Use **Revert changes** while its inputs still match.

Check **Project** before enabling [Autopilot](/agent/autopilot/#proposal) options. Start Studio with `--agent` to offer the configured provider or `--allow-execute` to offer example verification and project checks. Select each option again for each run. If the configuration changes, review it and restart Studio to renew those permissions.

## Build locally [#build]

Choose **Project** → **Build site** and confirm **Build locally**. This rebuilds `dist/site` from saved files. The published site omits Studio and its write endpoints. Follow the [deployment guide](/site/deploy/) to serve the build.
