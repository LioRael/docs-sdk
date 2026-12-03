# React feedback

## Exports

Import from `@docs-sdk-dev/react/feedback`.

### Feedback

```typescript
export declare const Feedback: {
    Root: typeof FeedbackRoot;
    Trigger: typeof FeedbackTrigger;
    Status: typeof FeedbackStatusRegion;
};
```

### createFeedbackBehavior

```typescript
export declare function createFeedbackBehavior(host: FeedbackHost): {
    status: () => FeedbackStatus;
    available: (value: string) => boolean;
    subscribe(listener: () => void): () => void;
    send(value: string): Promise<boolean>;
};
```
