import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { content } from "@docs-sdk-dev/core/content"
import {
  framework,
  frameworkValues,
  goal,
  goals,
  project,
  sdkGoal,
  siteGoal,
} from "../contexts/framework.context.ts"

type Product = keyof typeof goals
type Goal = (typeof goals)[Product][number]
type Host = (typeof frameworkValues)[number]
type Task = {
  title: string
  summary?: string
  scaffold?: string
  install: string
  run: string
  verify: string
}
type Copy = {
  tasks: Record<Exclude<Goal, "framework">, Task>
  hosts: Record<Host, Task>
  newProjects: Record<Product, string>
  guidance: Record<Product, string>
  manual: Record<Product, string>
  goals: Record<Goal, string>
  goalTitle: string
  taskTitle: string
  manualTitle: string
  setup: string
  useHostSelector: string
  frameworkShortcut: ReturnType<typeof content.paragraph>
  newProject: string
  existingProject: string
  inspect: string
  integrateSite: string
  skill: (name: string) => string
  agents: (name: string, guidance: string) => string
}

const english: Copy = {
  goals: {
    "site-static": "Site (static)",
    "site-ssr": "Site (SSR)",
    framework: "Framework",
    "sdk-read": "SDK (read)",
    "sdk-publish": "SDK (compile and publish)",
  },
  tasks: {
    "site-static": {
      title: "Publish one real guide with Docs Site.",
      summary: "Build HTML and Markdown for a static host.",
      install: "Use Node.js 22.12+ and the project's package manager.",
      run: "Write one real guide under content/. Use the existing navigation conventions. Run npm run check and npm run build from the Site project.",
      verify:
        "Open the guide's route from dist/site/, follow one heading link, and read the corresponding Markdown artifact. Report the route and commands.",
    },
    "site-ssr": {
      title: "Serve one real guide with Docs Site's request-time rendering.",
      summary: "Serve the public site and its matching renderer from Node.js.",
      install: "Use Node.js 22.12+ and confirm docs --help lists build --ssr and start.",
      run: "Write one real guide under content/. Run npm run check and docs build --ssr, then serve that revision with docs start using the project-local executable.",
      verify:
        "Fetch the guide with curl and confirm its heading and body are in the response HTML. Keep the matching dist/site and dist/server revisions together for deployment. Report the verified route.",
    },
    "sdk-read": {
      title: "Read one section from a real documentation publication.",
      summary: "Read a pinned artifact from a program without a UI or CLI.",
      install:
        "Check npm view @docs-sdk-dev/reader version before running npm install @docs-sdk-dev/reader. When the required release is unavailable, install the matching Reader tarball.",
      run: "Use openDocs for a pinned directory or openPackageDocs from @docs-sdk-dev/reader/node for a named package export. Resolve from the consuming package, verify the independent pin for a directory, and read the expected context and section. Follow https://docs-sdk.dev/sdk/reader/.",
      verify:
        "Run the program against the real inventory. Assert the resolved content and revision, then request a missing section and handle its status. Run the project's checks.",
    },
    "sdk-publish": {
      title: "Compile and publish one document from code.",
      summary: "Build a portable documentation artifact for a separate consumer.",
      install:
        "Install matching Core and Reader releases with npm install @docs-sdk-dev/core @docs-sdk-dev/reader when both versions are available. Otherwise install both packages from the same tarball bundle.",
      run: "Compile one Markdown document with createCompiler and an injected source reader. Build the semantic bundle and publish Markdown and semantic artifacts through the host. Preserve document identity and source revision. Start at https://docs-sdk.dev/sdk/publication/#compile-a-portable-publication and open the installed Core declarations.",
      verify:
        "Run the producer and open the generated inventory with Reader. Assert the expected identity, Markdown and evidence, then exercise a failed read. Report the commands and output directory.",
    },
  },
  hosts: {
    solid: {
      title: "Render a real article in a Solid 2 application.",
      scaffold:
        "Run npm create vite@latest handbook -- --template solid-ts. In handbook, use @solidjs/vite-plugin and align the generated project with the Solid 2 setup in https://docs-sdk.dev/framework/vite/.",
      install:
        "Use solid-js and @solidjs/web 2.x and the compatible peer versions. Install the adapter with npm install @docs-sdk-dev/solid @docs-sdk-dev/reader.",
      run: "Mount DocsProvider and render Document from @docs-sdk-dev/solid/document in a host-owned route. Keep the host's layout and sessions. Follow https://docs-sdk.dev/framework/rendering/#render-a-guide-on-the-server.",
      verify:
        "Run the host's type check and production build. Open the article and a heading URL in a browser, exercise a native Solid control, and check the response HTML when the host uses SSR.",
    },
    react: {
      title: "Render a real article in a React application.",
      scaffold:
        "Follow https://docs-sdk.dev/framework/hosts/ to run the source creator with --framework react and install matching tarballs.",
      install:
        "Use React 19. Check npm view @docs-sdk-dev/react version before installing @docs-sdk-dev/react. If the adapter is unavailable, use the matching tarball workflow in https://docs-sdk.dev/framework/hosts/.",
      run: "Load a compiled publication on the server. Render DocsPage from @docs-sdk-dev/react/server in a route your host owns. Import interactive parts from their client entries. Follow https://docs-sdk.dev/framework/hosts/.",
      verify:
        "Run the host type check and production build. Fetch the route and check that the article and heading anchors are in the response HTML. Exercise one native React control.",
    },
    next: {
      title: "Render a real article in Next.js App Router.",
      scaffold:
        "Follow https://docs-sdk.dev/framework/hosts/ to run the source creator with --framework next and install matching tarballs.",
      install:
        "Use Next.js 16 and React 19. Check npm view @docs-sdk-dev/next version and npm view @docs-sdk-dev/react version before installing @docs-sdk-dev/next and @docs-sdk-dev/react. Use the matching tarball workflow in https://docs-sdk.dev/framework/hosts/ for unavailable versions.",
      run: "Use createDocs and publicPublication from @docs-sdk-dev/next/server in App Router. Render the published article in a Server Component. Keep event handlers in a Client Component. Follow https://docs-sdk.dev/framework/hosts/.",
      verify:
        "Type-check, build and start the production host. Fetch the article and its heading link, and exercise one hydrated control in a browser.",
    },
  },
  newProjects: {
    site: "Run npm create docs-sdk@latest handbook, then cd handbook and npm install.",
    framework: "Scaffold the app in a new directory and follow that starter’s install steps.",
    sdk: "In a new directory run npm init -y.",
  },
  guidance: {
    site: "Follow the docs-site Skill and the manual for the installed release. Use docs.config.ts and content/ conventions. Run the Site check and build after changes.",
    framework:
      "Follow the docs-framework Skill. Use the host's native adapter and preserve its routing, layout, rendering and server/client boundaries. Run the host checks and build.",
    sdk: "Follow the docs-sdk Skill and inspect the installed manual and public types. Preserve semantic identity and provenance. Test produced artifacts and error outcomes.",
  },
  manual: {
    site: "Create a project with [Installation](/get-started/installation/), then choose a [deployment mode](/site/deploy/).",
    framework: "Install and render with [Choose a Web host](/framework/hosts/).",
    sdk: "Follow [Read a pinned publication](/sdk/reader/) or [Publish documentation](/sdk/publication/).",
  },
  goalTitle: "What are you building?",
  taskTitle: "Copy the task",
  manualTitle: "Set up manually",
  setup: "Use the existing lockfile's package manager. Use the commands below as npm equivalents.",
  useHostSelector: "For Framework, choose SolidJS, React or Next.js in the page header.",
  frameworkShortcut: content.paragraph([
    "This task uses SolidJS. For React or Next.js, open ",
    content.link("/framework/agent-quick-start/", "the Framework agent quick start"),
    ".",
  ]),
  newProject: "New project",
  existingProject: "Existing project",
  inspect:
    "Inspect the existing manifest and scripts. Preserve installed versions, routes and scripts. Work in the package that owns the docs.",
  integrateSite:
    "If the repository has no Docs Site project, run npm create docs-sdk@latest apps/handbook in an empty workspace directory and install it with the repository package manager.",
  skill: (name) =>
    `Run npx skills@latest add LioRael/docs-sdk --skill ${name}. Open the installed ${name}/SKILL.md in this session and follow the task reference for the installed version.`,
  agents: (name, guidance) =>
    `In the project (or owning workspace), create or update AGENTS.md. Preserve existing rules. Replace any previous ${name} block in place or append this block once:\n   <!-- ${name}:start -->\n   ${guidance}\n   <!-- ${name}:end -->`,
}

