import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { promisify } from "node:util"
import { canonicalJson } from "@docs-sdk-dev/core"
import { digest, type Snapshot } from "@docs-sdk-dev/node/internal/project"
import {
  publicationHistory,
  publicationRecord,
  verifyLocalPublication,
  verifyPublicationInputs,
} from "@docs-sdk-dev/node/internal/publications"
import { ignoredInput, snapshotSelection } from "@docs-sdk-dev/node/internal/snapshot-inputs"

const run = promisify(execFile)

/** Match retained publication inputs to immutable Git blobs, without checking out or executing the base project. */
export async function gitBaseline(
  root: string,
  ref: string,
  current: Snapshot,
): Promise<{ commit?: string; reason?: string; against?: string; baselinePin?: string }> {
  const git = async (...args: string[]) =>
    (
      await run("git", ["--no-replace-objects", ...args], {
        cwd: root,
        encoding: "buffer",
        maxBuffer: 64 * 1024 * 1024,
      })
    ).stdout
  let commit: string
  try {
    commit = (await git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}"))
      .toString()
      .trim()
  } catch {
    return { reason: "Git could not resolve the requested base commit. Every entity is checked." }
  }
  const history = await publicationHistory(root)
  const unavailable = {
    commit,
    reason: "No unique retained publication matches the Git base inputs. Every entity is checked.",
  }
  if (
    !history.revisions.length ||
    current.environment ||
    [...current.files.values()].some((file) => file.git)
  )
    return unavailable

  const files: Record<string, string> = Object.create(null)
  try {
    const selection = await snapshotSelection(root)
    const tree = (await git("ls-tree", "-rz", commit, "--", ".")).toString("utf8")
    for (const entry of tree.split("\0").filter(Boolean)) {
      const tab = entry.indexOf("\t")
      const path = entry.slice(tab + 1)
      if (path.split("/").some(ignoredInput) || (selection && !selection.includes(path))) continue
      const [mode, type, oid] = entry.slice(0, tab).split(" ")
      if (type !== "blob" || !oid || !["100644", "100755"].includes(mode!)) return unavailable
      const file = current.files.get(path)
      const bytes = file?.bytes?.()
      const same =
        bytes &&
        createHash(oid.length === 40 ? "sha1" : "sha256")
          .update("blob " + bytes.length + "\0")
          .update(bytes)
          .digest("hex") === oid
      files[path] = same ? file!.revision : digest(await git("cat-file", "blob", oid))
    }
  } catch {
    return {
      commit,
      reason: "Git base inputs could not be read completely. Every entity is checked.",
    }
  }
  if (files["docs.inputs.json"] !== current.files.get("docs.inputs.json")?.revision)
    return unavailable
  const expected = canonicalJson(files)
  const records = []
  for (const revision of history.revisions) {
    const record = await publicationRecord(root, revision)
    if (record && canonicalJson(record.files) === expected) records.push(record)
  }
  if (records.length !== 1) return unavailable
  const record = records[0]!
  const against = "dist/revisions/" + record.buildRevision
  const verified = await verifyLocalPublication(join(root, against), record.inventoryRevision)
  verifyPublicationInputs(record, verified.snapshot)
  if (verified.snapshot?.environmentRevision) return unavailable
  return { commit, against, baselinePin: record.inventoryRevision }
}
