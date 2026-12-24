# Docs SDK Editor

Edit a local Markdown or MDX page directly in a Docs Site. The editor uses the article you are reading in both Solid and React sites, with one browser selection and undo history.

## Edit a page

1. Use a checkout with the Editor and Site from the same revision. To try the Editor in a separate local project using that Site build, run `npm pack ./packages/editor` from the checkout and install the resulting tarball there with `npm install --save-dev /path/to/editor.tgz`. The Editor is currently a private workspace package.
2. Start the site with `docs dev --workbench` in a trusted workspace. Open **Docs DevTools** and choose **Edit page**. To enter Edit mode directly and keep editing after you save or follow a page link, run `docs studio` and open the URL printed in the terminal.
3. Click the text to edit it. Drag across adjacent paragraphs or headings to replace a passage. Select plain paragraph text to open the formatting toolbar for bold, italic and strikethrough. Press Alt+F10 to focus the tools. Escape hides them and returns to the selection.
4. Choose **Save page** or press ⌘S on macOS or Ctrl+S on Windows and Linux. The local server checks the draft against the current source and rebuilds the page and outline.

If another process changes the file, the draft stays open. Copy any text you want to keep. In Studio, turn off **Edit** and choose **Discard changes** to reload the current file, or **Keep editing** to return to the draft. In `docs dev --workbench`, choose **Discard** to reload.

In Studio’s **View source** field, ⌘S or Ctrl+S opens a comparison. Choose **Save reviewed changes** after the project checks finish to write the file.

On an Islands desktop site, turn on **Typewriter mode** to keep the line you are editing centered, even at the start and end of the page. Scroll or click to look elsewhere. Typing or moving the caret with the keyboard resumes following after you pause scrolling. The mode starts off and is unavailable with reduced motion or forced colors.

## What you can edit

- Change a plain title or description. On an empty page, press Enter at the end of the title to start writing.
- Type `#` or `##` and a space at the start of a plain paragraph for a section heading (H2). The page title owns H1. Use three to six hashes for H3 through H6. Type a new prefix to change the level, or press Backspace at the start of the heading to return to a paragraph.
- Edit prose, simple emphasis, inline code and link labels. Link destinations stay intact.
- In plain text, type an opening bracket or double quote to insert its partner. Type the closing character to move past it, or press Backspace inside an empty pair to remove both. Select text first to wrap it and keep the selection.
- To remove brackets or quotes around plain text, press Backspace or Delete toward one of them. Both ends light up. Press the same key again to keep just the text, or move the caret to cancel.
- Turn on **CJK typography** (文) for full-width punctuation next to Chinese, Japanese or Korean text. For example, typing a comma after `你好` gives `你好，`. Type `"` after `他说：` to insert `“”` with the caret inside. Undo a conversion once to restore the typed punctuation. Supported browsers also add visual spacing around Latin letters and numbers. The spacing adds no characters to your file. Pasting and inline code keep their literal punctuation.
- Press Ctrl+Alt+Shift+→ (⌘⌥⇧→ on macOS) to expand the selection from a word to the text inside a pair, the whole pair, an inline mark, a sentence or a paragraph. Use the same modifiers with ← to return through the previous selections. Ctrl+A or ⌘A still selects the document.
- In a Markdown paragraph, type `**bold**`, `*italic*`, `~~deleted~~` or `` `code` ``. The closing marker applies the format, and the next character is plain text. Undo once to recover the markers. Pasted markers stay literal.
- Start a quote with `>` and a space. Press Enter at the end to continue in a paragraph. Type `---` on a line and press Enter for a divider.
- Type ` ```ts ` on its own line and press Enter to start a TypeScript example. Change or omit the language as needed. Press ⌘Enter or Ctrl+Enter to continue below the new code block.
- Start a simple Markdown list with `-`, `+`, `*`, `1.` or `3)` and a space. Enter splits an item. Press Enter on an empty last item to return to a paragraph. Use Tab to nest an item under the previous one and Shift+Tab to move it out. Saving preserves the marker and starting number.
- Type `[ ]` or `[x]` and a space at the start of an item to create a task. Click its checkbox or press ⌘Enter or Ctrl+Enter in that item to toggle it.
- In a Markdown table, press Tab or Shift+Tab to move between plain cells. Enter moves down. Tab from the last cell adds a row. Use the table toolbar to add or delete rows and columns and change column alignment. Alt+Shift+an arrow key moves the current row or column. Cells with links, code or emphasis keep their markup and stay read-only.
- Click a standalone Markdown image to edit its alt text and title without changing the destination. Click a rendered `math` block to edit TeX in place. While the expression is incomplete, the preview keeps the last valid formula. Escape closes the fields and keeps the draft.
- Edit ordinary fenced code examples, including titled examples. Enter keeps the current indentation and adds one level after `{`, `[` or `(`. Between matching brackets, Enter puts the closing bracket on its own line. Saving preserves the language and title and expands the fence if pasted text would close it.
- In edit mode, right-click a locally authored page in the sidebar or use its **Actions** button. Rename it in place, create a page in the same group, or hide the link from automatic navigation. Renaming keeps the URL. Hiding keeps both the source file and the route available.
- Choose **+** on a sidebar group to create a page there. A page row's **New page** action creates a document beside that page's source. Use a row's menu to add a group, or a group menu to rename it or add a subgroup. Drag pages and groups directly in the sidebar. The **Move** menu also supports moving up or down and searching for a destination. Drop below the last row to move an item to the top level. Navigation edits save automatically to the content root's `navigation.json`. Use **Undo** in the confirmation to revert the last change. Moving entries preserves page files and URLs. Group management supports directory sidebars in projects without edition-specific or custom navigation rules.

Generated content, component internals, decorated code, complex lists and ambiguous source mappings stay protected. Open `/__docs/workbench` for source edits.

The local server compiles the editor on demand. Published static and SSR sites omit its assets and editing endpoints.
