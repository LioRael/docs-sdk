import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { createCompiler, documentMarkdown } from "@docs-sdk-dev/core"
import {
  bloodReference,
  extractBlood,
  bloodEntities,
  bloodAnchors,
  parseStandardLibrary,
} from "@docs-sdk-dev/blood"
import { captureBlood } from "@docs-sdk-dev/blood/capture"
import { readCollection } from "./fixtures/read-collection.ts"

const readText = (text: string) => async () => ({ text, revision: "abc" })
const fn = {
  name: "pkg.net.send",
  kind: "fn",
  file: "pkg/net/lib.blood",
  sig: "pub fn send()",
  visibility: "pub",
}
const map = (...sigs: unknown[]) => readText(JSON.stringify({ sigs, skipped: 0 }))

test("Blood workspace selections match path and namespace segments, preserve unqualified projects and remove private or test records", async () => {
  const read = map(
    fn,
    { ...fn, name: "pkg.net.local", sig: "fn local()" },
    { ...fn, name: "pkg.network.other", file: "pkg/network/main.blood" },
    { ...fn, name: "pkg.net.internal.debug" },
    { ...fn, visibility: "priv" },
    { ...fn, kind: "impl" },
    { ...fn, file: "pkg/net/lib_tests.blood" },
  )
  const options = {
    namespaces: ["pkg.net"],
    excludeNamespaces: ["pkg.net.internal"],
    explicitPublicOnly: true,
  }
  const [group] = await extractBlood(read, "map.json", options)
  assert.deepEqual(
    group.symbols.map((s) => s.name),
    ["pkg.net.send"],
  )
  const files = await extractBlood(read, "map.json", { directories: ["pkg/net/"], groupBy: "file" })
  assert.deepEqual(
    files.map((f) => f.name),
    ["pkg/net/lib"],
  )
  assert.equal(files[0].symbols.length, 3)
  assert.equal((await extractBlood(map({ ...fn, name: "main" }), "app.json"))[0].name, "root")
})

test("Blood refuses missing, ambiguous, untrusted or incomplete inputs", async () => {
  for (const [read, message] of [
    [map(fn, fn), /Duplicate/],
    [map(), /No public/],
    [map({ ...fn, file: "..\\outside.blood" }), /relative/],
    [map({ ...fn, visibility: undefined }), /visibility/],
    [readText('{"ok":false,"message":"missing dependency"}'), /missing dependency/],
    [readText('{"skipped":1,"sigs":[]}'), /skipped/],
    [readText("{"), /JSON/],
  ] as const)
    await assert.rejects(extractBlood(read, "map.json"), message)
  assert.throws(() => parseStandardLibrary("fn std.ok()\nunknown std.bad"), /line 2/)
})

test("Blood release indexes preserve qualified signatures, multiple modifiers, private field boundaries and provenance", async () => {
  const read = readText(
    [
      "# Public definitions",
      "fn bind.outside()",
      "impl Trait for std.Type",
      "shareable extern service std.os.Argv",
      "fn std.os.Argv.get(i: u64) -> Option<str>",
      "linear struct std.os.Fd { priv handle: i32 }",
    ].join("\n"),
  )
  const [module] = await extractBlood(read, "std.sig")
  assert.equal(module.name, "std.os")
  assert.equal(module.symbols.length, 3)
  const entities = bloodEntities(module, { scope: "lib" })
  assert.equal(entities[0].relations?.[1].target, "symbol:lib/std.os.Argv.get")
  assert.deepEqual(entities[2].provenance?.[0].range, { start: 5, end: 5 })
  assert.doesNotMatch(JSON.stringify(entities), /handle/)
  await assert.rejects(extractBlood(read, "std.sig", { groupBy: "file" }), /source paths/)
})

