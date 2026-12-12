# Set up a project

Choose Site when Docs SDK owns the website. Use `docs build` for static hosting. For request-time Site SSR, use `docs build --ssr` followed by `docs start`. Check the installed CLI’s help for both commands. Choose Framework when an existing Solid, React, Next.js or Astro application owns the shell or interactions. Choose SDK when a program consumes documents, sections or facts without a website. Use the packages declared by the matching release.

For a new Site, run `npm create docs-sdk@latest handbook` in a new or empty directory. Select the matching creator release when adopting a specific version. Use the project's package manager to install. The new package declares its own dependencies and scripts.

For an existing app, identify who owns the route and build. A separate Site fits beside the app in an existing workspace. A host that already renders these pages can keep its router and consume the publication. Preserve its start command, lockfile and project instructions. If the user needs documentation built from the package root, use a dedicated docs script there. Avoid running a creator over application files.

Check that the package which owns the docs build declares the Site dependency even if its binary is already available from a hoisted or preinstalled toolchain. A clean install must be able to reproduce the build.

A site that already has the Site dependency and build command can start with a single page under `content/<scope>/<id>.md`. Its first heading supplies the title. Configuration becomes useful when there is an actual setting to change. Verify the first real guide at its published URL. A successful install alone cannot verify the route.
