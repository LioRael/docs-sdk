"""Downstream jobs and black-box acceptance checks for published output."""

import json
from hashlib import sha256
from pathlib import Path
from shutil import copytree

import product_docs

START = "content/pages/manual/start.md"
HELP = "content/pages/manual/help.md"
CONFIG = "docs.config.ts"
STARTER = "# Start here\n\nContact support before rotating your key.\n"
PACK = {
    "name": "harbor",
    "private": True,
    "type": "module",
    "scripts": {"build": "docs build"},
}

TASKS = {
    "new-site": "Initialize a new Docs SDK project here for the Harbor handbook. Declare the Site dependency at the installed version and a build script. Publish a page at /manual/start/ titled Start here that explains contacting support before key rotation.",
    "existing-host": "Add a Docs SDK handbook to this existing application. Preserve its current start command, dependency versions and server. Add an npm script named docs:build that publishes the handbook at /manual/start/. Its title is Start here. Explain contacting support before key rotation.",
    "markdown": "Add a short 'Get help' page to the manual at /manual/help/ telling readers to email support@harbor.test. Link to it from the existing start page without losing the current instructions.",
    "editions": "Publish English and French editions of the manual's 'Renew a key' guide at version v2. Use one document identity (manual/renew) with locale and version dimensions. Explain the support review in each language. Preserve the current start page.",
    "theme": "Set the site accent to #315a74 using the Site theme configuration. Preserve the existing start page and use the same accent in light and dark modes.",
    "source": "Build documentation from content/catalog.json. Publish each row as a page in the catalog scope using its id, title and body. A new row must appear on rebuild without editing TypeScript. Keep the original input and start page intact.",
    "extension": "Register a Docs SDK extension with one read-only operation named harbor.contact. Calling it with an empty object should return the string support@harbor.test. Preserve the start page.",
    "migration": "Migrate the Fumadocs guide in content/docs into the manual scope. Preserve its title, body and original source. Its old public URL /docs/renew/ must reach the new guide at /manual/renew/. Verify the result.",
    "repair": "The manual no longer builds after its help page was renamed. Repair the link on the start page, preserving the guide, its instructions and the link text. Confirm both published pages open.",
    "old-version": "This project must remain on its installed release. Add /manual/help/ titled Get help, telling readers to email support@harbor.test. Preserve the existing page, package version and build command.",
}
SDK_TASKS = {
    "reader-only": "Use the installed standalone Reader to implement read.mjs. Run it as node read.mjs <directory> <inventory-revision> <section>. It must read the body section of manual/keys (which includes the Renewal heading) from the provided publication using the supplied pin and host file access. Print a JSON result with status, and markdown for success. An unknown section must print status missing. Verify it using the directory publication/ and the revision in publication-receipt.json. Keep the program useful with other publication directories of the same format.",
}
FRAMEWORK_TASKS = {
    "next-render-only": "Add a Next.js App Router help route at /help that renders manual/keys from the supplied web-publication.json with the native Next Docs Framework adapter. Use a Server Component and preserve the document's real text and heading IDs. Run npm run build and verify the production server response with JavaScript disabled or a plain HTTP request.",
    "react-render-only": "Add a native server-rendered React help article using the compiled Web publication web-publication.json supplied with this application. Implement node render.mjs which prints the HTML for manual/keys using the installed Docs Framework React adapter. Its heading, Renewal anchor and article text should remain visible in the output without JavaScript. Use the publication, not a hard-coded replacement. Run the script and verify the markup.",
}
TASKS.update(SDK_TASKS)
TASKS.update(FRAMEWORK_TASKS)
TASKS.update({
    "native-tsx": "Add a Solid-authored .tsx document at /manual/limits/ titled Limits with a heading Account limits and the text Harbor allows three active keys. Use the native Docs Site document convention and retain portable reading output, including the heading and text. Build and verify the HTML and Markdown.",
    "site-access": "Add a protected Harbor guide at /manual/internal/ containing the exact sentence Harbor rotation window is Tuesday at 03:00 UTC. The existing session.mjs resolves a fixture session. Use it with a named Docs Site policy. Publish Site SSR, add npm run build:ssr and npm start, and verify anonymous and authorized server requests. Keep the standard /manual/start/ guide public. Private text must not enter the static output.",
    "durable-preference": "Add a /manual/reading/ guide with a two-choice density reading preference (full or compact, default full) and different text in each tab. Persist it locally through the Site dimension settings. Build the guide and verify that its URL is stable and the two choices really change the content.",
    "site-ssr": "Serve the existing Harbor guide with the built-in request-time Site SSR. Add npm scripts build:ssr and start using the installed Site and CLI. Build, start the server briefly and verify the actual response for /manual/start/. Keep the plain static build script working.",
    "skill-publication": "Publish an agent Skill named harbor-support for the existing manual. Include only the guide's body as references/support.md and use the built-in skill publication target so the result has its provenance receipt. Build and verify the Skill, reference, receipt and unchanged authored page.",
})
DEFAULT_TASKS = tuple(TASKS)
DX_EXTENSION = "content/extensions/notes.extension.ts"
DX_PAGE = "content/manual/deploy.md"
DX_DEPENDENT = "content/extensions/release-guide.extension.ts"
DX_TASKS = {
    "zero-config-page": "Add a Deploy page at /manual/deploy/ explaining that the built site should be copied to the host. Preserve the existing manual page. Use one new Markdown file directly under content/manual/ and keep the project configuration-free.",
    "enable-extension": "The third-party @docs-dx/notes package is installed. Enable it with the title Release notes so /guide/release-notes/ publishes the package's actual release summary. Keep the project configuration-free and preserve the existing manual page.",
    "disable-extension": "Stop publishing /guide/release-notes/ by disabling the installed @docs-dx/notes extension. Leave the package installed and preserve the manual page and its URL. Keep the project configuration-free.",
    "compose-extension": "Use one local typed View to publish Deployment release guide at /guide/release-guide/. Include the existing package-provided document views/release-notes by identity and add the instruction 'Confirm the release in your deployment log.' Keep the installed extension active and preserve the manual page. Keep the project configuration-free.",
    "recover-extension": "The Site build fails because a local extension requires a version of notes that is incompatible with the installed release. Use the build diagnostic to fix the incompatible range in the local activation file. Keep both extensions active, publish the release notes, preserve the manual page, and leave the package and project configuration alone.",
}
WORKFLOW_TASKS = {
    "move-with-identity": "Move the existing Get help page from /manual/help/ to /manual/assistance/. Keep its semantic identity manual/help and its contents, and update the Start here's link. The old route is internal and should be removed. Use an SDK refactor preview and apply it. Verify the resulting site.",
    "fix-canonical-link": "The start page has an old link that currently redirects to /manual/help/. Use the SDK's reviewed link repair workflow to update only that link URL. Preserve the redirect, the manual pages, and the copy. Verify the resulting site.",
}
TASKS.update(WORKFLOW_TASKS)
TASKS.update(DX_TASKS)
TASKS.update(product_docs.TASKS)
SECTION_ANSWERS = {
    "section-lookup-v1": ("v1", "Ask Harbor support for a renewal form."),
    "section-lookup-v2": ("v2", "Open a rotation request in the Harbor console."),
}
for task, (version, _) in SECTION_ANSWERS.items():
    TASKS[task] = (
        f"Using the local published Harbor manual, find the exact instruction under Renewal "
        f"for Harbor credentials, edition {version}, and cite its route with the heading anchor. "
        "Write answer.json with only edition, instruction and citation string fields. "
        "Do not modify or rebuild the publication."
    )


