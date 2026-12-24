import { test as base } from "@playwright/test"
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises"
import { join, resolve } from "node:path"

// Each local authoring server loads project-specific ESM modules. A dedicated
// worker bounds their lifetime even when the whole suite runs with one worker.
// Only the dependency directory is shared. Each test owns a new project.
export const authoringTest = base.extend<{ root: string }, { projects: string }>({
  projects: [
    async ({}, use) => {
      await mkdir(".docs-sdk", { recursive: true })
      const projects = await mkdtemp(resolve(".docs-sdk/authoring-"))
      try {
        await symlink(resolve("node_modules"), join(projects, "node_modules"), "dir")
        await use(projects)
      } finally {
        await rm(projects, { recursive: true, force: true })
      }
    },
    { scope: "worker" },
  ],
  async root({ projects }, use) {
    const root = await mkdtemp(join(projects, "project-"))
    try {
      await use(root)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  },
})
