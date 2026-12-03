# React interactive content

## Exports

Import from `@docs-sdk-dev/react/content/client`.

### ContentTabs

```typescript
export declare const ContentTabs: {
    Root: typeof Tabs;
    List: typeof TabsList;
    Trigger: typeof TabsTab;
    Panel: typeof TabsPanel;
};
```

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
        CopyTrigger({ children, label }: {
            children: ReactNode;
            label?: string;
        }): ReactNode;
    };
    Reset: typeof Button;
};
```
