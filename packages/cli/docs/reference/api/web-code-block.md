# @docs-sdk-dev/web/code-block

## Exports

Import from `@docs-sdk-dev/web/code-block`. Inspect the installed entry’s TypeScript declarations for full signatures.

### CodeAnnotation

A range of the shown code with a message, such as a type or an error. Offsets are UTF-16 code units.

### CodeAnnotationInput

A fenced code block a code annotator may annotate. `meta` is the rest of the fence's info string.

### CodeAnnotations

Type information for one code block. Offsets index into `code`, the code readers see.

### CodeAnnotator

Annotate a code block at build time, or return undefined to leave it as it is.

### CodeSource

### codeAnnotationAttribute

Marks text inside a code block that annotates the code, such as a queried type, so copying leaves it out.

### codeBlockLines

### codeCopyPlacement

### codeCopyText

### codeFrameAttribute

### codeLineIndex

### createCodeBlockStore

### defaultCodeLineNumbers

### displayedCode

The text a reader copies from a rendered code block: its code, without annotations.

### isPlainCode
