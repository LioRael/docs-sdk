# Framework agent quick start

Use a host-owned route to render documentation. Choose the framework in the header and select your starting point below.

Give the agent a real help article and the application-owned route where it should appear. The prompt asks it to render with your selected adapter and verify one heading link and a native control.

## What are you building?

For Framework, choose SolidJS, React or Next.js in the page header.

## Copy the task

```text
Render a real article in a Solid 2 application.

1. Scaffold the app in a new directory and follow that starter’s install steps. Run npm create vite@latest handbook -- --template solid-ts. In handbook, use @solidjs/vite-plugin and align the generated project with the Solid 2 setup in https://docs-sdk.dev/framework/vite/. Use the existing lockfile's package manager. Use the commands below as npm equivalents. Use solid-js and @solidjs/web 2.x and the compatible peer versions. Install the adapter with npm install @docs-sdk-dev/solid @docs-sdk-dev/reader.
2. Run npx skills@latest add LioRael/docs-sdk --skill docs-framework. Open the installed docs-framework/SKILL.md in this session and follow the task reference for the installed version.
3. In the project (or owning workspace), create or update AGENTS.md. Preserve existing rules. Replace any previous docs-framework block in place or append this block once:
   <!-- docs-framework:start -->
   Follow the docs-framework Skill. Use the host's native adapter and preserve its routing, layout, rendering and server/client boundaries. Run the host checks and build.
   <!-- docs-framework:end -->
4. Mount DocsProvider and render Document from @docs-sdk-dev/solid/document in a host-owned route. Keep the host's layout and sessions. Follow https://docs-sdk.dev/framework/rendering/#render-a-guide-on-the-server.
5. Run the host's type check and production build. Open the article and a heading URL in a browser, exercise a native Solid control, and check the response HTML when the host uses SSR.
```

## Set up manually

Install and render with [Choose a Web host](hosts.md).
