"""Execute the published Skill's MCP recipe and the original no-Skill language regressions."""
import argparse
import json
from pathlib import Path
import re
import runpy
import subprocess
from urllib.parse import urlsplit

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--root", required=True, help="Project directory with a published dist/site")
parser.add_argument("--cli", default="packages/cli/dist/cli.js")
args = parser.parse_args()
here = Path(__file__).resolve()
skill = here.parents[2] / "skills/docs-sdk/references/retrieval.md"
guide = skill.read_text(encoding="utf-8")
match = re.search(r"```json\n({[^\n]+})\n```", guide)
assert match, "Missing copyable MCP request in the Skill"
example = json.loads(match.group(1))
assert example["context"] == {"locale": "zh-CN"}

# Replay the distinction in the failed model trace: the tool gets a published
# pathname, while the reader sees a full URL with the precise heading.
known = guide.split("## Known document", 1)[1].split("## Unknown document", 1)[0]
route_match = re.search(r'`(\{"route":"[^"]+"\})`', known)
citation_match = re.search(r"\]\((https://docs-sdk\.dev/[^ )]+#bound-runtime-tabs)\)", known)
assert route_match and citation_match, "Missing separate direct read and citation examples"
route = json.loads(route_match.group(1))["route"]
target = urlsplit(citation_match.group(1))
assert route == target.path == "/zh-CN/sdk/context/"
assert target.fragment == "bound-runtime-tabs"
site = (Path(args.root) / "dist/site").resolve(strict=True)
manifest = json.loads((site / "manifest.json").read_text(encoding="utf-8"))
page = next(page for page in manifest["documents"] if page["route"] == route)
markdown_path = (site / page["markdown"]).resolve(strict=True)
assert markdown_path.is_relative_to(site)
markdown = markdown_path.read_text(encoding="utf-8")
assert '使用' in markdown and '<Tab value="node"' in markdown
html = (site / route.strip("/") / "index.html").read_text(encoding="utf-8")
assert 'id="bound-runtime-tabs"' in html, "Citation must resolve to the published anchor"
print(json.dumps({"case": "known-route-and-citation", "route": route,
                  "citation": citation_match.group(1)}, ensure_ascii=False))

call = runpy.run_path(str(here.with_name("retrieval-mcp.py")))["call"]
with subprocess.Popen(
    ["node", args.cli, "mcp", "--topic", "agent", "--no-project-code", "--root", args.root],
    stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
) as server:
    cases = [
        ("skill-example", example, "zh-CN", True),
        ("original-chinese", {
            "query": "我想在 Docs SDK 文档中用 Node / Bun 的 Tabs，怎么给 Tabs 读写权限、怎么让 Dimension 绑定阅读偏好？",
        }, "zh-CN", True),
        ("explicit-english", {
            "query": "如何用 Node / Bun Tabs 绑定阅读偏好？", "context": {"locale": "en"},
        }, "en", False),
    ]
    for name, request, locale, must_carry_example in cases:
        value, _, wire = call(server, "docs_context", request)
        prefix = "/zh-CN/sdk/context/" if locale == "zh-CN" else "/sdk/context/"
        assert value["context"].get("locale") == locale, (name, value["context"])
        assert len(value["results"]) == 1, name
        hit = value["results"][0]
        assert hit["route"].startswith(prefix), (name, hit["route"])
        facts = ['defineContextKey({', 'Tabs: { read: [runtime.id], write: [runtime.id] }',
                 '<Tabs context="runtime">', '<Tab value="node"', 'contextKey: "runtime"']
        if must_carry_example:
            assert hit["route"].endswith("#bound-runtime-tabs"), (name, hit["route"])
            assert all(fact in hit["markdown"] for fact in facts), name
        reopened, _, _ = call(server, "docs_read", {"citation": hit["citation"]})
        assert reopened["buildRevision"] == value["buildRevision"], name
        assert hit["markdown"].strip() in reopened["markdown"], name
        assert all(fact in reopened["markdown"] for fact in facts), name
        print(json.dumps({"case": name, "locale": locale, "route": hit["route"],
                          "first_excerpt_bytes": wire, "reopened": True}, ensure_ascii=False))
    server.stdin.close()
