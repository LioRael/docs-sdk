# @docs-sdk-dev/react/client

## Exports

Import from `@docs-sdk-dev/react/client`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Accordion

### ApiRequestWidget

### BoundDimensionPicker

### CodeBlock

### CodeGroup

### CodeSource

### ContentTabs

### ContextDimensionPicker

### ContextSurface

### ContextSurfaceProps

### CopyButton

### CopyCode

### Dimension

### DimensionPicker

### DimensionSelect

### DimensionSelectParts

### DocsProvider

### Document

### DocumentDimensionPicker

### DocumentTarget

### Feedback

### InteractiveNavigationTree

### InteractiveNavigationTreeProps

### IslandResource

### NavigationTreeParts

### Outline

### OutlineLink

### PersistenceProvider

```typescript
export declare function PersistenceProvider({ adapters, migrations, onError, children, }: PersistenceRegistration & {
    children: ReactNode;
}): import("react").FunctionComponentElement<import("react").ProviderProps<PersistenceRegistration | undefined>>;
```

### Playground

### PublishedDocument

### Reading

### ReferencePreview

### RegisteredIslands

Attach a host-generated registry to the current document's own surface.

### ScrollSpy

### Search

### SearchBehaviorOptions

### SearchDialog

### SearchDialogProps

### SearchSnapshot

### SectionSearch

### SectionSearchProps

### ThemeSwitcher

### VariantPlayground

### activateContentIsland

Request an explicitly manual island from a host control, including across separately bundled host modules.

### createAccordionBehavior

Opens and closes items from outside the accordion: an "Expand all" button,
a link to a question on the page or a test. Pass it as the `controller` option.

### createChoiceBehavior

### createCodeBlockBehavior

### createComponentIslandLoader

### createContextBridge

### createDimensionBehavior

### createDocsAgent

An independent host supplies its read context and the exact actions it authorizes.

### createDocumentNavigationActions

Resolve against the current authorized host view for every action, including after soft navigation.

### createFeedbackBehavior

### createIslandLoader

### createPlaygroundActions

Expose declared playground props in mounted, open views. Hosts retain action-time authorization.

### createReadingPreferences

### createSearchStore

### defineIslandAdapter

### observeReadingProgress

Measure a document relative to the host's scroll surface. The subscription belongs to the supplied lifetime.

### readingAction

Access to the document's read UI. Host callbacks that send requests or edit sources need their own policy.

### useBoundContext

### useContextValue

### useCurrentDocument

### useDimensionBehavior

### useDocsRuntime

### useDocsSearch

### useDocument

### useIslandContext

### useIslands

### useNavigationTreeModel

### useOutline

### useReadingProgress

### useRuntimeSearchBehavior

### useSearchBehavior

### visibleTreeRows

The rows of tree data that show when the branches in `expanded` are open,
in order, for a flat rendering such as a virtualized list. Render each as
a `TreeItem` with its `value`: the tree reads its level, place and children from the data.
