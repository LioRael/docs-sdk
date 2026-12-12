"""Check the actual public declarations used in an agent's retained sources."""

import argparse
import json
import subprocess
import tempfile
from pathlib import Path

from tasks import prepare

parser = argparse.ArgumentParser()
parser.add_argument("--runtime", required=True, type=Path)
parser.add_argument("--out", required=True, type=Path)
parser.add_argument("inputs", nargs="+", type=Path)
args = parser.parse_args()
rows = []
for batch in args.inputs:
    for result in sorted(batch.glob("*/result.json")):
        case = result.parent
        task = json.loads(result.read_text())["task"]
        changes = json.loads((case / "changes.json").read_text())
        files = [
            key
            for key in changes["files"]
            if key.endswith((".ts", ".tsx", ".mts")) and not key.endswith(".d.ts")
        ]
        if not files:
            rows.append(
                {"batch": batch.name, "case": case.name, "files": [], "exit": None}
            )
            continue
        with tempfile.TemporaryDirectory(prefix="docs-sdk-typecheck-") as folder:
            root = Path(folder)
            modules = (
                args.runtime
                / ("old" if task in ("old-version", "product-old-version") else "current")
                / "node_modules"
            ).resolve()
            (root / "node_modules").symlink_to(modules)
            prepare(root, task, args.runtime)
            for key in changes["removed"]:
                (root / key).unlink(missing_ok=True)
            for key, text in changes["files"].items():
                destination = root / key
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_text(text)
            command = [
                str(modules / ".bin/tsc"),
                "--noEmit",
                "--strict",
                "--skipLibCheck",
                "--module",
                "NodeNext",
                "--target",
                "ES2022",
                "--allowImportingTsExtensions",
                *files,
            ]
            proc = subprocess.run(
                command,
                cwd=root,
                capture_output=True,
                text=True,
                timeout=120,
                check=False,
            )
            rows.append(
                {
                    "batch": batch.name,
                    "case": case.name,
                    "files": files,
                    "exit": proc.returncode,
                    "diagnostics": (proc.stdout + proc.stderr)
                    .replace(str(modules), "<modules>")
                    .replace(str(root), "<consumer>"),
                }
            )
args.out.write_text(json.dumps(rows, indent=2) + "\n")
