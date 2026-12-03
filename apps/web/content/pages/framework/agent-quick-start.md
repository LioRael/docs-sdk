---
dimensions: { locale: en }
description: "Ask an agent to embed a real article in an application-owned route and verify the native runtime."
---

# Framework agent quick start

Use this prompt in the application that already owns routing, layout and sessions.

```text
Add a help article to this application's routes using Docs Framework. Find the
installed host adapter and match the application's framework and version. Read
its public exports and the integration reference in the matching docs-sdk
Skill. Use a real published article and keep route, layout and session authority
in this application.

Render the article title and body with native document parts. Keep its outline
links valid in server HTML. Use the adapter's client entry for interactive
parts. For Next.js, verify a Server Component can render the article and keep
browser state in a client component. Build the host, fetch the article route,
and test its deep link and interactive control in a browser. Report the exact
packages and route you verified.
```

Use [Choose a Web host](/framework/hosts/) to identify the server and client entry points. Pick the smallest public interface from the [component reference](/framework/components/) that provides the desired behavior. If the installed version lacks a current workspace entry, consult [compatibility](/reference/compatibility/) before choosing a different import.
