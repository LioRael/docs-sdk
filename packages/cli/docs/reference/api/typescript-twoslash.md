# @docs-sdk-dev/typescript/twoslash

## Exports

Import from `@docs-sdk-dev/typescript/twoslash`. Inspect the installed entry’s TypeScript declarations for full signatures.

### TwoslashAnnotation

A range of the shown code with a message. Offsets are UTF-16 code units.

### TwoslashAnnotations

What Twoslash found in one code block, in the shape the Site's code annotations take.

### TwoslashOptions

### createTwoslashAnnotator

Create a code annotator that runs Twoslash on each TypeScript or JavaScript block whose fence says `twoslash`.
Readers see each identifier's type, queried types, and the errors a block declares.
A block with an error it does not declare fails the build, so published examples type-check.

### isTwoslashMeta

True when a fence's info string opts the block into Twoslash: it names the `twoslash` flag.
