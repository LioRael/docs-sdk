---
dimensions: { locale: en }
description: "Ask an agent to read and verify a section from an exact publication or installed package export."
---

# SDK agent quick start

Use this prompt for a tool or application that consumes docs without rendering the official site.

```text
Read the installation section for this project's installed dependency. Resolve
the dependency from the consuming package and record its software version.
Read the matching docs-sdk Skill and the installed Reader's public exports.
Use the package's named documentation export when available. If a revision is
provided, open that pin and verify the inventory and artifact bytes.

Return the selected identity or export, requested context, resolved revision and
source evidence. Handle a missing section and an unsupported context explicitly.
Run a small read against the actual installed package or publication, and keep
the transport and authorization in the host.
```

Use [the pinned Reader guide](/sdk/reader/) for a directory or hosted inventory and [Linker](/sdk/linker/) for a multi-package integration. Use [Context and Check](/agent/documentation/#connect-an-agent-client) when the agent needs to query or verify a project publication. The MCP tools use the configured publication and permissions.
