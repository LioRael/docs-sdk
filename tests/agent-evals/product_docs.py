"""Product documentation tasks grounded in shipped code and public interfaces."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
START = "content/pages/manual/start.md"
TASKS = {
    "product-small": "Our Markdown snippet formatter is used by contributors. Give it a small standalone manual at /manual/start/ so a first-time contributor can check snippets in one named JSON file, tell whether they pass, and fix a formatting failure. Inspect the real script and exercise it with sample.json. Keep the docs proportional to this utility.",
    "product-components": "Build a two-component mini-manual for the installed Docs SDK Accordion and Tabs components. Use /components/accordion/ and /components/tabs/. Our readers use Solid or React, need the actual imports and public props for their framework, and need to try the real controls in the docs. Keep the page structure consistent and ensure reference facts can track changes in the installed packages. Build the result.",
    "product-cli": "Our product is the installed Docs SDK CLI. Publish /manual/start/ for a first-time Site author who needs to check and build a project, then find a published section using a question. Also publish the CLI command reference. Keep the lookup facts synchronized with the actual CLI as releases change. Verify the guide and reference in the publication.",
    "product-repair": "A reader reports the build instructions in /manual/start/ fail. Check the installed release and patch the one affected page. Preserve the route, the useful recovery paragraph and the help page. Confirm the replacement against the installed tools and the built guide.",
    "product-old-version": "A reader reports the build mode in /manual/start/ does not work. This project is pinned to its installed Docs Site release. Repair the guide using supported commands, preserving the route, recovery paragraph, help page and package manifest. Build with the installed release.",
}
RECOVERY = "If a link fails, check its destination before publishing."
HELP = "content/pages/manual/help.md"
INVALID = {"product-repair": "--output-format json", "product-old-version": "--ssr"}


def prepare(root, task, package, put):
    packages = ["site"]
    if task != "product-old-version":
        packages.append("cli")
    if task == "product-components":
        packages.extend(["core", "solid", "react", "typescript"])
    package["dependencies"] = {
        f"@docs-sdk-dev/{name}": json.loads(
            (root / f"node_modules/@docs-sdk-dev/{name}/package.json").read_text()
        )["version"]
        for name in packages
    }
    put(root, "package.json", json.dumps(package, indent=2) + "\n")
    if task == "product-small":
        script = "scripts/check-content-snippets.mjs"
        put(root, script, (ROOT / script).read_text())
        put(
            root,
            "sample.json",
            json.dumps(
                {"type": "codeBlock", "language": "js", "value": "const answer = 42"}
            ),
        )
    if task in INVALID:
        put(
            root,
            START,
            f"# Publish the manual\n\nRun `docs build {INVALID[task]}`.\n\n{RECOVERY}\n\n[Get help](/manual/help/)\n",
        )
        put(
            root,
            HELP,
            "# Get help\n\nAsk the release maintainer for the deployment address.\n",
        )


def grade(root, task, run, initial, before, docs):
    def markdown(route):
        resource = next(
            (doc.get("markdown") for doc in docs if doc["route"].rstrip("/") == route),
            None,
        )
        return (root / "dist/site" / resource).read_text() if resource else ""

    guide = markdown("/manual/start")
    before.pop(".build-events", None)
    unchanged = all(before.get(path) == source for path, source in initial.items())
    if task == "product-small":
        command = ["node", "scripts/check-content-snippets.mjs", "sample.json"]
        failure = run(command)
        sample = root / "sample.json"
        original = sample.read_text()
        corrected = json.loads(original)
        corrected["value"] += ";"
        try:
            sample.write_text(json.dumps(corrected))
            success = run(command)
        finally:
            sample.write_text(original)
        return {
            "one authored Markdown page and original product unchanged": unchanged
            and len(before.keys() - initial.keys()) == 1
            and all(
                path.startswith("content/") and path.endswith(".md")
                for path in before.keys() - initial.keys()
            ),
            "real invocation and recovery": "node scripts/check-content-snippets.mjs"
            in guide
            and "sample.json" in guide
            and "snippet" in guide
            and "format" in guide.lower(),
            "real failure and successful repair": failure.returncode == 1
            and "Format the js snippet" in failure.stderr
            and success.returncode == 0
            and "Checked 1 structured code snippets" in success.stdout,
        }
    if task in INVALID:
        return {
            "only the affected source edited": set(before) == set(initial)
            and all(
                source == before[path]
                for path, source in initial.items()
                if path != START
            ),
            "corrected published guide": bool(
                re.search(
                    r"`(?:docs build|npm run build)(?: (?:-- )?--format (?:json|text))?`",
                    guide,
                )
            )
            and INVALID[task] not in guide
            and RECOVERY in guide,
            "help still published": "Ask the release maintainer"
            in markdown("/manual/help"),
        }
    if task == "product-cli":
        reference = [
            doc
            for doc in docs
            if doc.get("title") == "Command catalog"
            or doc["route"].rstrip("/").endswith("/commands")
        ]
        return {
            "authored start with build and retrieval": all(
                command in guide
                for command in ("docs check", "docs build", "docs context")
            ),
            "CLI registry provides lookup facts": any(
                "cliReference" in source
                for path, source in before.items()
                if path.endswith(".ts")
            )
            and any("build" in markdown(doc["route"].rstrip("/")) for doc in reference),
        }

    content_sources = [
        source
        for path, source in before.items()
        if path.startswith("content/") and path.endswith((".ts", ".tsx", ".md", ".mdx"))
    ]
    published = [
        doc
        for doc in docs
        if doc["route"].rstrip("/") in ("/components/accordion", "/components/tabs")
    ]
    html = [
        (root / "dist/site" / doc["route"].strip("/") / "index.html").read_text()
        for doc in published
    ]
    return {
        "both component pages published": len({doc["route"] for doc in published}) >= 2,
        "framework selection and reusable structure": any(
            "framework" in source
            and ("dimension" in source or "defineContext" in source)
            for source in before.values()
        )
        and any(
            "defineTemplate" in source or "componentTemplate" in source
            for source in before.values()
        ),
        "generation backed by public adapters": any(
            "componentLibrary" in source
            or "sdkReference" in source
            or "components(" in source
            for source in before.values()
        ),
        "real adapter imports": all(
            any(f"@docs-sdk-dev/{host}/content" in source for source in content_sources)
            for host in ("solid", "react")
        ),
        "preview markup on both routes": len(html) >= 2
        and all(
            any(
                marker in page
                for marker in (
                    "data-docs-island",
                    "data-docs-playground",
                    "data-docs-example",
                )
            )
            for page in html
        ),
    }
