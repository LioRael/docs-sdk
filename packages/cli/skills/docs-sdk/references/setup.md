# Set up a project

Choose Site when Docs SDK owns the website. Use `docs build` for static hosting. For request-time Site SSR, use `docs build --ssr` followed by `docs start`. Check the installed CLI’s help for both commands. Choose Framework when an existing Solid application owns the shell or interactions. Choose SDK when a program consumes documents, sections or facts without a website. Use the packages declared by the matching release.

For a new Site, inspect the target version's npm packages before installation. The official Skill is in `package/skills/docs-sdk/SKILL.md` inside the matching `@docs-sdk-dev/cli` tarball. Use `npm pack @docs-sdk-dev/cli@<version>` in a temporary directory to read it. Scaffold into a **new or empty directory** with the matching creator. For a new project on the current release, run `npm create docs-sdk@latest handbook`. Use the project's package manager to install. The new package declares its own dependencies and scripts.

For an existing app, identify who owns the route and build. A separate Site fits beside the app in an existing workspace. A host that already renders these pages can keep its router and consume the publication. Preserve its start command, lockfile and project instructions. If the user needs documentation built from the package root, use a dedicated docs script there. Avoid running a creator over application files.

Check that the package which owns the docs build declares the Site dependency even if its binary is already available from a hoisted or preinstalled toolchain. A clean install must be able to reproduce the build.

A site that already has the Site dependency and build command can start with a single page under `content/pages/<scope>/<id>.md`. Its first heading supplies the title. Configuration becomes useful when there is an actual setting to change. Verify the first real guide at its published URL. A successful install alone cannot verify the route.
