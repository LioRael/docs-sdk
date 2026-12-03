# React 阅读

## 导出 [#exports]

从 `@docs-sdk-dev/react/reading` 导入。完整签名见已安装入口的 TypeScript 声明。

### Reading

```typescript
export declare const Reading: {
    Progress: typeof ReadingProgress;
    Mode: typeof ReadingMode;
    Preference: typeof ReadingPreference;
};
```

### ReadingPreferenceHost

### RegisteredIslands

将宿主生成的注册表附到当前文档所属区域。

### ScrollSpy

### createReadingPreferences

### createReadingProgressBehavior

观察包含该元素的文档阅读进度。

```typescript
/** Observe reading progress for the document containing this element. */
export declare function createReadingProgressBehavior(element: HTMLElement, notify: (percent: number) => void, options?: Omit<Parameters<typeof observeDocumentReadingProgress>[2], "signal"> & {
    signal?: AbortSignal;
}): {
    destroy: () => void;
};
```

### observeReadingProgress

相对于宿主的滚动区域测量文档。订阅由传入的生命周期管理。

### useIslands

### useReadingProgress

```typescript
export declare function useReadingProgress(marker: ElementRef, options?: {
    article?: ElementRef;
    viewport?: ElementRef;
    disabled?: boolean;
}): number | undefined;
```