export function agentTaskTemplate(copy: Copy) {
  function prompt(selected: Goal, host: Host, existing: boolean) {
    const product =
      selected === "framework" ? "framework" : selected.startsWith("site-") ? "site" : "sdk"
    const task = selected === "framework" ? copy.hosts[host] : copy.tasks[selected]
    const name = `docs-${product}`
    const setup = existing ? copy.inspect : copy.newProjects[product]
    const extraSetup = existing ? (product === "site" ? copy.integrateSite : "") : task.scaffold

    return [
      task.title,
      "",
      ...[
        [setup, extraSetup, copy.setup, task.install].filter(Boolean).join(" "),
        copy.skill(name),
        copy.agents(name, copy.guidance[product]),
        task.run,
        task.verify,
      ].map((step, index) => `${index + 1}. ${step}`),
    ].join("\n")
  }

  return defineTemplate<{ product?: Product }>({
    sections: {
      goal: {
        title: copy.goalTitle,
        content: ({ data }) => {
          const product = data?.product
          if (product === "framework") return copy.useHostSelector
          const binding = product === "site" ? siteGoal : product === "sdk" ? sdkGoal : goal
          return content.tabs({
            bind: binding,
            items: ({ context }) =>
              context.options(binding).map((value) => ({
                value,
                label: copy.goals[value],
                content:
                  value === "framework"
                    ? copy.frameworkShortcut
                    : content.paragraph(copy.tasks[value].summary ?? ""),
              })),
          })
        },
      },
      task: {
        title: copy.taskTitle,
        content: ({ data }) =>
          content.tabs({
            bind: project,
            items: ({ context }) =>
              context.options(project).map((value) => {
                const existing = value === "Existing project"
                const product = data?.product
                const task =
                  product === "framework"
                    ? "framework"
                    : product === "site"
                      ? context.get(siteGoal)
                      : product === "sdk"
                        ? context.get(sdkGoal)
                        : context.get(goal)
                return {
                  value,
                  label: existing ? copy.existingProject : copy.newProject,
                  content: content.code(
                    prompt(
                      task,
                      task === "framework" && product === "framework"
                        ? context.get(framework)
                        : framework.default,
                      existing,
                    ),
                    "text",
                  ),
                }
              }),
          }),
      },
      manual: {
        title: copy.manualTitle,
        content: ({ data }) =>
          data?.product ? copy.manual[data.product] : Object.values(copy.manual).join("\n\n"),
      },
    },
  })
}

export default agentTaskTemplate(english)
