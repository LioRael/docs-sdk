import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { expect, test } from "@playwright/test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { servePreview } from "../packages/cli/src/dev.ts"
import { createDevBuilder } from "../packages/site/src/dev-builder.ts"

test("one component handbook discovers, publishes, traces and maintains its edition-specific Button contract", async ({
  page,
}) => {
  test.setTimeout(180_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/component-handbook-"))
  let server: Awaited<ReturnType<typeof servePreview>> | undefined
  const file = (name: string) => join(root, name)
  const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
  try {
    await cp("tests/fixtures/component-handbook", root, { recursive: true })
    await symlink(resolve("node_modules"), file("node_modules"))
    // Capture the package's real shipped sources. Keep independent editions so changing v2 cannot change v1.
    for (const version of ["v1", "v2"]) {
      const directory = file("library/" + version)
      await mkdir(directory, { recursive: true })
      for (const part of ["button", "dialog", "select", "use-primitive", "dialog-parts"]) {
        await cp(
          resolve("node_modules/@ui-sdk/solid/dist/" + part + ".d.ts"),
          join(directory, part + ".d.ts"),
        )
      }
      await writeFile(
        join(directory, "index.ts"),
        ["Button", "Dialog", "Select"]
          .map((name) => "export {" + name + '} from "./' + name.toLowerCase() + '.js"')
          .join("\n"),
      )
    }
    type Findings = { findings: { contract: string; entity: string }[] }
    async function command<T>(name: string, ...args: string[]): Promise<T> {
      const response = await execute(root, parseCommand(name, args)!)
      assert.equal(response.status, "ok", JSON.stringify(response.diagnostics))
      return response.result as T
    }
    const build = createDevBuilder(root)
    async function rebuild() {
      const { event } = await build()
      if (event.type !== "built") throw Error(event.message)
      return event
    }
    async function publication() {
      const directory = await realpath(file("dist/site"))
      const inventory = await readFile(join(directory, "artifacts.json"))
      const pinned = await openPinnedReader(sha256(inventory), {
        sha256,
        readBytes: (path) => readFile(join(directory, path)),
      })
      return {
        ...pinned,
        inventory,
        directory,
        facts: createSemanticLoader(pinned.manifest.semantic!, pinned.readText),
      }
    }
    const cold = await rebuild()
    assert.equal(cold.documents, 10)
    assert.equal(cold.compiledExamples, 2)
    const initial = await publication()
    const current = { version: "v2", framework: "solid" }
    const previous = { version: "v1", framework: "solid" }
    const prop = "prop:ui/button#onClick"
    const pageFor = (id: string) =>
      initial.manifest.documents.find(
        (d) => d.identity.id === id && d.identity.dimensions.version === "v2",
      )!
    for (const id of ["button", "dialog", "select"])
      assert.equal((await initial.facts.resolve("component:ui/" + id, current)).status, "exact")
    const initialProp = await initial.facts.resolve(prop, current)
    assert.ok(
      initialProp.status === "exact" &&
        initialProp.value.provenance.some(
          (p) => p.source === "library/v2/button.d.ts" && p.range && p.revision,
        ),
    )
    assert.equal(
      (await initial.facts.resolve(prop, { ...current, framework: "react" })).status,
      "unsupported-context",
    )
    const trace = await initial.facts.trace(prop, current)
    assert.ok(
      trace.status === "exact" &&
        trace.value.some((s) => s.entity === "symbol:library/v2/button.d.ts#Button"),
    )
    const usages = await initial.facts.relations(prop, { direction: "in", context: current })
    assert.ok(usages.some((r) => r.source === "section:ui/button#examples"))
    const dependencies = await initial.facts.relations("section:ui/button#examples", {
      context: current,
      type: "derivedFrom",
    })
    for (const framework of ["solid", "react"]) {
      const example = "example:" + framework + "-button"
      assert.ok(
        dependencies.some((r) => r.target === example),
        example,
      )
      const resolved = await initial.facts.resolve(example, current)
      assert.ok(
        resolved.status === "exact" &&
          resolved.value.provenance.some((p) => p.source === "site/" + framework + ".tsx"),
      )
    }
    const body = async (id: string) => (await initial.reader.read(pageFor(id).identity))!.markdown
    assert.match(await body("dialog"), /request confirmation/)
    assert.match(await body("select"), /Escape to dismiss/)
    assert.deepEqual(
      initial.manifest.documents
        .filter((d) => d.identity.scope === "guide")
        .map((d) => d.identity.dimensions.locale)
        .sort(),
      ["en", "zh"],
    )
    assert.equal((await initial.facts.resolve("api:api/listComponents", {})).status, "exact")
    assert.equal((await initial.facts.resolve("release:releases/100", {})).status, "exact")
    assert.match(
      (await initial.reader.read({ scope: "api", id: "list-components" }))!.markdown,
      /Registered components/,
    )
    assert.match(
      (await initial.reader.read({ scope: "releases", id: "100" }))!.markdown,
      /registry endpoint/,
    )
    server = await servePreview(root, { port: 0 })
    await page.goto(new URL(pageFor("button").route, server.url).href)
    await expect(page.getByRole("heading", { name: "Props", exact: true })).toBeVisible()
    for (const framework of ["Solid", "React"]) {
      const title = framework + " count 0"
      await expect(
        page.getByText(
          "Activate the " + framework.toLowerCase() + " button to increment the count.",
        ),
      ).toHaveCount(0)
      await page
        .locator("[data-docs-example-frame]")
        .filter({ hasText: title })
        .scrollIntoViewIfNeeded()
      const demo = page.getByRole("button", { name: title })
      await demo.click()
      await expect(page.getByRole("button", { name: framework + " count 1" })).toBeVisible()
    }
    const verified = await command<Findings>("check")
    assert.ok(
      !verified.findings.some(
        (finding: { contract: string; entity: string }) =>
          finding.contract === "api-documented" ||
          finding.contract === "button-action-optional" ||
          (finding.contract === "component-has-example" &&
            finding.entity.startsWith("component:ui/button")),
      ),
    )
    const original = await readFile(file("library/v2/button.d.ts"), "utf8")
    assert.ok(original.includes("onClick?:"))
    await writeFile(file("library/v2/button.d.ts"), original.replace("onClick?:", "onClick:"))
    const impact = await command<{
      entities: { prop: { variant: string; change: string; causes: string[] }[] }
    }>("impact")
    assert.deepEqual(impact.entities.prop, [
      {
        variant: prop + "@framework=solid,version=v2",
        change: "modified",
        causes: ["library/v2/button.d.ts"],
      },
    ])
    const checked = await command<Findings>("check", "--changed")
    assert.ok(
      checked.findings.some(
        (f: { contract: string; entity: string }) =>
          f.contract === "button-action-optional" &&
          f.entity === prop + "@framework=solid,version=v2",
      ),
      JSON.stringify(checked.findings),
    )
    const changed = await rebuild()
    assert.ok(changed.entities!.reused > 0 && changed.entities!.compiled > 0)
    assert.ok(changed.projections!.reused > 0)
    assert.equal(changed.projections!.compiled, 1)
    assert.equal(changed.compiledExamples, 0)
    const revised = await publication()
    for (const [context, required] of [
      [current, true],
      [previous, false],
    ] as const) {
      const result = await revised.facts.resolve(prop, context)
      assert.ok(
        result.status === "exact" &&
          (result.value.data as { required: boolean }).required === required,
      )
    }
    for (const stable of ["dialog", "select"]) {
      const document = pageFor(stable)
      assert.deepEqual(
        await readFile(join(revised.directory, document.markdown)),
        await readFile(join(initial.directory, document.markdown)),
      )
    }
    await command("build")
    assert.deepEqual((await publication()).inventory, revised.inventory)
    const evaluation = await command<{
      status: string
      questions: unknown[]
      recall: number
      mrr: number
    }>("eval")
    assert.equal(evaluation.status, "pass")
    console.log(
      JSON.stringify({
        documents: cold.documents,
        changedEntities: changed.entities,
        changedProjections: changed.projections,
        compiledExamples: changed.compiledExamples,
        questions: evaluation.questions.length,
        recall: evaluation.recall,
        mrr: evaluation.mrr,
      }),
    )
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
