# SDK agent quick start

Choose whether to read a publication or produce one. Both tasks run from your own code.

Choose **SDK (read)** to ask your agent to read the installation section for an installed dependency. Give it the package export or the published inventory revision, plus the document and section to check.

## What are you building?

Read a pinned artifact from a program without a UI or CLI.

## Copy the task

```text
Read one section from a real documentation publication.

1. In a new directory run npm init -y. Use the existing lockfile's package manager. Use the commands below as npm equivalents. Check npm view @docs-sdk-dev/reader version before running npm install @docs-sdk-dev/reader. When the required release is unavailable, install the matching Reader tarball.
2. Run npx skills@latest add LioRael/docs-sdk --skill docs-sdk. Open the installed docs-sdk/SKILL.md in this session and follow the task reference for the installed version.
3. In the project (or owning workspace), create or update AGENTS.md. Preserve existing rules. Replace any previous docs-sdk block in place or append this block once:
   <!-- docs-sdk:start -->
   Follow the docs-sdk Skill and inspect the installed manual and public types. Preserve semantic identity and provenance. Test produced artifacts and error outcomes.
   <!-- docs-sdk:end -->
4. Use openDocs for a pinned directory or openPackageDocs from @docs-sdk-dev/reader/node for a named package export. Resolve from the consuming package, verify the independent pin for a directory, and read the expected context and section. Follow https://docs-sdk.dev/sdk/reader/.
5. Run the program against the real inventory. Assert the resolved content and revision, then request a missing section and handle its status. Run the project's checks.
```

## Set up manually

Follow [Read a pinned publication](reader.md) or [Publish documentation](publication.md).
