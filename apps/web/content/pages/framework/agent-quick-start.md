---
dimensions: { locale: en }
description: "Ask an agent to embed a real article in an application-owned route and verify the native runtime."
---

# Framework agent quick start

Use this prompt in the application that already owns routing, layout and sessions.

<ContextContent>
<When framework="solid">

```text
Add a real help article to this Solid 2 application using Docs Framework.
Read the installed docs-sdk Skill and public types. Render the current
publication with @docs-sdk-dev/solid/document and DocsProvider. Keep routes,
layout and sessions under the application’s control.

Build the host and confirm the response HTML contains the article and its
heading anchors. Open a fragment link and exercise one native Solid control
in a browser. Report the packages, route and commands you verified.
```

</When>
<When framework="react">

```text
Add a real help article to this React application using Docs Framework.
Read the installed docs-sdk Skill and public types. Render the compiled
publication with DocsPage from @docs-sdk-dev/react/server or its server
document parts. Use the adapter’s client entry for interactive controls.

Keep the application’s routes, layout and sessions. Build the host, fetch the
route, and verify the article text and anchors in the response. Exercise a
fragment link and one native React control in a browser. Report the packages,
route and commands you verified.
```

</When>
<When framework="next">

```text
Add a real help article to this Next.js App Router application. Read the
installed docs-sdk Skill and public types. Open the compiled publication with
@docs-sdk-dev/next/server. Render the article in a Server Component and use
generateStaticParams for its public routes. Put browser state and event handlers
in a separate Client Component.

Build and start Next.js in production mode. Fetch the article and exercise a
heading link and one client control in a browser. If the example uses a
Server Action, submit its real form and verify the response. Report the
packages, route and commands you verified.
```

</When>
</ContextContent>

Use [Choose a Web host](/framework/hosts/) to identify the server and client entry points. Pick the smallest public interface from the [component reference](/framework/components/) that provides the desired behavior. If the installed version lacks a current workspace entry, consult [compatibility](/reference/compatibility/) before choosing a different import.
