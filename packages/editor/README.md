# Docs SDK Editor

The in-page editor used by Docs SDK DevTools. Enable the local Workbench in a Docs Site and choose **Edit page** to load the editor. The browser entry is compiled on demand by the local server, not by `docs build`.

The document surface controller is independent of Solid and of the toolbar styling. The Site adapter
mounts it on the rendered article, with a single native selection and undo history. Adjacent
supported Markdown paragraphs and headings can be selected, split, or joined. Rich inline
markup, lists, code and MDX components stay protected in this version; their original source
is retained. Use Workbench to make changes inside those regions.
