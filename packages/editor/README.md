# Docs SDK Editor

Edit a local Markdown or MDX page directly in a Docs Site. The editor uses the article you are reading in both Solid and React sites, with one browser selection and undo history.

## Edit a page

1. Add the matching version of `@docs-sdk-dev/editor` as a development dependency of the site.
2. Start the site with `docs dev --workbench` in a trusted workspace. Open **Docs DevTools** and choose **Edit page**.
3. Click the text to edit it. Drag across adjacent paragraphs or headings to replace a passage. Use **Bold** or **Italic** on plain paragraph text.
4. Choose **Save page** or press ⌘S on macOS or Ctrl+S on Windows and Linux. The local server checks the draft against the current source and rebuilds the page and outline.

If another process changes the file, the draft stays open. Copy any text you want to keep before choosing **Discard** to reload the current file.

On an Islands desktop site, turn on **Typewriter mode** to keep the line you are editing centered, even at the start and end of the page. Scroll or click to look elsewhere. Typing or moving the caret with the keyboard resumes following after you pause scrolling. The mode starts off and is unavailable with reduced motion or forced colors.

## What you can edit

- Change a plain title or description. On an empty page, press Enter at the end of the title to start writing.
- Type `#` or `##` and a space at the start of a plain paragraph for a section heading (H2). The page title owns H1. Use three to six hashes for H3 through H6. Type a new prefix to change the level, or press Backspace at the start of the heading to return to a paragraph.
- Edit prose, simple emphasis, inline code and link labels. Link destinations stay intact.
- In plain text, type an opening bracket or double quote to insert its partner. Type the closing character to move past it, or press Backspace inside an empty pair to remove both. Select text first to wrap it and keep the selection.
- To remove brackets or quotes around plain text, press Backspace or Delete toward one of them. Both ends light up. Press the same key again to keep just the text, or move the caret to cancel.
- Turn on **CJK typography** (文) for full-width punctuation next to Chinese, Japanese or Korean text. For example, typing a comma after `你好` gives `你好，`. Supported browsers also add visual spacing around Latin letters and numbers. The spacing adds no characters to your file. Pasting and inline code keep their literal punctuation.
- Press Ctrl+Alt+Shift+→ (⌘⌥⇧→ on macOS) to expand the selection from a word to the text inside a pair, the whole pair, an inline mark, a sentence or a paragraph. Use the same modifiers with ← to return through the previous selections. Ctrl+A or ⌘A still selects the document.
- In a Markdown paragraph, type `**bold**`, `*italic*` or `` `code` `` followed by a space. Continue typing in plain text. Pasted markers stay literal.
- Start a simple Markdown list with `-`, `+`, `*`, `1.` or `3)` and a space. Enter splits an item. Press Enter on an empty last item to return to a paragraph. Saving preserves the marker and starting number.
- Edit ordinary fenced code examples, including titled examples. Enter keeps the current indentation and adds one level after `{`, `[` or `(`. Between matching brackets, Enter puts the closing bracket on its own line. Saving preserves the language and title and expands the fence if pasted text would close it.
- When the current page appears in a sidebar, use **Sidebar** to rename its title or review and create a sibling page. Renaming the title keeps the URL.

Generated content, component internals, decorated code, complex lists and ambiguous source mappings stay protected. Open `/__docs/workbench` for source edits.

The local server compiles the editor on demand. Published static and SSR sites omit its assets and editing endpoints.
