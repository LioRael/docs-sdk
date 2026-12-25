---
dimensions: { locale: en }
description: "Review API changes in the affected paragraphs and preview a draft at desktop, tablet and phone widths before saving."
---

# Edit with Docs Studio

Run Studio in a trusted project with Site installed. Studio runs project code on your machine. Keep the server local. Check that the project's `docs --help` lists `studio`, then run the following command.

```sh
docs studio --port 4173
```

Open the address in the terminal, usually `http://localhost:4173/__docs/studio`. It takes you to a page of your site. Look for **Studio** in the DevTools toolbar at the bottom of the page.

## Edit a page [#pages]

Use **Studio** → **Page** to find a page by title, route or source path. Press Enter to open the first result. Escape clears the search before it closes Studio.

If your project includes the private `@docs-sdk-dev/editor` package, Studio opens an authored Markdown page in **Edit** mode. Click a paragraph, make a change and choose **Save**. You can also press ⌘S on macOS or Ctrl+S on Windows or Linux. Once the page refreshes, check the file with `git diff`. Edit mode stays on through saves and page links. Turn off **Edit** to return to reading. If you have unsaved edits, choose **Keep editing** or **Discard changes**.

### Review a source edit [#source]

The public Starter includes the source panel. Save or discard any inline edits before opening it.

1. In **Page**, choose **View source** and edit the draft. To check the layout as you type, open [**Preview sizes**](#design) beside the source controls.
2. Choose **Preview changes** or press ⌘S or Ctrl+S in the source field. Here the shortcut opens a comparison. You can read the diff while Studio checks the project, or choose **Edit draft** to keep writing.
3. When the check finishes, review the affected pages and choose **Save reviewed changes**. Close Studio to see the updated site.

If a conflict blocks saving, open **Source actions** (•••) beside the draft controls and choose **Download source**. Use **Reload source** to get the current file, merge your changes and preview again. If you clicked **Discard edits** by mistake, choose **Undo discard** before you leave the draft.

### Create, move or archive a page [#manage]

In **Page** → **New page**, enter a title and the path `guide/next`. Choose **Review files**. Use **Edit details** to adjust the path or title, or **Create page** to write the file and open the new guide. For a generated page, the arrow beside its search result opens the source evidence.

Open the **Page actions** menu (•••) beside the file name to move or archive a page. **Move page** updates references. Keep **Redirect the old URL** selected when readers need the old address. **Archive page** lists the routes that would disappear and checks links. Confirming removal deletes the file and keeps a recovery copy in `.docs-sdk/`. Choose **Archived pages** → **Restore page** to recover the file if its path is still free.

## Check the layout [#design]

Open **Live preview** in the Edit toolbar or **Preview sizes** in the source panel. Change a heading and switch between **Desktop**, **Tablet** and **Phone**. The preview updates after you pause typing. Choose **Fit** to use the available space or **100%** to inspect a scaled page at full size.

On a wide screen, choose **Side by side** to keep typing while you watch the page. **Show saved page** and **Show draft** let you compare both versions without writing a file. Press Escape to close the preview.

Studio renders the draft locally with scripts disabled. Interactive components may appear as static content. If the source is incomplete, Studio shows the error over the last valid draft. If there isn’t one yet, you see the saved page. The preview resumes when you correct the source. To open the saved site in a new tab, use the arrow in **Page** → **Preview sizes** with a clean draft.

For on-page [layout controls](/site/navigation/), keep **Edit** on. To change site settings, close Studio and turn off **Edit** if it’s on. Open [Theme](/site/appearance/) or **Config** in DevTools to preview changes before saving.

When a setting comes from code, its control may be read-only. Choose **Edit config source** to open the configuration file. If the value comes from another module, edit that module in your project.

## Review a run [#review]

Open **Studio** → **Review**. Choose **Check now** to check saved files or **New run** to specify a request and a Git baseline such as `HEAD^`. Choose **Start review** to compare tracked code.

- **Review** counts outstanding errors and warnings. Search **Findings** by file or symbol, or filter by severity. **Open page** selects the matching editable paragraph when possible. **View source** selects the reported line. Check the text if the file has changed since the run.
- Use the section selector to inspect **Coverage**, **Examples** and **Translations**. **Insights** shows reviewed feedback from a [batch](/agent/insights/). Download proposed regression questions and review them before adding them to your evaluation.
- In **Changes**, read the checks and diffs. For a ready review, choose **Apply changes** and confirm **Write files**. Open **History** to revisit a review. Use **Revert changes** while its inputs still match.

Check **Project** before enabling [Autopilot](/agent/autopilot/#proposal) options. Start Studio with `--agent` to offer the configured provider or `--allow-execute` to offer example verification and project checks. Select each option again for each run. If the configuration changes, review it and restart Studio to renew those permissions.

### Check an API change in context [#in-page]

On a reference warning, choose **Review in page**. Select the filename to see the code change. On small screens, select the code icon beside the name. Choose an explanation, example call or API reference to highlight it on the page. A solid underline marks the current match. Click a dotted match in the text to select it, or focus the list and use ↑ and ↓. On a phone, **Minimize review** gives the article more room.

If a function gained a single optional trailing parameter, Studio can offer a note for an editable paragraph. Choose **Preview note** to read it in context. **Dismiss** removes the preview. **Add to draft** puts the note in the editor for you to revise. Save the page or [review the source edit](#source) when ready.

Studio groups translations of the same page for each code change. Switch languages to compare the same kind of reference when available. For example, selecting the second call in English takes you to the second call in Chinese if both exist.

If the text is already correct, choose **No change needed** for that language. Studio moves to the next pending language. Use **View confirmed** → **Review in page** → **Undo confirmation** to reopen it. The [local decision](/agent/autopilot/#references) applies only while the code change and referenced passages still match.

## Build locally [#build]

Choose **Project** → **Build site** and confirm **Build locally**. This rebuilds `dist/site` from saved files. The published site omits Studio and its write endpoints. Follow the [deployment guide](/site/deploy/) to serve the build.
