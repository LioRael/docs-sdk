# React 内容渲染

## 导出 [#exports]

从 `@docs-sdk-dev/react/content` 导入。完整签名见已安装入口的 TypeScript 声明。

### BuiltRequest

### Callout

```typescript
export declare const Callout: {
    Root(props: ComponentProps<"aside">): ReactNode;
    Title: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLElement>, HTMLElement>) => ReactNode;
    Content: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLDivElement>, HTMLDivElement>) => ReactNode;
};
```

### Cards

### Content

在 React 视图中渲染语义片段。原生页面的 children 已携带编译后的文档正文。

```typescript
/** Render a semantic fragment in a React view. Native page children already carry the compiled document body. */
export declare function Content({ content, document, context, projections, facts, renderers, profile, source, }: ContentProps): import("react").FunctionComponentElement<import("react").FragmentProps> | import("react").DetailedReactHTMLElement<{
    key: number | undefined;
    className: string;
}, HTMLElement>;
```

### ContentProps

### DocumentContent

```typescript
export declare function DocumentContent({ document, renderers, locale, labels, profile, surface, resourceBase, nativeBody, section, restricted, previews, ExampleStatus, }: {
    document: Document;
    section?: string;
    renderers?: Renderers;
    locale?: string;
    labels?: Labels;
    profile?: string;
    surface?: ContentRenderContext["surface"];
    resourceBase?: string;
    nativeBody?: boolean;
    restricted?: true;
    previews?: IslandPreviews;
    /** Renders after each example whose verification the publication recorded, such as `verifiedExamplesTheme`'s badge. */
    ExampleStatus?: (props: ExampleStatusProps) => ReactNode;
}): ReactNode;
```

### FileList

### Heading

```typescript
export declare const Heading: {
    Root({ depth, anchor, ...props }: Omit<ComponentProps<"h2">, "id"> & {
        depth: 1 | 2 | 3 | 4 | 5 | 6;
        anchor: string;
    }): ReactNode;
    Anchor({ anchor, ...props }: Omit<ComponentProps<"a">, "href"> & {
        anchor: string;
    }): ReactNode;
};
```

### IslandPreviews

### Media

### PanelProps

### PlaygroundValue

### Reference

### ReferenceTarget

### RequestSnapshot

### ResolvedReference

### Steps

### Table

```typescript
export declare const Table: {
    Root: (props: import("react").DetailedHTMLProps<import("react").TableHTMLAttributes<HTMLTableElement>, HTMLTableElement>) => ReactNode;
    Header: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLTableSectionElement>, HTMLTableSectionElement>) => ReactNode;
    Body: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLTableSectionElement>, HTMLTableSectionElement>) => ReactNode;
    Row: (props: import("react").DetailedHTMLProps<import("react").HTMLAttributes<HTMLTableRowElement>, HTMLTableRowElement>) => ReactNode;
    Cell: (props: import("react").DetailedHTMLProps<import("react").TdHTMLAttributes<HTMLTableDataCellElement>, HTMLTableDataCellElement>) => ReactNode;
    HeaderCell: (props: import("react").DetailedHTMLProps<import("react").ThHTMLAttributes<HTMLTableHeaderCellElement>, HTMLTableHeaderCellElement>) => ReactNode;
};
```

### TypeTable

### buildRequest

将要发送的 URL、请求头和正文。空的可选值省略，无效 JSON 正文会返回带 `field: "body"` 的错误，供面板定位。

### classifyLink

将解析后的链接分类以便渲染。URL 是否接受及如何清理由投影负责。

### createApiRequestBehavior

### createHeadingBehavior

### createPlaygroundBehavior

### createReferenceBehavior

根据宿主当前的 Reader 解析。打开链接无需读取文章正文。

### credentialKey

### defaultRenderers

### initialValues

各字段的初始值取自参数示例和正文示例。凭据初始为空。

### parameterKey

字段键为 `param:<in>:<name>`、`credential:<scheme>`、Basic 所用的 `credential:<scheme>:password`，以及 `body`。

### renderArtifact
