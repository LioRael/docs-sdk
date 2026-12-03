---
dimensions: { locale: en }
description: "Specify the change, its owner and an observable acceptance check."
---

# Working with agents

Give the agent a real reader task and a starting point. For example:

```text
New contributors cannot find the command for running the tests.
Add it to our existing contributor guide. Read the package scripts first.
Preserve the current route and navigation order. Build the site and
show me where the published page contains the command.
```

For an integration, identify the application that owns the route, its package manager and the files it already uses for documentation. Let the agent inspect the installed version and select the smallest public API that fits. A sample acceptance check might be “the existing settings screen can open the offline support section with the network disabled.”

A handoff should include changed sources, checks actually run and a route or document identity another person can open. When an API or edition is missing, ask for the gap and the version inspected.