test("Blood reference renders safe comments, stable fragment links and distinct anchors", async () => {
  const sigs = [
    {
      ...fn,
      name: "std.text.trim_view",
      doc: "See [[std.text.trim]].\n\n## title\n<script>alert(1)</script> [link](invalid)",
    },
    { ...fn, name: "std.text.trim" },
    { ...fn, name: "std.text.Trim" },
  ]
  const read = map(...sigs)
  const [module] = await extractBlood(read, "api.json")
  const anchors = bloodAnchors(module)
  assert.equal(anchors.get("std.text.trim_view"), "api-text-trim_view")
  assert.equal(new Set(anchors.values()).size, 3)
  const collection = bloodReference({ scope: "std", id: "library", input: "api.json" })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    { definitionRevision: "test" },
  )
  const md = documentMarkdown(docs[0])
  assert.match(md, /## std\.text\.trim_view/)
  assert.match(md, /\]\(#api-text-trim-2\)/)
  assert.doesNotMatch(md, /^## title|(?<!\\)<script>|\[link\]\(invalid\)/m)
})

test(
  "Blood capture reads owner operations and filters private fields returned by show",
  { skip: process.platform === "win32" },
  async (t) => {
    const cwd = await mkdtemp(join(tmpdir(), "docs-blood-test-"))
    t.after(() => rm(cwd, { recursive: true, force: true }))
    const compiler = join(cwd, "blood")
    await writeFile(
      compiler,
      `#!/usr/bin/env node
const [cmd,...args]=process.argv.slice(2)
const rows=[
  {name:"pkg.Version",sig:"pub struct Version",kind:"struct"},
  {name:"pkg.Judge",sig:"pub trait Judge",kind:"trait"}
].map(row=>({...row,visibility:"pub",file:"lib.blood"}))
if(cmd==="--version") console.log("blood 0.0.25 (test)")
else if(cmd==="map") {
  if(args.join(" ")!=="--json --sig --docs") process.exit(2)
  console.log(JSON.stringify({sigs:rows}))
} else if(cmd==="show"){
  const names=args.filter(arg=>!arg.startsWith("--"))
  const items=names.map(name=>({
    name,file:"lib.blood",doc:"Full docs",sig:"fn pkg.Judge.run()",
    text:name.endsWith("Judge")?"pub trait Judge { fn run(); }":"pub struct Version { priv raw: str, pub major: u64 }",
    member_docs:name.endsWith("Version")?[{name:"raw",ty:"str",doc:"hidden"},{name:"major",ty:"u64"}]:[],
  }))
  console.log(JSON.stringify(items.length===1?items[0]:{items}))
}
`,
      { mode: 0o755 },
    )
    assert.throws(() => captureBlood({ cwd, compiler, expectVersion: "0.0.23" }), /Expected Blood/)
    const snapshot = captureBlood({ cwd, compiler, explicitPublicOnly: true })
    assert.equal(snapshot.compiler, "0.0.25")
    assert.deepEqual(
      snapshot.sigs.map((s) => s.name),
      ["pkg.Judge", "pkg.Judge.run", "pkg.Version"],
    )
    assert.deepEqual(snapshot.sigs[2].members, [{ name: "major", ty: "u64" }])
    assert.doesNotMatch(JSON.stringify(snapshot), /raw|hidden/)
    const [group] = await extractBlood(readText(JSON.stringify(snapshot)), "snapshot.json", {
      explicitPublicOnly: true,
    })
    assert.equal(group.symbols.length, 3)
  },
)

test(
  "Blood installed standard library uses its own release index and keeps unresolved signatures",
  { skip: process.platform === "win32" },
  async (t) => {
    const cwd = await mkdtemp(join(tmpdir(), "docs-blood-index-"))
    t.after(() => rm(cwd, { recursive: true, force: true }))
    const compiler = join(cwd, "blood")
    const skill = join(cwd, "share", "skill")
    await mkdir(skill, { recursive: true })
    await writeFile(
      join(skill, "std.sig"),
      "fn std.text.trim(s: str) -> str\nfn std.text.missing()",
    )
    await writeFile(
      compiler,
      `#!/usr/bin/env node
const [cmd,...args]=process.argv.slice(2)
if(cmd==="--version")console.log("blood 0.0.25")
else if(cmd==="show" && args.includes("--docs")){
  console.log(JSON.stringify({ok:false,items:[{name:"std.text.trim",file:"std/text.blood",doc:"Trim."}],missing:["std.text.missing"]}))
  process.exitCode=1
} else process.exitCode=2
`,
      { mode: 0o755 },
    )
    const snapshot = captureBlood({ cwd, compiler, stdlib: true, expectVersion: "0.0.25" })
    assert.deepEqual(snapshot.unresolved, ["std.text.missing"])
    assert.equal(snapshot.sigs[0].sig, "fn std.text.missing()")
    assert.equal(snapshot.sigs[1].doc, "Trim.")
    assert.equal(snapshot.sigs[1].sig, "fn std.text.trim(s: str) -> str")
  },
)
