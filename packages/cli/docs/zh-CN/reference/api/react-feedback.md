# React 反馈

## 导出 [#exports]

从 `@docs-sdk-dev/react/feedback` 导入。完整签名见已安装入口的 TypeScript 声明。

### Feedback

```typescript
export declare const Feedback: {
    Root: typeof FeedbackRoot;
    Trigger: typeof FeedbackTrigger;
    Status: typeof FeedbackStatusRegion;
};
```

### FeedbackHost

### FeedbackStatus

### createFeedbackBehavior

```typescript
export declare function createFeedbackBehavior(host: FeedbackHost): {
    status: () => FeedbackStatus;
    available: (value: string) => boolean;
    subscribe(listener: () => void): () => void;
    send(value: string): Promise<boolean>;
};
```
