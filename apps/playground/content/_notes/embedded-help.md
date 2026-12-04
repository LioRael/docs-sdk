Use the standalone reader when an application needs to display help without embedding a website.

```ts
const note = await reader.read(
  { scope: "components", id: "disclosure", dimensions: { locale: "en", version: "v1" } },
  "accessibility",
)
```
