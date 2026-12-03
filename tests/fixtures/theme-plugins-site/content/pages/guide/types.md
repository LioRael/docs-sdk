# Types

```ts twoslash title="user.ts"
interface User {
  /** The name readers see. */
  name: string
}
// ---cut---
const user: User = { name: "Ada" }
const greeting = `Hello, ${user.name}`
//    ^?
```

```ts twoslash
// @errors: 2322
const count: number = "three"
```

```ts
const plain = 1
```
