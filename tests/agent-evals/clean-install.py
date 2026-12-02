"""Replay successful onboarding edits from agent runs against the public registry."""

import argparse
import json
import subprocess
import tempfile
from pathlib import Path

from tasks import prepare

parser = argparse.ArgumentParser()
parser.add_argument("case", type=Path, nargs="+")
parser.add_argument("--out", required=True, type=Path)
args = parser.parse_args()
results = []
for case in args.case:
    result = json.loads((case / "result.json").read_text())
    task = result["task"]
    if task not in ("new-site", "existing-host") or not result["complete"]:
        raise ValueError(f"Expected a successful onboarding job, got {case.name}")
    with tempfile.TemporaryDirectory(prefix="docs-sdk-clean-consumer-") as folder:
        root = Path(folder)
        prepare(root, task)
        delta = json.loads((case / "changes.json").read_text())
        for name in delta["removed"]:
            (root / name).unlink()
        for name, content in delta["files"].items():
            destination = root / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(content)
        commands = [
            ["npm", "install", "--no-audit", "--no-fund"],
            ["npm", "run", "build" if task == "new-site" else "docs:build"],
        ]
        checks = []
        for command in commands:
            proc = subprocess.run(
                command,
                cwd=root,
                capture_output=True,
                text=True,
                timeout=240,
                check=False,
            )
            checks.append({"command": command, "exit": proc.returncode})
            if proc.returncode != 0:
                raise RuntimeError(proc.stderr + proc.stdout)
        built = root / "dist/site/manual/start/index.html"
        assert built.is_file() and "support" in built.read_text().lower(), (
            "Missing start page"
        )
        sdk = json.loads(
            (root / "node_modules/@docs-sdk-dev/site/package.json").read_text()
        )["version"]
        results.append(
            {
                "case": case.name,
                "registryVersion": sdk,
                "commands": checks,
                "verifiedRoute": "/manual/start/",
            }
        )
args.out.write_text(json.dumps(results, indent=2) + "\n")
