# Read or integrate a publication

1. Locate the consumer, read its dependency version from the installation, and confirm the Reader or Linker export map. Open the installed manual's SDK guides for identity, Reader, module publication and Linker. Use the standalone Reader for consumption and Core for compilation.
2. For a local publication, open the retained inventory revision and give the Reader a byte transport and digest function. For a software dependency with a documentation declaration, resolve the named export from the directory that imports the package. Use `docs context --package <name> --export <name> --from <consumer-dir>` if the installed CLI supports it. A configured MCP Context tool queries the publication and permissions bound to that server.
3. Pass the requested context. Inspect resolution before using the answer. Record the selected edition, revision, identity and source evidence. Surface unsupported, missing, mismatched and ambiguous results. Apply an explicit fallback when the caller allows a different edition.
4. For a producer change, compile the actual source, build the requested targets and check contracts and projection losses. For a dependency upgrade, inspect the baseline and candidate installations from separate directories. Review the resulting locks or export changes before updating a pin.
5. Verify the normal consumer entry against one successful read and one expected failure. Include the selected package version and inventory revision in the result.

Use the [Framework integration](integration.md) when the deliverable is a rendered article or an application-owned route.