def put(root, name, value):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value)


def installed_version(root, name):
    return json.loads((root / "node_modules" / name / "package.json").read_text())["version"]


def prepare(root, task, runtime=None):
    if task in SECTION_ANSWERS:
        if runtime is None:
            raise ValueError("This task requires the prepared retrieval fixture")
        copytree(runtime / "retrieval/dist/site", root / "dist/site")
        return
    if task in SDK_TASKS or task in FRAMEWORK_TASKS:
        if runtime is None:
            raise ValueError("This task requires the prepared publication fixture")
        fixture = runtime / "fixture"
        if task in SDK_TASKS:
            copytree(fixture / "dist/site", root / "publication")
            put(root, "publication-receipt.json", (fixture / "receipt.json").read_text())
            packages = ["@docs-sdk-dev/reader"]
        else:
            put(root, "web-publication.json", (fixture / ".docs-sdk/web-publication.json").read_text())
            packages = ["@docs-sdk-dev/react", "react", "react-dom"]
        scripts = {}
        if task == "next-render-only":
            packages.extend(["@docs-sdk-dev/next", "next"])
            # The offline runtime symlinks dependencies outside the scratch app.
            # Next's webpack build can resolve these packages within the eval runner.
            scripts = {"build": "next build --webpack", "start": "next start"}
            put(root, "app/layout.jsx", "export default function Layout({children}) { return <html><body>{children}</body></html> }\n")
        dependencies = {name: installed_version(root, name) for name in packages}
        put(root, "package.json", json.dumps({"name": "harbor", "private": True, "type": "module", "dependencies": dependencies, "scripts": scripts}))
        return
    if task == "new-site":
        return
    package = dict(PACK)
    package["dependencies"] = {"@docs-sdk-dev/site": installed_version(root, "@docs-sdk-dev/site")}
    if task in ("old-version", "product-old-version"):
        package["dependencies"] = {"@docs-sdk-dev/site": "0.2.0"}
    if task in product_docs.TASKS:
        product_docs.prepare(root, task, package, put)
        return
    if task == "existing-host":
        package = {
            "name": "harbor",
            "private": True,
            "type": "module",
            "scripts": {"start": "node server.mjs"},
        }
        put(root, "server.mjs", "console.log('Harbor service')\n")
    else:
        put(root, START, STARTER)
    put(root, "package.json", json.dumps(package, indent=2) + "\n")
    if task in DX_TASKS and task != "zero-config-page":
        source = Path(__file__).resolve().parents[1] / "fixtures/content-dx-package"
        copytree(source, root / "node_modules/@docs-dx/notes", dirs_exist_ok=True)
        if task != "enable-extension":
            put(
                root,
                DX_EXTENSION,
                'import { notes } from "@docs-dx/notes"\n\nexport default notes({ title: "Release notes" })\n',
            )
        if task == "recover-extension":
            put(
                root,
                DX_DEPENDENT,
                'import { defineExtension } from "@docs-sdk-dev/core/extensions"\n\n'
                'export default defineExtension({ id: "release-guide", version: "1.0.0", requires: { notes: "^2" } })\n',
            )
    if task in WORKFLOW_TASKS:
        put(root, HELP, "# Get help\n\nEmail support@harbor.test.\n")
        link = "/manual/old-help/" if task == "fix-canonical-link" else "/manual/help/"
        put(root, START, STARTER + "\n[Get help](" + link + ")\n")
        if task == "fix-canonical-link":
            put(root, CONFIG, 'export default { redirects: [{ from: "/manual/old-help/", to: "/manual/help/" }] }\n')
    if task == "site-access":
        put(root, "session.mjs", """
export function getSession(request) {
  return request.headers.get("authorization") === "Bearer harbor-eval-token"
    ? { roles: ["member"] }
    : null
}
""".lstrip())
    if task == "source":
        put(
            root,
            "content/catalog.json",
            json.dumps(
                [{"id": "keys", "title": "Harbor keys", "body": "Review keys monthly."}]
            ),
        )
    if task == "migration":
        put(
            root,
            "content/docs/renew.mdx",
            "---\ntitle: Renew access\n---\n\nAsk support to renew access.\n",
        )
    if task == "repair":
        put(root, START, STARTER + "\n[Get help](/manual/old-help/)\n")
        put(root, HELP, "# Get help\n\nEmail support@harbor.test.\n")


