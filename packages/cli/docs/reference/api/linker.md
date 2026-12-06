# Dependency resolution

## Exports

Import from `@docs-sdk-dev/linker`. Inspect the installed entry’s TypeScript declarations for full signatures.

### ImportGap

### ImportReceipt

### LinkedImports

### resolveModuleImports

Link named imports from each importing software installation. Nothing in a publication runs as code.

```typescript
/** Link named imports from each importing software installation. Nothing in a publication runs as code. */
export declare function resolveModuleImports(root: InstalledModule, options?: ImportOptions): Promise<LinkedImports>;
```
