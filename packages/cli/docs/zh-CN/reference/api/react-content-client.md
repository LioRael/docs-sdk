# React 交互内容

## 导出 [#exports]

从 `@docs-sdk-dev/react/content/client` 导入。完整签名见已安装入口的 TypeScript 声明。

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

将要发送的 URL、请求头和正文。空的可选值省略，无效 JSON 正文会返回带 `field: "body"` 的错误，供面板定位。

### classifyLink

将解析后的链接分类以便渲染。URL 是否接受及如何清理由投影负责。

### createAccordionBehavior

从手风琴外部打开或关闭条目，例如通过全部展开按钮、指向问题的链接或测试。作为 `controller` 选项传入。

### createApiRequestBehavior

### createChoiceBehavior

### createCodeBlockBehavior

### createContentTabsBehavior

从选项卡之外选择并查看状态，例如快捷键、页面上的其他链接、URL 或测试。作为 `controller` 选项传入。

### createFileTreeBehavior

从树外部操控树，例如全部展开或折叠按钮、文件链接或测试。作为 `controller` 传入。

### createHeadingBehavior

### createMediaZoomBehavior

从对话框外部打开、关闭或检查状态，例如菜单项、热键、测试或页面上的任意触发器。作为 `controller` 传入。`open()` 在关闭后返回原因及可选返回值。`Payload` 是触发器和 `open()` 传给内容的数据类型。

### createPlaygroundBehavior

### createReferenceBehavior

根据宿主当前的 Reader 解析。打开链接无需读取文章正文。

### createReferencePreviewBehavior

从弹出层外部打开、关闭或检查状态，例如工具栏、热键、测试或外部触发器。作为 `controller` 传入。`Payload` 是触发器及 `open()` 传给内容的数据类型，`Result` 是 `close({ returnValue })` 的返回值类型，也由 `open()` 解析返回。

### credentialKey

### initialValues

各字段的初始值取自参数示例和正文示例。凭据初始为空。

### parameterKey

字段键为 `param:<in>:<name>`、`credential:<scheme>`、Basic 所用的 `credential:<scheme>:password`，以及 `body`。

### useApiRequestBehavior

### usePlaygroundBehavior

### useReferencePreview