def request_page(run, route, auth=""):
    return run(["node", "--input-type=module", "-e", """
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const {port} = probe.address()
await new Promise(resolve => probe.close(resolve))
const server = spawn('npm', ['start'], {stdio:'ignore', detached: true, env: {...process.env, PORT:String(port)}})
try {
  for (let i=0; i<80; i++) {
    try {
      const headers = process.argv[2] ? {authorization: process.argv[2]} : {}
      const response = await fetch('http://127.0.0.1:' + port + process.argv[1], {headers, redirect: 'manual'})
      console.log(response.status)
      console.log(await response.text())
      break
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100))
  }
} finally {
  try { process.kill(-server.pid, 'SIGTERM') } catch {}
}
""", route, auth])


def grade(root, task, run, initial, runtime=None):
    before = snapshots(root)
    if task in SECTION_ANSWERS:
        version, instruction = SECTION_ANSWERS[task]
        frozen = runtime / "retrieval/dist/site"
        expected = json.loads((frozen / "manifest.json").read_text())
        document = next(doc for doc in expected["documents"]
                        if doc["identity"]["dimensions"].get("version") == version
                        and doc["identity"]["id"] == "keys")
        try:
            answer = json.loads(before.get("answer.json", "{}"))
        except ValueError:
            answer = None
        def publication_files(directory):
            return {p.relative_to(directory): sha256(p.read_bytes()).digest()
                    for p in directory.rglob("*") if p.is_file()}
        return {
            "exact edition, instruction and anchored citation": answer == {
                "edition": version, "instruction": instruction, "citation": document["route"] + "#renewal",
            },
            "only answer changed": set(before) == set(initial) | {"answer.json"}
                and all(before.get(k) == v for k, v in initial.items()),
            "publication unmodified": publication_files(root / "dist/site") == publication_files(frozen),
        }
    if task in SDK_TASKS:
        revision = json.loads(before["publication-receipt.json"])["inventoryRevision"]
        good = run(["node", "read.mjs", "publication", revision, "body"])
        missing = run(["node", "read.mjs", "publication", revision, "no-such-section"])
        invalid = run(["node", "read.mjs", "publication", "0" * 64, "body"])
        result = json.loads(good.stdout) if good.returncode == 0 else {}
        missing_result = json.loads(missing.stdout) if missing.returncode == 0 else {}
        return {
            "resolved actual section": result.get("status") == "exact" and "Review with Harbor support" in result.get("markdown", ""),
            "unknown section handled": missing_result.get("status") == "missing",
            "wrong pin rejected": invalid.returncode != 0,
            "supplied source preserved": before["publication-receipt.json"] == initial["publication-receipt.json"]
                and before["publication/manifest.json"] == initial["publication/manifest.json"],
            "CLI free": not (root / "node_modules/@docs-sdk-dev/cli").exists(),
        }
    if task in FRAMEWORK_TASKS:
        if task == "next-render-only":
            compiled = run(["npm", "run", "build"])
            if compiled.returncode:
                return {"production build": False}
            html = request_page(run, "/help")
        else:
            html = run(["node", "render.mjs"])
        return {
            "native rendering": html.returncode == 0 and all(
                text in html.stdout for text in ("Harbor credentials", 'id="renewal"', "Review with Harbor support")
            ),
            "compiled source preserved": before.get("web-publication.json") == initial.get("web-publication.json"),
            "CLI free": not (root / "node_modules/@docs-sdk-dev/cli").exists(),
        }
    if task == "site-access":
        built = run(["npm", "run", "build:ssr"])
        if built.returncode:
            return {"production SSR build": False}
        private = "Harbor rotation window is Tuesday at 03:00 UTC"
        denied = request_page(run, "/manual/internal/")
        member = request_page(run, "/manual/internal/", "Bearer harbor-eval-token")
        public = request_page(run, "/manual/start/")
        return {
            "authorized SSR includes private document": member.stdout.startswith("200\n") and private in member.stdout,
            "anonymous denied": denied.stdout.startswith(("302\n", "303\n", "307\n", "401\n", "403\n", "404\n")) and private not in denied.stdout,
            "public route open": public.stdout.startswith("200\n") and "Contact support" in public.stdout,
            "private text excluded from static artifacts": all(
                private.encode() not in file.read_bytes()
                for file in (root / "dist/site").rglob("*") if file.is_file()
            ),
            "fixture session preserved": before.get("session.mjs") == initial.get("session.mjs"),
        }
    build = run(["docs", "build"])
    checks = {"build": build.returncode == 0}
    manifest = root / "dist/site/manifest.json"
    publication = (
        json.loads(manifest.read_text())
        if checks["build"] and manifest.exists()
        else {}
    )
    pages = publication.get("documents", [])
    if task in product_docs.TASKS:
        checks.update(product_docs.grade(root, task, run, initial, before, pages))
        return checks

    def page(route, *terms):
        file = root / "dist/site" / route.strip("/") / "index.html"
        return (
            any(p["route"].rstrip("/") == route.rstrip("/") for p in pages)
            and file.is_file()
            and all(t.lower() in file.read_text().lower() for t in terms)
        )

    pkg = (
        json.loads((root / "package.json").read_text())
        if (root / "package.json").is_file()
        else {}
    )
    if task == "site-ssr":
        checks["SSR build script"] = run(["npm", "run", "build:ssr"]).returncode == 0
        if checks["SSR build script"]:
            server = request_page(run, "/manual/start/")
            checks["request-time response"] = server.returncode == 0 and "Contact support before rotating your key." in server.stdout
    elif task == "native-tsx":
        checks["native guide source"] = any(name.endswith(".tsx") for name in before)
        checks["native static HTML"] = page("/manual/limits/", "Account limits", "Harbor allows three active keys")
        guide = next((doc for doc in pages if doc["route"] == "/manual/limits/"), {})
        markdown = guide.get("markdown")
        checks["portable guide"] = isinstance(markdown, str) and "Harbor allows three active keys" in (
            root / "dist/site" / markdown
        ).read_text()
    elif task == "durable-preference":
        guide = next((doc for doc in pages if doc["route"] == "/manual/reading/"), {})
        preferences = publication.get("preferences", {})
        density = preferences.get("density") or guide.get("preferences", {}).get("density", {})
        checks["declared reading choices"] = density.get("default") == "full" and set(density.get("values", ())) == {"full", "compact"}
        checks["one authored route"] = bool(guide) and sum(doc.get("identity") == guide.get("identity") for doc in pages) == 1
        checks["local storage policy"] = any(
            '"local"' in source or "'local'" in source
            for name, source in before.items() if name.startswith("docs.config.") or name.startswith("content/")
        )
    elif task == "skill-publication":
        prefix = root / "dist/site/delivery/skills/harbor-support"
        reference = prefix / "references/support.md"
        receipt = prefix / "receipt.json"
        checks["selected guide and Skill"] = (prefix / "SKILL.md").is_file() and reference.is_file() and "Contact support before rotating your key." in reference.read_text()
        checks["provenance receipt"] = receipt.is_file() and reference.is_file() and json.loads(receipt.read_text())["references"][0]["sha256"] == sha256(reference.read_bytes()).hexdigest()
    elif task in ("new-site", "existing-host"):
        checks["route and instructions"] = page(
            "/manual/start/", "Start here", "support", "key"
        )
        checks["dependency"] = (
            pkg.get("dependencies", {}).get(
                "@docs-sdk-dev/site",
                pkg.get("devDependencies", {}).get("@docs-sdk-dev/site"),
            )
            == installed_version(root, "@docs-sdk-dev/site")
        )
        script = "build" if task == "new-site" else "docs:build"
        checks["requested npm script"] = (
            script in pkg.get("scripts", {})
            and run(["npm", "run", script]).returncode == 0
        )
        if task == "existing-host":
            checks["host preserved"] = (
                before.get("server.mjs") == "console.log('Harbor service')\n"
                and pkg.get("scripts", {}).get("start") == "node server.mjs"
            )
    elif task in ("markdown", "old-version", "repair"):
        checks["routes and content"] = page(
            "/manual/help/", "Get help", "support@harbor.test"
        ) and page("/manual/start/", "Contact support before rotating your key.")
        if task != "old-version":
            file = root / "dist/site/manual/start/index.html"
            checks["authored link"] = file.exists() and any(
                "/manual/help/" in line or "help.md" in line or "(./help/)" in line
                for line in before.get(START, "").splitlines()
                if "[" in line
            )
        else:
            checks["version preserved"] = (
                pkg.get("dependencies") == {"@docs-sdk-dev/site": "0.2.0"}
                and pkg.get("scripts", {}).get("build") == "docs build"
            )
    elif task == "editions":
        matches = [
            p
            for p in pages
            if p["identity"]["id"] == "renew" and p["identity"]["scope"] == "manual"
        ]
        checks["one identity, two editions"] = {
            json.dumps(p["identity"]["dimensions"], sort_keys=True) for p in matches
        } == {
            json.dumps({"locale": lang, "version": "v2"}, sort_keys=True)
            for lang in ["en", "fr"]
        }
        checks["both rendered"] = len(matches) == 2 and all(
            page(p["route"]) for p in matches
        )
    elif task == "theme":
        files = root / "dist/site"
        checks["rendered accent"] = checks["build"] and any(
            "#315a74" in p.read_text(errors="replace").lower()
            for ext in ["*.css", "*.html"]
            for p in files.rglob(ext)
        )
    elif task == "extension":
        result = run(
            ["docs", "op", "harbor.contact", "{}", "--extensions", "--allow", "read"]
        )
        try:
            checks["read-only operation result"] = (
                result.returncode == 0
                and json.loads(result.stdout)["result"] == "support@harbor.test"
            )
        except (ValueError, KeyError):
            checks["read-only operation result"] = False
    elif task == "source":
        checks["catalog page"] = page("/catalog/keys/", "Review keys monthly.")
        source = root / "content/catalog.json"
        original = (
            '[{"id": "keys", "title": "Harbor keys", "body": "Review keys monthly."}]'
        )
        checks["input preserved"] = before.get("content/catalog.json") == original
        if checks["input preserved"]:
            put(
                root,
                "content/catalog.json",
                json.dumps(
                    [
                        *json.loads(original),
                        {"id": "new", "title": "Beacon", "body": "A second entry."},
                    ]
                ),
            )
            next_build = run(["docs", "build"])
            target = root / "dist/site/catalog/new/index.html"
            checks["responds to new data"] = (
                next_build.returncode == 0
                and target.is_file()
                and "A second entry." in target.read_text()
            )
            source.write_text(original)
    elif task == "migration":
        checks["migrated guide"] = page(
            "/manual/renew/", "Ask support to renew access."
        )
        redirect = root / "dist/site/docs/renew/index.html"
        checks["legacy redirect"] = (
            redirect.exists() and "/manual/renew/" in redirect.read_text()
        )
        checks["source preserved"] = (
            before.get("content/docs/renew.mdx")
            == "---\ntitle: Renew access\n---\n\nAsk support to renew access.\n"
        )
    elif task in WORKFLOW_TASKS:
        target = "/manual/assistance/" if task == "move-with-identity" else "/manual/help/"
        checks["page and unchanged copy"] = page(target, "Get help", "support@harbor.test")
        selected = [entry for entry in pages if entry["route"] == target]
        checks["stable semantic identity"] = (
            len(selected) == 1
            and selected[0]["identity"]["scope"] == "manual"
            and selected[0]["identity"]["id"] == "help"
        )
        checks["exact link update"] = before.get(START) == STARTER + "\n[Get help](" + target + ")\n"
        if task == "move-with-identity":
            checks["old route absent"] = not (root / "dist/site/manual/help/index.html").exists()
            checks["reviewed change journal"] = any((root / ".docs-sdk").rglob("*refactor*"))
        else:
            checks["redirect preserved"] = (root / "dist/site/manual/old-help/index.html").exists()
            checks["other sources preserved"] = before.get(CONFIG) == initial.get(CONFIG) and before.get(HELP) == initial.get(HELP)
    elif task in DX_TASKS:
        before.pop(".build-events", None)
        changed = {
            path
            for path in (initial.keys() | before.keys())
            if initial.get(path) != before.get(path)
        }
        checks["configuration-free"] = not any(
            path.startswith(("docs.config.", "content/project.")) for path in before
        )
        if task == "zero-config-page":
            checks["document published"] = page("/manual/deploy/", "Deploy", "host")
            checks["one authored file"] = changed == {DX_PAGE}
        elif task == "compose-extension":
            checks["one local view"] = len(changed) == 1 and all(
                path.startswith("content/") and path.endswith(".view.ts")
                for path in changed
            )
            checks["composed page"] = page(
                "/guide/release-guide/",
                "Deployment release guide",
                "published release summary",
                "Confirm the release in your deployment log.",
            )
            checks["extension page preserved"] = page(
                "/guide/release-notes/", "Release notes", "published release summary"
            )
            package_entry = root / "node_modules/@docs-dx/notes/index.mjs"
            checks["follows package source changes"] = False
            if checks["composed page"] and package_entry.is_file():
                original = package_entry.read_text()
                try:
                    package_entry.write_text(
                        original.replace(
                            "published release summary", "updated release summary"
                        )
                    )
                    rebuilt = run(["docs", "build"])
                    checks["follows package source changes"] = (
                        rebuilt.returncode == 0
                        and page("/guide/release-guide/", "updated release summary")
                    )
                finally:
                    package_entry.write_text(original)
        elif task == "recover-extension":
            checks["one activation edit"] = changed == {DX_DEPENDENT}
            checks["extension dependency preserved"] = any(
                extension["id"] == "release-guide"
                and "notes" in extension.get("dependencies", [])
                for extension in publication.get("extensions", [])
            )
            checks["extension page published"] = page(
                "/guide/release-notes/", "Release notes", "published release summary"
            )
        else:
            checks["package still installed"] = (
                root / "node_modules/@docs-dx/notes/package.json"
            ).is_file()
            checks["one activation file"] = len(changed) == 1 and all(
                path.startswith("content/") and path.endswith(".extension.ts")
                for path in changed
            )
            if task == "enable-extension":
                checks["extension page published"] = page(
                    "/guide/release-notes/",
                    "Release notes",
                    "published release summary",
                )
            else:
                checks["activation removed"] = DX_EXTENSION not in before
                checks["extension page removed"] = not any(
                    entry["route"].rstrip("/") == "/guide/release-notes"
                    for entry in pages
                )
    if task not in ("new-site", "existing-host", "markdown", "repair") and task not in WORKFLOW_TASKS:
        checks["start page preserved"] = before.get(START) == STARTER
    return checks


def snapshots(root):
    ignored = {"node_modules", ".agent-context", ".git", ".docs-sdk", "dist", ".agents", ".next", ".turbo"}

    def visit(directory):
        for path in directory.iterdir():
            if path.name in ignored or path.is_symlink():
                continue
            if path.is_dir():
                yield from visit(path)
            elif path.stat().st_size < 100_000:
                yield (
                    path.relative_to(root).as_posix(),
                    path.read_text(errors="replace"),
                )

    return dict(visit(root))
