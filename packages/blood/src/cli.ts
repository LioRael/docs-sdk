#!/usr/bin/env node
import { parseArgs } from "node:util"
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { captureBlood } from "./capture.js"

function main() {
  const single = { type: "string" } as const
  const multiple = { ...single, multiple: true } as const
  const { values } = parseArgs({
    options: {
      help: { type: "boolean", short: "h" },
      cwd: single,
      compiler: single,
      stdlib: { type: "boolean" },
      signatures: single,
      out: single,
      "expect-version": single,
      "explicit-public-only": { type: "boolean" },
      namespace: multiple,
      "exclude-namespace": multiple,
      directory: multiple,
    },
  })
  if (values.help) {
    console.log(
      [
        "docs-blood [--cwd project] [--out snapshot.json]",
        "  --stdlib               Capture the installed Blood standard library",
        "  --signatures std.sig   Capture the standard library from a matching release index",
        "  --compiler blood       Compiler executable",
        "  --expect-version X     Require this Blood version",
        "  --namespace NAME       Include namespace and descendants (repeatable)",
        "  --exclude-namespace NAME  Exclude a namespace (repeatable)",
        "  --directory PATH       Include a workspace member (repeatable)",
        "  --explicit-public-only Require a pub modifier",
        "Without --out the snapshot is written to stdout.",
      ].join("\n"),
    )
    return
  }
  const snapshot = captureBlood({
    cwd: values.cwd,
    compiler: values.compiler,
    stdlib: values.stdlib,
    signatures: values.signatures,
    expectVersion: values["expect-version"],
    explicitPublicOnly: values["explicit-public-only"],
    directories: values.directory,
    namespaces: values.namespace,
    excludeNamespaces: values["exclude-namespace"],
  })
  if (snapshot.unresolved.length)
    console.error(
      snapshot.unresolved.length +
        " signatures without show records. See unresolved in the snapshot.",
    )
  const json = JSON.stringify(snapshot, null, 2) + "\n"
  if (!values.out) return process.stdout.write(json)
  const file = resolve(values.out)
  mkdirSync(dirname(file), { recursive: true })
  const temp = file + "." + process.pid + ".tmp"
  try {
    writeFileSync(temp, json, { flag: "wx" })
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}
try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
