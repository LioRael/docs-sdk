# @docs-sdk-dev/core/content

## Exports

Import from `@docs-sdk-dev/core/content`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AnnotationProjection

### AttributeSchema

### BlockOrigin

Owner of content, including the caller that supplied a slot override.

### BlockProjection

### ContentBlock

### ContentExtensionSchemas

### ContentOutlineContribution

### ContentProjections

### ContentReference

### ContentTree

### ContentType

### CustomBlock

### CustomBlockSchema

### DocumentProp

### DocumentView

### FragmentInclude

### Inline

### InlineAnnotation

### InstanceBlock

### JsonValue

### ListBlock

### LiteralBlock

### MediaBlock

### ParagraphBlock

### TableAlignment

### ViewDependency

### affectedViews

Re-resolve recorded reads to catch removed, changed, ambiguous and newly more-specific variants.

### composeContent

Resolve a directly authored tree with the same reference and projection rules as an included fragment.

### composeView

Materialize an independently placed document. Includes and custom blocks read the same context-pinned index.

### content

### createContent

### defineContentType

### defineProjectionTarget

### detachFragment

Copy the resolved instance into locally owned literal blocks, retaining a receipt for the original reads.

### documentPropsJsonSchema

### isContentTree

Validate data decoded from JSON before using it as document or fragment content.

### isMediaBlock

### parseContentMarkdown

Markdown is authoritative. Offsets refer to UTF-16 positions in this exact source string.

### parseContentMdx

Read semantic MDX as portable content. Set page for authored files with optional YAML frontmatter.

### projectContent

Project resolved blocks together so heading anchors and Markdown link definitions have document scope.

### projectTargets

Emit requested representations and share each computed built-in projection with custom targets.

### upgradeContentBlocks

Upgrade registered blocks and inline annotations on a copy of their owning tree.

### upgradeCustomBlock

Upgrade a copy. An authoring host can explicitly commit the result using a revision-checked block replacement.
