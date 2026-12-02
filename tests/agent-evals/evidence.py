"""Export portable evaluation evidence from completed run directories."""

import argparse
import gzip
import json
import re
from hashlib import sha256
from pathlib import Path


def scrub(text):
    # Codex traces and file listings can include the machine account and temporary
    # directory names. Keep relative project paths and SDK diagnostics intact.
    text = re.sub(
        r"(?:/private)?/var/folders/[^/\s]+/[^/\s]+/T/docs-sdk-consumer-[\w-]+",
        "<consumer>",
        text,
    )
    text = re.sub(
        r"(?:/private)?/var/folders/[^/\s]+/[^/\s]+/T/tmp\.[\w-]+", "<runtime>", text
    )
    text = re.sub(r"(?:/private)?/var/folders/[^/\s]+/[^/\s]+/[A-Z]", "<temp>", text)
    text = re.sub(r"/(?:Users|home)/[^/\s]+", "<home>", text)
    text = text.replace(Path.home().name, "<user>")
    text = text.replace("/opt/homebrew", "<toolchain>").replace(
        "/bin/zsh -lc", "zsh -lc"
    )
    text = re.sub(r"(?<=\s)(staff|wheel)(?=\s+\d)", "<group>", text)
    return text


def trace(directory):
    result = []
    for line in (directory / "events.jsonl").read_text().splitlines():
        event = json.loads(line)
        item = event.get("item", {})
        if event["type"] == "item.completed":
            result.append(
                {
                    k: v
                    for k, v in item.items()
                    if k
                    in {
                        "type",
                        "command",
                        "aggregated_output",
                        "exit_code",
                        "status",
                        "text",
                        "changes",
                    }
                }
            )
        elif event["type"] in {"turn.completed", "turn.failed", "error"}:
            result.append(
                {
                    k: v
                    for k, v in event.items()
                    if k in {"type", "usage", "message", "error"}
                }
            )
    return result


def export(directory):
    runs = {}
    for file in sorted(directory.glob("*/result.json")):
        case = file.parent
        rows = (case / "grader.jsonl").read_text().splitlines()
        runs[case.name] = {
            "prompt": (case / "prompt.txt").read_text(),
            "trace": trace(case),
            "traceSha256": sha256((case / "events.jsonl").read_bytes()).hexdigest(),
            "grader": [json.loads(row) for row in rows],
            "changes": json.loads((case / "changes.json").read_text()),
            "result": json.loads(file.read_text()),
        }
    return {
        "environment": json.loads((directory / "environment.json").read_text()),
        "runs": runs,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("inputs", nargs="+", type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument(
        "--context", nargs=2, action="append", default=[], metavar=("NAME", "DIR")
    )
    args = parser.parse_args()
    data = {directory.name: export(directory) for directory in args.inputs}
    if args.context:
        data["contexts"] = {
            name: {
                file.relative_to(path).as_posix(): file.read_text()
                for file in sorted(Path(path).rglob("*.md"))
            }
            for name, path in args.context
        }
    portable = scrub(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    args.output.write_bytes(gzip.compress(portable.encode(), mtime=0))
