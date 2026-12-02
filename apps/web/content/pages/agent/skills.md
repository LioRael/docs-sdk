---
description: "Use the workflow that matches the packages installed in your project."
---

# Install the Docs SDK skill

The official skill helps a coding agent choose a layer, locate the relevant guide and verify its work. From a project with the Docs SDK CLI installed, open `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md`. If dependencies are hoisted, look in the workspace's node_modules. The directory next to that file contains the references for that release.

For an agent that discovers project skills under `.agents/skills`, copy the **whole skill directory** there. From the directory containing the installation:

```sh
mkdir -p .agents/skills
cp -R node_modules/@docs-sdk-dev/cli/skills/docs-sdk .agents/skills/
```

For other clients, use their project skill directory or point the agent directly at the installed file. Preserve the project's own instructions when adding the path to `AGENTS.md`. Reload the client and ask it to identify the skill and the SDK version it will use.

Before the first install, the [official skill source](https://github.com/LioRael/docs-sdk/tree/main/skills/docs-sdk) is accessible from the repository. Switch to the installed copy once the project has dependencies. After upgrading, refresh any copied directory and check the matching [local guides](/agent/documentation/).
