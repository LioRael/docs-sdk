# React 搜索

## 导出 [#exports]

从 `@docs-sdk-dev/react/search` 导入。完整签名见已安装入口的 TypeScript 声明。

### Search

```typescript
export declare const Search: {
    Root: typeof SearchRoot;
    Input: typeof CommandInput;
    Results: typeof CommandList;
    Item: typeof CommandItem;
    Group: typeof CommandGroup;
    GroupLabel: typeof CommandGroupLabel;
    Empty: typeof SearchEmpty;
    Status: typeof CommandStatus;
    Dialog: typeof Dialog;
    DialogContent: typeof DialogContent;
    DialogTitle: typeof DialogTitle;
    DialogClose: typeof DialogClose;
    DialogBackdrop: typeof DialogBackdrop;
    Trigger: typeof DialogTrigger;
    Shortcut: typeof DialogShortcut;
    Filters: "fieldset";
    Loading: typeof SearchLoading;
    Error: typeof SearchError;
    History: typeof SearchHistory;
    Footer: "footer";
};
```

### SearchBehaviorOptions

### SearchDialog

```typescript
export declare function SearchDialog({ endpoint, search, navigate, basePath, label: suppliedLabel, closeLabel: suppliedCloseLabel, locale: suppliedLocale, ...section }: SearchDialogProps): ReactNode;
```

### SearchDialogProps

### SearchSnapshot

### SectionSearch

### SectionSearchProps

### createSearchStore

### useRuntimeSearchBehavior

### useSearchBehavior

```typescript
export declare function useSearchBehavior<Hit, Filters = undefined>(options: SearchBehaviorOptions<Hit, Filters>): {
    query: (text: string) => Promise<void>;
    setFilters: (filters: Filters) => Promise<void>;
    select: (hit: Hit) => void;
    retry: () => Promise<void>;
    clearHistory: () => void;
    text: string;
    filters: Filters | undefined;
    results: readonly Hit[];
    status: "idle" | "loading" | "empty" | "ready" | "error";
    history: readonly string[];
};
```
