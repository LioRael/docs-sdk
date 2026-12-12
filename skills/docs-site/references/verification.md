# Diagnose and verify

Reproduce the error from the consuming project's working directory with its installed executable. Read the first diagnostic and its source location. A missing export calls for checking the installed version and package exports. A broken route or fragment calls for checking the target page and heading. An unresolved edition calls for inspecting the document identity and requested dimensions.

For an established project, inspect the change report against its local baseline. On CLI versions that support it, `docs check --changed` identifies affected editions and contract findings. Check the entire project when there is no baseline. Run the production build after editing. For built-in Site SSR, build with `docs build --ssr`, run `docs start --host 127.0.0.1 --port 4173`, and fetch a known guide. Check for its heading and body in the response HTML before any browser JavaScript runs. For legacy redirects, confirm that the old path reaches the right new page; for an embedded host, make an actual read against its publication.

For a shared Web change, render the same content in the affected native hosts. Inspect initial HTML with scripts disabled, then test hydration, keyboard focus, narrow layout and any saved or URL-bound preference. Compare the same viewport and appearance when checking a theme. Record which host, state and delivery mode each result covers.

A retrieval test should assert that a reader's question reaches the intended section. Inspect missing information or terminology in the guide before adjusting ranking. If a tool reports a projection loss, find the concrete missing content and test the affected output. Report remaining failures with their command, diagnostic and location.

When the installed CLI exposes `docs review`, pass the baseline publication's directory and trusted inventory pin. Review `tasks` with the semantic changes and contract evidence before choosing an edit. Keep generated sections owned by their source. Use the returned snapshot as a precondition, reuse the available preview and apply operations, and rerun review against the same baseline after your edits. Inspect examples with `docs verify-examples` when execution is authorized. Build a new revision only within the authorized delivery scope.

## Prepare a deployment

Run `docs deploy --help` against the installed CLI to check the available targets. If it lists the staging command, build first and run `docs deploy static` or the matching platform target, then verify it with `docs deploy verify <target>`. Use `docs build --ssr` before staging Node and keep the server output private. Report the verified inventory SHA separately from a remote deployment.
