# Application and request scopes

## Exports

Import from `@docs-sdk-dev/web/application`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AuthorizedPublication

```typescript
export type AuthorizedPublication<P, State = undefined> = {
    context?: Context;
    /** Request-local host presentation, such as account information or an access status. */
    state?: State;
    dispose?(): void;
} & ({
    publication: P;
} | {
    revision: string;
    /** Defer projection until an authorized route actually needs the publication. */
    load(): P;
});
```

### DocsApplicationOptions

```typescript
export interface DocsApplicationOptions<P extends RuntimeReader, R = undefined, State = undefined> {
    /** Opening again selects the latest public revision. An open scope stays pinned. */
    publication: ((signal?: AbortSignal) => Awaitable<P>) | P;
    host?: DocsHost<P, State>;
    runtime?: Omit<ReaderRuntimeOptions<R>, "events" | "reader" | "router" | "search" | "signal" | "visibility">;
}
```

### DocsHost

```typescript
export interface DocsHost<P extends RuntimeReader, State = undefined> {
    /** The host owns authorization. Only an already-filtered view may be returned. */
    access?(request: Request, publicView: P): Awaitable<AuthorizedPublication<P, State> | null>;
    /** The host supplies the verified account if preferences depend on the signed-in user. */
    persistence?(request: Request): Awaitable<DocsRequestPreferences | undefined>;
    router?: ReaderRuntimeOptions["router"];
    events?: ReaderRuntimeOptions["events"];
}
```

### createDocs

One application owns its publication source and optional host integrations.

```typescript
/** One application owns its publication source and optional host integrations. */
export declare function createDocs<P extends RuntimeReader, R = undefined, State = undefined>({ publication: source, host, runtime: options, }: DocsApplicationOptions<P, R, State>): {
    /** Open a fresh public scope, for example after a new build is published. */
    open({ signal }?: {
        signal?: AbortSignal;
    }): Promise<{
        publicView: P;
        readonly publication: P | undefined;
        state: State | undefined;
        revision: string;
        access: string;
        signal: AbortSignal;
        readonly runtime: import("./runtime.js").DocsRuntime<R | undefined> | undefined;
        resolvePage(target: PageRequest): PageResolution;
        /** The namespace may be personalized, so it is memoized only within this scope. */
        preferences(): Promise<DocsRequestPreferences | undefined>;
        dispose: () => void;
    }>;
    forRequest(request: Request): Promise<{
        publicView: P;
        readonly publication: P | undefined;
        state: State | undefined;
        revision: string;
        access: string;
        signal: AbortSignal;
        readonly runtime: import("./runtime.js").DocsRuntime<R | undefined> | undefined;
        resolvePage(target: PageRequest): PageResolution;
        /** The namespace may be personalized, so it is memoized only within this scope. */
        preferences(): Promise<DocsRequestPreferences | undefined>;
        dispose: () => void;
    }>;
};
```
