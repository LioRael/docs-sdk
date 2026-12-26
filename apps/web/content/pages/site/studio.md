---
dimensions: { locale: en }
description: "Adjust a page and its MDX components, recover local drafts, resolve conflicts and review API changes in context."
---

# Edit with Docs Studio

Run Studio in a trusted project with Site installed. Studio runs project code on your machine. Keep the server local. Check that the project's `docs --help` lists `studio`, then run the following command.

```sh
docs studio --port 4173
```

Open the address in the terminal, usually `http://localhost:4173/__docs/studio`. It takes you to a page of your site. Look for **Studio** in the DevTools toolbar at the bottom of the page.

## Edit a page [#pages]

Use **Studio** → **Page** to find a page by title, route or source path. Press Enter to open the first result. Escape clears the search before it closes Studio.

If your project includes the private `@docs-sdk-dev/editor` package, Studio opens an authored Markdown page in **Edit** mode. Click a paragraph, make a change and choose **Save**. You can also press ⌘S on macOS or Ctrl+S on Windows or Linux. Once the page refreshes, check the file with `git diff`. Edit mode stays on through saves and page links. Turn off **Edit** to return to reading. If you have unsaved edits, choose **Keep editing**, **Keep draft** or **Discard changes**.

### Review a source edit [#source]

The public Starter includes the source panel. If you’re editing text on the page, save it, keep a draft or discard your changes before opening the panel.

1. In **Page**, choose **View source** and edit the draft. To check the layout as you type, open [**Preview sizes**](#design) beside the source controls.
2. Choose **Preview changes** or press ⌘S or Ctrl+S in the source field. Here the shortcut opens a comparison. You can read the diff while Studio checks the project, or choose **Edit draft** to keep writing.
3. When the check finishes, review the affected pages and choose **Save reviewed changes**. Close Studio to see the updated site.

Use **Source actions** (•••) → **Download source** to take a copy with you. If you clicked **Discard edits** by mistake, choose **Undo discard** before leaving the draft.

### Adjust the page and its components [#settings]

On a Markdown or MDX page, open **Studio** → **Page** → **Page settings**. In Edit mode you can also use the sliders beside **Live preview**.

- **Page** changes the title, description and automatic navigation. Lower order numbers come first. An explicit sidebar list takes priority.
- **Layout** controls the sidebar, table of contents and outline actions for this page. Choose **View page** to hide the controls. A different sidebar loads after saving.
- **Components** lists editable MDX elements by source line. Select a callout on the page or in the list, then change its title or type. Use **Settings actions** → **Continue in source** for changes outside the form.

Choose **Preview changes** to review the diff and run checks. **Save changes** writes the reviewed file. To pause instead, choose **Settings actions** → **Keep draft and exit**.

To change navigation across the site, open **Layout** → **Site layout**. Use an item’s menu to edit it, or choose **Add item** in the header and select a **Placement**. Dragging an item reveals the available destinations. These changes update [layout regions](/site/navigation/#place-controls-by-region) in `docs.config.ts`, so save or keep your page draft first.

### Recover a draft or merge edits [#recover]

Studio keeps a copy of the original file and your edits in browser storage. To pause a source edit, use **Source actions** → **Keep draft and return**. Reopen the project in the same browser at the same address and port. Choose **Restore draft** on the page, or find the copy under **Studio** → **Page** → **Drafts in this browser**. You can also download or delete it there. Saving or discarding clears that draft.

A simple text edit can reopen directly on the page. More complex edits open in the source panel. If the file changed on disk, Studio combines edits to separate lines. For each conflict, compare both versions with **Show original**, then choose **Use draft**, **Use disk** or **Edit manually**. **Use merged draft** updates the draft only. [Preview and save](#source) to write the file.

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
