# React interactive content

## Exports

Import from `@docs-sdk-dev/react/content/client`. Inspect the installed entry’s TypeScript declarations for full signatures.

### Accordion

### ApiReference

```typescript
export declare const ApiReference: {
    Endpoint(props: ComponentProps<"section">): ReactNode;
    Parameter: typeof Field;
    Label: typeof FieldLabel;
    Request(props: ComponentProps<"form">): ReactNode;
    Control: typeof FieldControl;
    Response(props: ComponentProps<"output">): ReactNode;
};
```

### ApiRequestPanel

### BuiltRequest

### Callout

### Cards

### CodeBlock

### CodeGroup

### CodeSource

### ContentTabs

```typescript
export declare const ContentTabs: {
    Root: typeof Tabs;
    List: typeof TabsList;
    Trigger: typeof TabsTab;
    Panel: typeof TabsPanel;
};
```

### FileList

### FileTree

### Heading

### Media

### MediaZoom

```typescript
export declare const MediaZoom: {
    Root: typeof Dialog;
    Trigger: typeof DialogTrigger;
    Preview: typeof DialogContent;
    Title: typeof DialogTitle;
    Close: typeof DialogClose;
};
```

### PackageInstall

```typescript
export declare const PackageInstall: typeof ContentTabs & {
    Command(props: InstallCommandProps): ReactNode;
    CopyTrigger(props: InstallCopyProps): ReactNode;
};
```

### PanelProps

### Playground

```typescript
export declare const Playground: {
    Root: typeof PlaygroundView;
    Preview(props: ComponentProps<"div">): ReactNode;
    Control: typeof Field;
    Label: typeof FieldLabel;
    Input: typeof FieldControl;
    Source: {
        Root({ behavior, children, className }: {
            children?: ReactNode;
            className?: string;
        } & {
            behavior: {
                source: () => import("@docs-sdk-dev/web/code-block").CodeSource;
                write: (text: string) => Promise<void>;
                lines: () => string[];
                copy: () => Promise<void>;
                snapshot: () => Readonly<{
                    collapsed: boolean;
                    selectedLine?: number;
                }>;
                subscribe(listener: () => void): () => void;
                setCollapsed(collapsed: boolean): void;
                selectLine(line: number): boolean;
            };
        }): ReactNode;
        Header(props: {
            children?: ReactNode;
            className?: string;
        }): ReactNode;
        Title(): ReactNode;
        Language(): ReactNode;
        Viewport({ className, children }: {
            children?: ReactNode;
            className?: string;
        }): ReactNode;
        Content(): ReactNode;
        LineNumbers(): ReactNode;
        Line({ number, className, children }: {
            children?: ReactNode;
            className?: string;
        } & {
            number: number;
        }): ReactNode;
        CollapseTrigger({ children, label }: {
            children: ReactNode;
            label?: string;
        }): ReactNode;
        CopyTrigger({ children, className, label }: {
            children?: ReactNode;
            className?: string;
        } & {
            label?: string;
        }): ReactNode;
    };
    Reset: typeof Button;
};
```

### PlaygroundValue

### Reference

### ReferencePreview

### ReferenceTarget

### RequestSnapshot

### ResolvedReference

### Steps

### Table

### TypeTable

### VariantPlayground

### buildRequest

The URL, headers and body to send. Empty optional values are left out; an invalid JSON body is an error with
`field: "body"` so the panel can point at it.

### classifyLink

Classify a resolved link for rendering. URL acceptance and sanitization belong to the projection.

### createAccordionBehavior

Opens and closes items from outside the accordion: an "Expand all" button,
a link to a question on the page or a test. Pass it as the `controller` option.

### createApiRequestBehavior

### createChoiceBehavior

### createCodeBlockBehavior

### createContentTabsBehavior

Selects and inspects tabs from outside them: a keyboard shortcut, a link
elsewhere on the page, the URL or a test. Pass it as the `controller` option.

### createFileTreeBehavior

Drives a tree from outside it: "Expand all" and "Collapse all" buttons, a
link to a file, or a test. Pass it as the `controller` option.

### createHeadingBehavior

### createMediaZoomBehavior

Opens, closes and inspects a dialog from outside it: a menu item, a hotkey,
a test, or triggers anywhere on the page. Pass it as the `controller`
option. `open()` resolves once the dialog closes, with why and any return
value. `Payload` is the type of the data triggers and `open()` pass to the content.

### createPlaygroundBehavior

### createReferenceBehavior

Resolve against the host's current Reader; opening a link never requires fetching its article body.

### createReferencePreviewBehavior

Opens, closes and inspects a popover from outside it: a toolbar, a hotkey,
a test, or triggers outside the popover. Pass it as the `controller` option.
`Payload` is the type of the data triggers and `open()` pass to the content,
and `Result` the type of `close({ returnValue })`, which `open()` resolves with.

### credentialKey

### initialValues

The starting value of every field: parameter examples and the body example. Credentials always start empty.

### parameterKey

Field keys: `param:<in>:<name>`, `credential:<scheme>` (and `credential:<scheme>:password` for Basic) and `body`.

### useApiRequestBehavior

### usePlaygroundBehavior

### useReferencePreview
