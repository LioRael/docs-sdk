"""Downstream jobs and black-box acceptance checks for published output."""

import json

START = "content/pages/manual/start.md"
HELP = "content/pages/manual/help.md"
CONFIG = "docs.config.ts"
STARTER = "# Start here\n\nContact support before rotating your key.\n"
PACK = {
    "name": "harbor",
    "private": True,
    "type": "module",
    "scripts": {"build": "docs build"},
    "dependencies": {"@docs-sdk-dev/site": "0.3.0"},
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


def put(root, name, value):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value)


def prepare(root, task):
    if task == "new-site":
        return
    package = dict(PACK)
    if task == "old-version":
        package["dependencies"] = {"@docs-sdk-dev/site": "0.2.0"}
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


def grade(root, task, run):
    before = snapshots(root)
    build = run(["docs", "build"])
    checks = {"build": build.returncode == 0}
    manifest = root / "dist/site/manifest.json"
    pages = (
        json.loads(manifest.read_text())["documents"]
        if checks["build"] and manifest.exists()
        else []
    )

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
    if task in ("new-site", "existing-host"):
        checks["route and instructions"] = page(
            "/manual/start/", "Start here", "support", "key"
        )
        checks["dependency"] = (
            pkg.get("dependencies", {}).get(
                "@docs-sdk-dev/site",
                pkg.get("devDependencies", {}).get("@docs-sdk-dev/site"),
            )
            == "0.3.0"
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
    if task not in ("new-site", "existing-host", "markdown", "repair"):
        checks["start page preserved"] = before.get(START) == STARTER
    return checks


def snapshots(root):
    ignored = {"node_modules", ".agent-context", ".git", ".docs-sdk", "dist", ".agents"}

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
